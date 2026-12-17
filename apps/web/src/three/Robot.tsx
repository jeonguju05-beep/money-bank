import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { buildAndroid } from './android'
import { LedFace, type Face } from './ledFace'

/** CC0 로봇 뼈대·동작 (RobotExpressive, Tomás Laulhé). public/models/LICENSE.md 참고. 겉모습은 android.ts 의 흰 안드로이드 부품. */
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
/** 얼굴 LED 표정 */
export type Mood = Face
interface Props {
  skin: Skin
  height: number
  anim?: Anim
  /** 같은 동작을 다시 재생하고 싶을 때 바꾼다 */
  animKey?: number
  mood?: Mood
  /** 금고봇: 어깨·가슴 장갑 */
  armor?: boolean
  /** 무릎 꿇고 손으로 얼굴을 감싼 자세 (고정비가 빠져나갈 때) */
  kneel?: boolean
  /** 눈물 줄줄 */
  tears?: boolean
  /** 차렷: 애니메이션 없이 등·다리를 곧게 펴고 팔을 옆에 붙인 경비 자세 */
  stand?: boolean
  /** 동작은 그대로 하되 다리·등을 펴고, 팔 쓰는 동작이 없을 땐 팔도 옆에 붙인다 */
  upright?: boolean
  /** 값이 바뀔 때마다 하얗게 번쩍 (피격) */
  hit?: number
  position?: [number, number, number]
  rotationY?: number
  onClick?: (e: ThreeEvent<MouseEvent>) => void
}

