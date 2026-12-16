import { useAnimations, useGLTF } from '@react-three/drei'
import { createPortal, useFrame, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'

/** CC0 로봇 모델 (RobotExpressive, Tomás Laulhé). public/models/LICENSE.md 참고. */
export const ROBOT_URL = '/models/robot.glb'
useGLTF.preload(ROBOT_URL)

export type Anim = 'Idle' | 'Walking' | 'Running' | 'Death' | 'Wave' | 'Yes' | 'No' | 'ThumbsUp' | 'Punch' | 'Jump' | 'Dance'
const ONCE = new Set<Anim>(['Death', 'Wave', 'Yes', 'No', 'ThumbsUp', 'Punch', 'Jump'])

export interface Skin {
  main: string
  trim: string
  dark: string
  glow: string
  glowIntensity?: number
  metal?: number
}
export type Mood = 'none' | 'angry' | 'surprised' | 'sad'
export type Mask = 'smile' | 'cry' | null

const MOOD_KEY: Record<Exclude<Mood, 'none'>, string> = { angry: 'Angry', surprised: 'Surprised', sad: 'Sad' }

function maskTexture(kind: 'smile' | 'cry') {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const up = kind === 'smile'
  const grad = g.createRadialGradient(128, 110, 10, 128, 128, 130)
  grad.addColorStop(0, up ? '#ff8aa8' : '#8cc4ff')
  grad.addColorStop(1, up ? '#e0123f' : '#1d5fd6')
  g.fillStyle = grad
  g.beginPath()
  g.moveTo(20, 70)
  g.quadraticCurveTo(128, 20, 236, 70)
  g.quadraticCurveTo(250, 190, 128, 236)
  g.quadraticCurveTo(6, 190, 20, 70)
  g.fill()
  g.strokeStyle = up ? '#3a0010' : '#021433'
  g.lineCap = 'round'
  g.lineWidth = 14
  if (up) {
    g.beginPath(); g.arc(80, 112, 22, Math.PI * 1.1, Math.PI * 1.9); g.stroke()
    g.beginPath(); g.arc(176, 112, 22, Math.PI * 1.1, Math.PI * 1.9); g.stroke()
    g.beginPath(); g.arc(128, 150, 42, Math.PI * 0.15, Math.PI * 0.85); g.stroke()
  } else {
    g.beginPath(); g.arc(80, 96, 22, Math.PI * 0.1, Math.PI * 0.9); g.stroke()
    g.beginPath(); g.arc(176, 96, 22, Math.PI * 0.1, Math.PI * 0.9); g.stroke()
    g.beginPath(); g.arc(128, 206, 38, Math.PI * 1.2, Math.PI * 1.8); g.stroke()
    g.fillStyle = '#bff0ff'
    g.beginPath(); g.ellipse(76, 150, 9, 18, 0, 0, Math.PI * 2); g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

interface Props {
  skin: Skin
  height: number
  anim?: Anim
  /** 같은 동작을 다시 재생하고 싶을 때 바꾼다 */
  animKey?: number
  mood?: Mood
  mask?: Mask
  /** 금고봇: 어깨·가슴 장갑 */
  armor?: boolean
  /** 무릎 꿇고 손으로 얼굴을 감싼 자세 (고정비가 빠져나갈 때) */
  kneel?: boolean
  /** 눈물 줄줄 */
  tears?: boolean
  /** 값이 바뀔 때마다 하얗게 번쩍 (피격) */
  hit?: number
  position?: [number, number, number]
  rotationY?: number
  onClick?: (e: ThreeEvent<MouseEvent>) => void
}

export function Robot({ skin, height, anim = 'Idle', animKey = 0, mood = 'none', mask = null, armor = false, kneel = false, tears = false, hit = 0, position, rotationY = 0, onClick }: Props) {
  const { scene, animations } = useGLTF(ROBOT_URL)
  const root = useRef<THREE.Group>(null)

  const model = useMemo(() => {
    const obj = clone(scene)
    const mats: Record<string, THREE.MeshStandardMaterial> = {}
    let head: THREE.Mesh | null = null
    obj.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = true
      const src = m.material as THREE.MeshStandardMaterial
      mats[src.name] ??= src.clone()
      m.material = mats[src.name]
      if (m.morphTargetDictionary && 'Angry' in m.morphTargetDictionary) head = m
    })
    // 모델 원본 키 4.77 (머리 꼭대기). 스킨 손 메시가 바운딩박스를 왜곡해 상수로 둔다.
    const size = 4.77
    const bone = (n: string) => { let b: THREE.Object3D | undefined; obj.traverse((o) => { if (!b && o.type === 'Bone' && o.name === n) b = o }); return b }
    // 무릎 꿇기용 뼈들. 발(IK 목표)은 정강이 끝에 붙도록 원래 위치를 정강이 좌표로 기억해 둔다.
    obj.updateMatrixWorld(true)
    const legs = (['L', 'R'] as const).map((sd) => {
      const upper = bone('UpperLeg' + sd)!, lower = bone('LowerLeg' + sd)!, foot = bone('Foot' + sd)!
      return { upper, lower, foot, footInShin: lower.worldToLocal(foot.getWorldPosition(new THREE.Vector3())) }
    })
    const arms = (['L', 'R'] as const).map((sd) => ({ sd, upper: bone('UpperArm' + sd)!, lower: bone('LowerArm' + sd)! }))
    return { obj, mats, head: head as THREE.Mesh | null, size, headBone: bone('Head'), chestBone: bone('Abdomen'), legs, arms }
  }, [scene])
  const scale = height / model.size

  // 재질: 몸체·관절·발광부
  useEffect(() => {
    const { Main, Grey, Black } = model.mats
    if (Main) { Main.color.set(skin.main); Main.metalness = skin.metal ?? 0.55; Main.roughness = 0.28; Main.emissive.set('#000') }
    if (Grey) { Grey.color.set(skin.trim); Grey.metalness = 0.85; Grey.roughness = 0.22 }
    if (Black) { Black.color.set(skin.dark); Black.emissive.set(skin.glow); Black.emissiveIntensity = (skin.glowIntensity ?? 1) * 0.28; Black.roughness = 0.35; Black.metalness = 0.6 }
  }, [model, skin])

  // 표정 (모델에 들어 있는 morph target)
  useEffect(() => {
    const h = model.head
    if (!h?.morphTargetDictionary || !h.morphTargetInfluences) return
    for (const [m, key] of Object.entries(MOOD_KEY)) h.morphTargetInfluences[h.morphTargetDictionary[key]] = mood === m ? 1 : 0
  }, [model, mood])

  // 애니메이션
  const { actions, mixer } = useAnimations(animations, root)
  useEffect(() => {
    const a = actions[anim]
    if (!a) return
    a.reset()
    a.setLoop(ONCE.has(anim) ? THREE.LoopOnce : THREE.LoopRepeat, Infinity)
    a.clampWhenFinished = true
    a.fadeIn(0.25).play()
    return () => { a.fadeOut(0.25) }
  }, [anim, animKey, actions])
  useEffect(() => {
    // 한 번짜리 동작이 끝나면 대기 자세로 (쓰러짐은 그대로)
    const onDone = (e: { action: THREE.AnimationAction }) => {
      if (e.action === actions.Death) return
      e.action.fadeOut(0.3)
      actions.Idle?.reset().fadeIn(0.3).play()
    }
    mixer.addEventListener('finished', onDone)
    return () => mixer.removeEventListener('finished', onDone)
  }, [mixer, actions])

  // 무릎 꿇기: 믹서가 쓴 자세 위에 매 프레임 덧씌운다 (믹서가 안 건드린 뼈는 원래대로 되돌린 뒤)
  const kneelK = useRef(0)
  const saved = useRef(new Map<THREE.Object3D, { base: THREE.Quaternion; set: THREE.Quaternion; pBase?: THREE.Vector3; pSet?: THREE.Vector3 }>())
  const tmp = useMemo(() => ({ q: new THREE.Quaternion(), pw: new THREE.Quaternion(), r: new THREE.Quaternion(), ow: new THREE.Quaternion(), ax: new THREE.Vector3(), v: new THREE.Vector3() }), [])
  useFrame((_, dt) => {
    const target = kneel ? 1 : 0
    kneelK.current += (target - kneelK.current) * (1 - Math.exp(-5 * dt))
    const k = kneelK.current
    const S = saved.current
    // 지난 프레임에 덧씌운 값이 그대로면(믹서가 안 덮었으면) 원래 값으로 되돌린다
    for (const [b, rec] of S) {
      if (b.quaternion.equals(rec.set)) b.quaternion.copy(rec.base)
      if (rec.pSet && rec.pBase && b.position.equals(rec.pSet)) b.position.copy(rec.pBase)
    }
    S.clear()
    if (!root.current) return
    if (k < 0.002) { root.current.position.y = 0; return }
    const { obj, legs, arms, chestBone, headBone } = model
    obj.updateMatrixWorld(true)
    obj.getWorldQuaternion(tmp.ow)
    const turn = (b: THREE.Object3D | undefined | null, axis: [number, number, number], ang: number) => {
      if (!b?.parent) return
      const rec = S.get(b) ?? { base: b.quaternion.clone(), set: new THREE.Quaternion() }
      tmp.ax.set(...axis).applyQuaternion(tmp.ow)
      b.parent.getWorldQuaternion(tmp.pw)
      tmp.r.setFromAxisAngle(tmp.ax, ang * k)
      tmp.q.copy(tmp.pw).invert().multiply(tmp.r).multiply(tmp.pw)
      b.quaternion.premultiply(tmp.q)
      rec.set.copy(b.quaternion)
      S.set(b, rec)
      b.updateMatrixWorld(true)
    }
    turn(chestBone, [1, 0, 0], 0.32)
    turn(headBone, [1, 0, 0], 0.38)
    for (const a of arms) {
      const inward = a.sd === 'L' ? -1 : 1
      turn(a.upper, [1, 0, 0], -0.95)
      turn(a.upper, [0, 0, 1], inward * 0.45)
      turn(a.lower, [1, 0, 0], -1.55)
    }
    let kneeY = Infinity
    for (const l of legs) {
      turn(l.upper, [1, 0, 0], 0.38)
      turn(l.lower, [1, 0, 0], 1.5)
      const w = l.lower.localToWorld(tmp.v.copy(l.footInShin))
      const want = l.foot.parent!.worldToLocal(w)
      const rec = S.get(l.foot) ?? { base: l.foot.quaternion.clone(), set: l.foot.quaternion.clone() }
      rec.pBase = l.foot.position.clone()
      l.foot.position.lerp(want, k)
      rec.pSet = l.foot.position.clone()
      S.set(l.foot, rec)
      turn(l.foot, [1, 0, 0], 1.5)
      kneeY = Math.min(kneeY, obj.worldToLocal(l.lower.getWorldPosition(tmp.v)).y)
    }
    // 무릎이 바닥에 닿게 몸 전체를 내린다
    root.current.position.y = -Math.max(0, kneeY - 0.12) * scale
  })

  // 피격 섬광
  const flash = useRef(0)
  useEffect(() => { if (hit) flash.current = 1 }, [hit])
  useFrame((_, dt) => {
    const Main = model.mats.Main
    if (!Main || flash.current <= 0) return
    flash.current = Math.max(0, flash.current - dt * 4)
    Main.emissive.setRGB(flash.current * 1.5, flash.current * 1.2, flash.current * 1.5)
  })

  const tex = useMemo(() => (mask ? maskTexture(mask) : null), [mask])
  const outer = useRef<THREE.Group>(null)
  return (
    <group ref={outer} position={position} rotation-y={rotationY} onClick={onClick}>
      {tears && model.headBone && <Tears head={model.headBone} space={outer} />}
      <group ref={root} scale={scale}>
        <primitive object={model.obj} />
      </group>
      {tex && model.headBone && createPortal(
        // 머리 뼈에 붙여 애니메이션을 따라간다 (뼈 좌표계는 원본 단위 ×0.01)
        <mesh position={[0.0034, 0.0064, 0.0168]} scale={0.02} renderOrder={2}>
          <planeGeometry />
          <meshBasicMaterial map={tex} transparent toneMapped={false} side={THREE.DoubleSide} />
        </mesh>,
        model.headBone,
      )}
      {armor && model.chestBone && createPortal(
        // 뼈 좌표계 단위는 원본 ×0.01. Abdomen 뼈 기준.
        <group>
          <mesh position={[0, 0.0055, 0.0072]} castShadow><boxGeometry args={[0.0128, 0.0098, 0.0016]} /><meshStandardMaterial color="#4a4466" metalness={0.9} roughness={0.3} /></mesh>
          <mesh position={[0, 0.0055, 0.0081]}><boxGeometry args={[0.0085, 0.0007, 0.0002]} /><meshBasicMaterial color="#ff2d55" toneMapped={false} /></mesh>
          {[-1, 1].map((sx) => (
            <group key={sx} position={[sx * 0.0072, 0.0098, 0]} rotation-z={-sx * 0.35}>
              <mesh castShadow><boxGeometry args={[0.0068, 0.0026, 0.0085]} /><meshStandardMaterial color="#4a4466" metalness={0.9} roughness={0.3} /></mesh>
              <mesh position={[0, 0.0014, 0]}><boxGeometry args={[0.005, 0.0003, 0.0088]} /><meshBasicMaterial color="#ff2d55" toneMapped={false} /></mesh>
            </group>
          ))}
        </group>,
        model.chestBone,
      )}
    </group>
  )
}

/** 두 눈에서 떨어지는 눈물방울 (로봇 바깥 그룹 좌표로 계산) */
function Tears({ head, space }: { head: THREE.Object3D; space: React.RefObject<THREE.Group | null> }) {
  const N = 70
  const ref = useRef<THREE.InstancedMesh>(null)
  const drops = useMemo(() => Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 })), [])
  const next = useRef(0)
  const acc = useRef(0)
  const m = useMemo(() => new THREE.Matrix4(), [])
  const sc = useMemo(() => new THREE.Vector3(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const eye = useMemo(() => new THREE.Vector3(), [])
  useFrame((_, dt) => {
    const g = space.current
    if (!g || !ref.current) return
    acc.current += dt
    while (acc.current > 0.045) {
      acc.current -= 0.045
      for (const sd of [-1, 1]) {
        const d = drops[next.current]
        next.current = (next.current + 1) % N
        // 머리 뼈 좌표 (원본 단위 ×0.01): 눈 위치
        head.localToWorld(eye.set(sd * 0.0042, 0.0068, 0.0166))
        g.worldToLocal(d.p.copy(eye))
        d.v.set(sd * (0.25 + Math.random() * 0.35), 0.35 + Math.random() * 0.4, 0.35 + Math.random() * 0.3)
        d.life = 0.9
      }
    }
    drops.forEach((d, i) => {
      if (d.life > 0) {
        d.life -= dt
        d.v.y -= 4.2 * dt
        d.p.addScaledVector(d.v, dt)
      }
      const s = d.life > 0 ? 0.028 * Math.min(1, d.life * 3) : 0
      ref.current!.setMatrixAt(i, m.compose(d.p, q, sc.set(s, s * 1.5, s)))
    })
    ref.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color="#8fdcff" toneMapped={false} transparent opacity={0.9} />
    </instancedMesh>
  )
}
