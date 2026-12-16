import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/**
 * 만화풍 로봇 뼈대(RobotExpressive)에 매끈한 흰색 안드로이드 부품을 붙인다.
 * 뼈대·애니메이션은 그대로 쓰고, 원래 메시는 숨긴다.
 * 부품은 모두 "모델 좌표(원본 단위)"로 적고, 붙일 뼈의 좌표계로 바꿔서 붙인다.
 */

export interface AndroidMats {
  Main: THREE.MeshPhysicalMaterial // 흰 외피
  Grey: THREE.MeshStandardMaterial // 얼굴판·손가락 같은 보조 패널
  Black: THREE.MeshStandardMaterial // 관절·목·배
  Glow: THREE.MeshBasicMaterial // 눈·귀 링·가슴 불빛
  Eye: THREE.MeshBasicMaterial
}

export interface Android {
  mats: AndroidMats
  eyes: THREE.Mesh[]
  /** 가면을 붙일 자리 (머리 뼈 좌표) */
  maskAt: { bone: THREE.Object3D; position: THREE.Vector3; quaternion: THREE.Quaternion; scale: number } | null
  /** 머리 꼭대기 높이 (모델 단위) */
  size: number
}

type V = [number, number, number]
const vec = (v: V) => new THREE.Vector3(...v)