export function Robot({ skin, height, anim = 'Idle', animKey = 0, mood = 'none', armor = false, kneel = false, tears = false, stand = false, upright = false, hit = 0, position, rotationY = 0, onClick }: Props) {
  const { scene, animations } = useGLTF(ROBOT_URL)
  const root = useRef<THREE.Group>(null)

  const model = useMemo(() => {
    const obj = clone(scene)
    const bone = (n: string) => { let b: THREE.Object3D | undefined; obj.traverse((o) => { if (!b && o.type === 'Bone' && o.name === n) b = o }); return b }
    // 무릎 꿇기용 뼈들. 발(IK 목표)은 정강이 끝에 붙도록 원래 위치를 정강이 좌표로 기억해 둔다.
    obj.updateMatrixWorld(true)
    const legs = (['L', 'R'] as const).map((sd) => {
      const upper = bone('UpperLeg' + sd)!, lower = bone('LowerLeg' + sd)!, foot = bone('Foot' + sd)!
      return { upper, lower, foot, footInShin: lower.worldToLocal(foot.getWorldPosition(new THREE.Vector3())) }
    })
    const arms = (['L', 'R'] as const).map((sd) => ({ sd, upper: bone('UpperArm' + sd)!, lower: bone('LowerArm' + sd)! }))
    const android = buildAndroid(obj, armor)
    const face = new LedFace()
    android.mats.Screen.map = face.texture
    return { obj, face, mats: android.mats, eyes: android.eyes, size: android.size, headBone: bone('Head'), chestBone: bone('Abdomen'), legs, arms }
  }, [scene, armor])
  const scale = height / model.size

  // 재질: 흰 외피·보조 패널·관절·발광부
  useEffect(() => {
    const { Main, Grey, Black, Glow } = model.mats
    Main.color.set(skin.main); Main.metalness = (skin.metal ?? 0.4) * 0.6; Main.roughness = 0.2; Main.emissive.set('#000')
    Grey.color.set(skin.trim)
    Black.color.set(skin.dark); Black.emissive.set(skin.glow); Black.emissiveIntensity = (skin.glowIntensity ?? 1) * 0.08
    Glow.color.set(skin.glow)
  }, [model, skin])

  // 표정: LED 화면에 그린다. 가끔 눈을 깜빡인다.
  useEffect(() => {
    model.face.render(mood, false)
    if (mood === 'dead') return
    let t: ReturnType<typeof setTimeout>
    const loop = () => {
      t = setTimeout(() => {
        model.face.render(mood, true)
        t = setTimeout(() => { model.face.render(mood, false); loop() }, 130)
      }, 2200 + Math.random() * 3500)
    }
    loop()
    return () => clearTimeout(t)
  }, [model, mood])
  useEffect(() => () => model.face.dispose(), [model])

  // 애니메이션
  const { actions, mixer } = useAnimations(animations, root)
  useEffect(() => {
    const a = actions[anim]
    if (!a || stand) return
    a.reset()
    a.setLoop(ONCE.has(anim) ? THREE.LoopOnce : THREE.LoopRepeat, Infinity)
    a.clampWhenFinished = true
    a.fadeIn(0.25).play()
    return () => { a.fadeOut(0.25) }
  }, [anim, animKey, actions, stand])

  // 바른 자세: 각 뼈가 다음 뼈를 향하는 방향을 원하는 방향으로 돌려 덧씌운다.
  // 다리·등·몸 높이는 늘 (쓰러짐·무릎 꿇기 중엔 빼고), 팔은 팔을 쓰는 동작이 없을 때만.
  // 지난 프레임에 덧씌운 값은 믹서가 덮어쓰지 않았으면 먼저 되돌려서 겹겹이 쌓이지 않게 한다.
  const kit = useMemo(() => {
    const find = (n: string) => {
      let hit: THREE.Object3D | undefined
      model.obj.traverse((o) => { if (o.name === n && (!hit || (o.type === 'Bone' && hit.type !== 'Bone'))) hit = o })
      return hit
    }
    const bone = (n: string) => { let b: THREE.Object3D | undefined; model.obj.traverse((o) => { if (!b && o.type === 'Bone' && o.name === n) b = o }); return b }
    const side = (sd: 'L' | 'R') => ({
      upperArm: bone('UpperArm' + sd), lowerArm: bone('LowerArm' + sd), palm: bone('Palm2' + sd),
      upperLeg: bone('UpperLeg' + sd), lowerLeg: bone('LowerLeg' + sd), shinEnd: find(`LowerLeg${sd}_end`), foot: bone('Foot' + sd),
    })
    return {
      body: bone('Body'), abdomen: bone('Abdomen'), torso: bone('Torso'), neck: bone('Neck'), head: bone('Head'), headEnd: find('Head_end'),
      sides: [side('L'), side('R')],
    }
  }, [model])
  const st = useMemo(() => ({
    a: new THREE.Vector3(), b: new THREE.Vector3(), cur: new THREE.Vector3(), want: new THREE.Vector3(),
    q: new THREE.Quaternion(), id: new THREE.Quaternion(), pw: new THREE.Quaternion(), bw: new THREE.Quaternion(), ow: new THREE.Quaternion(),
  }), [])
  const posed = useRef(new Map<THREE.Object3D, { q?: [THREE.Quaternion, THREE.Quaternion]; p?: [THREE.Vector3, THREE.Vector3] }>())
  const kneelW = useRef(0)
  /** 뼈 이름 → 그 뼈를 돌리는 동작들 */
  const movers = useMemo(() => {
    const m = new Map<string, Anim[]>()
    for (const clip of animations) for (const t of clip.tracks) {
      const [name, prop] = t.name.split('.')
      if (prop !== 'quaternion') continue
      m.set(name, [...(m.get(name) ?? []), clip.name as Anim])
    }
    return m
  }, [animations])
  useFrame((_, dt) => {
    // 1) 지난 프레임에 덧씌운 값 되돌리기
    for (const [b, r] of posed.current) {
      if (r.q && b.quaternion.equals(r.q[1])) b.quaternion.copy(r.q[0])
      if (r.p && b.position.equals(r.p[1])) b.position.copy(r.p[0])
    }
    posed.current.clear()
    if (!upright && !stand) return
    // 2) 얼마나 덧씌울지: 실제로 섞이고 있는 동작의 비중으로 정한다
    kneelW.current += ((kneel ? 1 : 0) - kneelW.current) * (1 - Math.exp(-6 * dt))
    const w = (n: Anim) => { const a = actions[n]; return a?.enabled && a.isScheduled() ? a.getEffectiveWeight() : 0 }
    const death = stand ? 0 : w('Death')
    const bodyW = Math.max(0, 1 - death - kneelW.current)
    /** 팔 뼈는 그 뼈를 직접 움직이는 동작이 섞이는 만큼만 비켜 준다 (손 흔들 때 반대쪽 팔은 그대로 내림) */
    const armW = (b: THREE.Object3D | undefined) => {
      if (stand) return 1
      let used = 0
      for (const n of (b && movers.get(b.name)) ?? []) used = Math.max(used, w(n))
      return Math.max(0, bodyW - used)
    }
    if (bodyW < 0.002) return
    const K = kit
    const obj = model.obj
    obj.updateMatrixWorld(true)
    obj.getWorldQuaternion(st.ow)
    const keepQ = (b: THREE.Object3D) => { const r = posed.current.get(b) ?? {}; r.q ??= [b.quaternion.clone(), new THREE.Quaternion()]; posed.current.set(b, r); return r }
    const keepP = (b: THREE.Object3D) => { const r = posed.current.get(b) ?? {}; r.p ??= [b.position.clone(), new THREE.Vector3()]; posed.current.set(b, r); return r }
    /** b 에서 child 로 가는 방향을 (모델 좌표의) dir 쪽으로 k 만큼 돌린다 */
    const aim = (b: THREE.Object3D | undefined, child: THREE.Object3D | undefined, dir: [number, number, number], k: number) => {
      if (!b?.parent || !child || k < 0.002) return
      const r = keepQ(b)
      b.getWorldPosition(st.a)
      child.getWorldPosition(st.b)
      st.cur.subVectors(st.b, st.a).normalize()
      st.want.set(...dir).normalize().applyQuaternion(st.ow)
      st.q.setFromUnitVectors(st.cur, st.want)
      if (k < 1) st.q.slerpQuaternions(st.id, st.q, k)
      b.getWorldQuaternion(st.bw)
      b.parent.getWorldQuaternion(st.pw)
      b.quaternion.copy(st.pw.invert().multiply(st.q).multiply(st.bw))
      r.q![1].copy(b.quaternion)
      b.updateMatrixWorld(true)
    }
    aim(K.abdomen, K.torso, [0, 1, 0], bodyW)
    aim(K.torso, K.neck, [0, 1, 0], bodyW)
    // 머리는 고개 젓기 같은 동작이 있으니 차렷일 때만 세운다
    if (stand) {
      aim(K.neck, K.head, [0, 1, 0.04], 1)
      aim(K.head, K.headEnd, [0, 1, 0], 1)
    }
    for (const s of K.sides) {
      // 바깥쪽 부호: 모델 좌표에서 이 팔이 어느 쪽에 있는지
      const out = s.upperArm ? Math.sign(obj.worldToLocal(s.upperArm.getWorldPosition(st.a)).x) || 1 : 1
      aim(s.upperArm, s.lowerArm, [out * 0.16, -1, 0.02], armW(s.upperArm))
      aim(s.lowerArm, s.palm, [out * 0.06, -1, 0.1], armW(s.lowerArm))
      aim(s.upperLeg, s.lowerLeg, [out * 0.05, -1, 0], bodyW)
      aim(s.lowerLeg, s.shinEnd, [0, -1, 0], bodyW)
    }
    // 다리를 편 만큼 몸통을 들어 올려 정강이 끝이 발목 높이에 오게 한다
    if (K.body?.parent) {
      let endY = Infinity, footY = Infinity
      for (const s of K.sides) {
        if (s.shinEnd) endY = Math.min(endY, s.shinEnd.getWorldPosition(st.a).y)
        if (s.foot) footY = Math.min(footY, s.foot.getWorldPosition(st.a).y)
      }
      if (Number.isFinite(endY) && Number.isFinite(footY)) {
        const r = keepP(K.body)
        K.body.parent.getWorldScale(st.b)
        K.body.position.y += ((footY - endY) / st.b.y) * bodyW
        r.p![1].copy(K.body.position)
        K.body.updateMatrixWorld(true)
      }
    }
    // 발은 정강이 바로 아래로 (높이는 그대로)
    for (const s of K.sides) {
      if (!s.foot?.parent || !s.shinEnd) continue
      const r = keepP(s.foot)
      const p = s.foot.parent.worldToLocal(s.shinEnd.getWorldPosition(st.a))
      s.foot.position.x += (p.x - s.foot.position.x) * bodyW
      s.foot.position.z += (p.z - s.foot.position.z) * bodyW
      r.p![1].copy(s.foot.position)
    }
  })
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
      turn(a.upper, [1, 0, 0], -1.2)
      turn(a.upper, [0, 0, 1], inward * 0.4)
      turn(a.upper, [0, 1, 0], inward * 0.7)
      turn(a.lower, [1, 0, 0], -1.05)
      turn(a.lower, [0, 0, 1], -inward * 0.7)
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

  const outer = useRef<THREE.Group>(null)
  return (
    <group ref={outer} position={position} rotation-y={rotationY} onClick={onClick}>
      {tears && <Tears eyes={model.eyes} space={outer} />}
      <group ref={root} scale={scale}>
        <primitive object={model.obj} />
      </group>
    </group>
  )
}

/** 두 눈에서 떨어지는 눈물방울 (로봇 바깥 그룹 좌표로 계산) */
function Tears({ eyes, space }: { eyes: THREE.Object3D[]; space: React.RefObject<THREE.Group | null> }) {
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
      for (const [i, e] of eyes.entries()) {
        const sd = i === 0 ? -1 : 1
        const d = drops[next.current]
        next.current = (next.current + 1) % N
        e.getWorldPosition(eye)
        g.worldToLocal(d.p.copy(eye))
        d.v.set(sd * (0.15 + Math.random() * 0.25), 0.2 + Math.random() * 0.3, 0.3 + Math.random() * 0.25)
        d.life = 0.9
      }
    }
    drops.forEach((d, i) => {
      if (d.life > 0) {
        d.life -= dt
        d.v.y -= 4.2 * dt
        d.p.addScaledVector(d.v, dt)
      }
      const s = d.life > 0 ? 0.02 * Math.min(1, d.life * 3) : 0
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