export function buildAndroid(obj: THREE.Object3D, armor: boolean): Android {
  obj.updateMatrixWorld(true)
  const bones = new Map<string, THREE.Object3D>()
  obj.traverse((o) => { if (o.type === 'Bone' && !bones.has(o.name)) bones.set(o.name, o) })
  const B = (n: string) => bones.get(n)!

  // 원래 만화 로봇 메시는 숨기고 클릭도 막는다 (애니메이션 트랙이 가리키므로 지우지는 않는다)
  obj.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh) { m.visible = false; m.raycast = () => {} }
  })

  const mats: AndroidMats = {
    Main: new THREE.MeshPhysicalMaterial({ color: '#eef1f6', metalness: 0.25, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }),
    Grey: new THREE.MeshStandardMaterial({ color: '#c9cfdb', metalness: 0.5, roughness: 0.3 }),
    Black: new THREE.MeshStandardMaterial({ color: '#14161c', metalness: 0.7, roughness: 0.32 }),
    Glow: new THREE.MeshBasicMaterial({ color: '#5fe7ff', toneMapped: false }),
    Eye: new THREE.MeshBasicMaterial({ color: '#a8f4ff', toneMapped: false }),
  }
  mats.Main.name = 'Main'
  const armorMat = new THREE.MeshStandardMaterial({ color: '#4a4466', metalness: 0.9, roughness: 0.3 })
  const red = new THREE.MeshBasicMaterial({ color: '#ff2d55', toneMapped: false })

  const tmpQ = new THREE.Quaternion()
  const tmpS = new THREE.Vector3()
  /** 모델 좌표의 위치·회전·크기로 만든 메시를 뼈에 붙인다 */
  function attach(boneName: string, mesh: THREE.Mesh, pos: THREE.Vector3, quat = new THREE.Quaternion(), shadow = true) {
    const b = B(boneName)
    b.getWorldQuaternion(tmpQ)
    b.getWorldScale(tmpS)
    mesh.position.copy(b.worldToLocal(pos.clone()))
    mesh.quaternion.copy(tmpQ.clone().invert().multiply(quat))
    mesh.scale.multiplyScalar(1 / tmpS.x)
    mesh.castShadow = shadow
    b.add(mesh)
    return mesh
  }
  const ball = (bone: string, at: V | THREE.Vector3, r: number | V, mat: THREE.Material, seg = 24) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75)), mat)
    if (Array.isArray(r)) m.scale.set(...r)
    else m.scale.setScalar(r)
    return attach(bone, m, at instanceof THREE.Vector3 ? at : vec(at))
  }
  /** a→b 를 잇는 캡슐 */
  const limb = (bone: string, a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) => {
    const d = b.clone().sub(a)
    const len = Math.max(0.001, d.length())
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.001, len - r * 0.6), 6, 18), mat)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    return attach(bone, m, a.clone().add(b).multiplyScalar(0.5), q)
  }
  const box = (bone: string, at: V, size: V, mat: THREE.Material, rot: V = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat)
    return attach(bone, m, vec(at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)))
  }
  const wpos = (n: string) => B(n).getWorldPosition(new THREE.Vector3())

  /** 손: 둥근 손바닥 + 마디가 이어진 세 손가락과 엄지 */
  function hand(s: string, W: THREE.Vector3) {
    // 원래 만화 손이 너무 커서 손목 기준으로 줄여서 만든다
    const K = 0.6
    const at = (n: string) => W.clone().lerp(wpos(n), K)
    const fingers = [['Index', 'Index2'], ['Middle1', 'Middle2'], ['Ring1', 'Ring2']].map(([a, b]) => [at(a + s), at(b + s)])
    const base = fingers.reduce((v, [p]) => v.add(p), new THREE.Vector3()).multiplyScalar(1 / 3)
    // 손바닥 좌표축: y=손목→손가락, x=검지→약지, z=손등 방향
    const y = base.clone().sub(W)
    const len = y.length()
    y.normalize()
    const x = fingers[0][0].clone().sub(fingers[2][0])
    x.addScaledVector(y, -x.dot(y)).normalize()
    const z = new THREE.Vector3().crossVectors(x, y).normalize()
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
    const width = fingers[0][0].distanceTo(fingers[2][0]) + 0.09
    const palm = new THREE.Mesh(new RoundedBoxGeometry(width, len + 0.06, 0.1, 3, 0.04), mats.Main)
    attach('Palm2' + s, palm, W.clone().lerp(base, 0.5), q)
    for (const [i, [p, m]] of fingers.entries()) {
      const bone = (['Index', 'Middle1', 'Ring1'][i]) + s
      const tip = m.clone().add(m.clone().sub(p).multiplyScalar(0.85))
      ball(bone, p, 0.04, mats.Black, 12)
      limb(bone, p, m, 0.036, mats.Grey)
      ball((['Index2', 'Middle2', 'Ring2'][i]) + s, m, 0.033, mats.Black, 12)
      limb((['Index2', 'Middle2', 'Ring2'][i]) + s, m, tip, 0.032, mats.Main)
    }
    const T1 = at('Thumb' + s), T2 = at('Thumb2' + s)
    const Tt = T2.clone().add(T2.clone().sub(T1).multiplyScalar(0.8))
    ball('Thumb' + s, T1, 0.042, mats.Black, 12)
    limb('Thumb' + s, T1, T2, 0.038, mats.Grey)
    limb('Thumb2' + s, T2, Tt, 0.034, mats.Main)
  }

  // ---------- 머리 ----------
  const HC: V = [0, 3.45, 0.04]
  ball('Head', HC, [0.4, 0.52, 0.45], mats.Main, 40)
  ball('Head', [0, 3.18, 0.16], [0.27, 0.22, 0.3], mats.Main, 32) // 턱
  ball('Head', [0, 3.42, 0.3], [0.33, 0.4, 0.22], mats.Grey, 32) // 얼굴판
  // 눈: 검은 홈 + 빛나는 눈
  const eyes: THREE.Mesh[] = []
  for (const sx of [-1, 1]) {
    ball('Head', [sx * 0.15, 3.5, 0.46], [0.1, 0.055, 0.04], mats.Black, 16)
    eyes.push(ball('Head', [sx * 0.15, 3.5, 0.49], [0.07, 0.034, 0.02], mats.Eye, 16))
    // 귀: 검은 원판 + 빛 고리
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 28), mats.Black)
    attach('Head', ear, vec([sx * 0.39, 3.47, 0.02]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)))
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 10, 32), mats.Glow)
    attach('Head', ring, vec([sx * 0.44, 3.47, 0.02]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), false)
  }
  box('Head', [0, 3.27, 0.43], [0.14, 0.012, 0.02], mats.Black) // 입선

  // ---------- 목 ----------
  limb('Neck', vec([0, 2.6, 0]), vec([0, 3.12, 0.02]), 0.1, mats.Black)
  for (const sx of [-1, 1]) limb('Neck', vec([sx * 0.11, 2.62, 0.05]), vec([sx * 0.09, 3.08, 0.08]), 0.028, mats.Grey)

  // ---------- 몸통 ----------
  ball('Torso_1', [0, 2.33, 0.02], [0.6, 0.4, 0.36], mats.Main, 40)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 12, 28), mats.Black)
  attach('Torso_1', collar, vec([0, 2.66, 0]), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)))
  box('Torso_1', [0, 2.4, 0.37], [0.16, 0.03, 0.02], mats.Glow) // 가슴 불빛
  ball('Torso_1', [0, 2.05, 0], [0.42, 0.16, 0.3], mats.Black, 24)
  limb('Abdomen', vec([0, 1.55, 0]), vec([0, 2.05, 0]), 0.24, mats.Black)
  for (const y of [1.66, 1.8, 1.94]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.035, 10, 28), mats.Grey)
    attach('Abdomen', rib, vec([0, y, 0]), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)))
  }
  ball('Hips', [0, 1.42, -0.02], [0.46, 0.24, 0.32], mats.Main, 32)

  // ---------- 팔 ----------
  for (const s of ['L', 'R']) {
    const S = wpos('UpperArm' + s), E = wpos('LowerArm' + s), W = wpos('Palm2' + s)
    ball('Shoulder' + s, S.clone().add(new THREE.Vector3(0, 0.03, 0)), 0.25, mats.Main)
    ball('UpperArm' + s, S, 0.17, mats.Black)
    limb('UpperArm' + s, S, E, 0.15, mats.Main)
    ball('LowerArm' + s, E, 0.13, mats.Black)
    // 아래팔은 손목 조금 앞까지, 손목은 검은 관절
    limb('LowerArm' + s, E, E.clone().lerp(W, 0.9), 0.13, mats.Main)
    ball('Palm2' + s, W, 0.085, mats.Black)
    hand(s, W)
  }

  // ---------- 다리 ----------
  for (const s of ['L', 'R']) {
    const H = wpos('UpperLeg' + s), K = wpos('LowerLeg' + s), F = wpos('Foot' + s)
    const A = F.clone().add(new THREE.Vector3(0, 0.14, 0))
    ball('UpperLeg' + s, H, 0.18, mats.Black)
    limb('UpperLeg' + s, H, K, 0.2, mats.Main)
    ball('LowerLeg' + s, K, 0.15, mats.Black)
    limb('LowerLeg' + s, K, A, 0.165, mats.Main)
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.3, 6, 16), mats.Main)
    foot.scale.set(1.15, 1, 0.8)
    attach('Foot' + s, foot, F.clone().add(new THREE.Vector3(0, 0.08, 0.1)), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)))
  }

  // ---------- 금고봇 장갑 ----------
  if (armor) {
    box('Torso_1', [0, 2.34, 0.4], [0.86, 0.5, 0.1], armorMat, [-0.12, 0, 0])
    box('Torso_1', [0, 2.34, 0.46], [0.56, 0.035, 0.02], red, [-0.12, 0, 0])
    for (const sx of [-1, 1]) {
      const s = sx > 0 ? 'L' : 'R'
      const S = wpos('UpperArm' + s)
      box('Shoulder' + s, [S.x + sx * 0.04, S.y + 0.24, S.z], [0.46, 0.16, 0.5], armorMat, [0, 0, -sx * 0.3])
      box('Shoulder' + s, [S.x + sx * 0.04, S.y + 0.33, S.z], [0.34, 0.02, 0.52], red, [0, 0, -sx * 0.3])
    }
  }

  // 가면 자리: 얼굴 앞
  const hb = B('Head')
  hb.getWorldQuaternion(tmpQ)
  hb.getWorldScale(tmpS)
  const maskAt = {
    bone: hb,
    position: hb.worldToLocal(vec([0, 3.44, 0.52])),
    quaternion: tmpQ.clone().invert(),
    scale: 0.82 / tmpS.x,
  }
  return { mats, eyes, maskAt, size: 3.97 }
}
