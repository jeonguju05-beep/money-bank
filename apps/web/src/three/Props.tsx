import { Billboard, Line } from '@react-three/drei'
import { createPortal, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { canvasTex, FONT } from './World3D'
import * as THREE from 'three'

type V3 = [number, number, number]

/** 창구 부스: 데스크 + 칸막이 + 뒤쪽 조명 패널 (로봇 실루엣이 배경에서 또렷하게 보이도록) */
/** 부스 뒷벽 전광판: 지금 이 창구에 남은 돈. 바뀌면 숫자가 굴러가며 따라간다. */
function BalanceBoard({ balance, label, color, width, active }: { balance: number; label: string; color: string; width: number; active?: boolean }) {
  const W = 1024, H = 300
  const { canvas, tex } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = W; canvas.height = H
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return { canvas, tex }
  }, [])
  useEffect(() => () => tex.dispose(), [tex])
  const shown = useRef<number | null>(null)
  const drawn = useRef('')
  const flash = useRef(0)
  const paint = (v: number, glow: number) => {
    const neg = v < 0
    const text = (neg ? '-' : '') + Math.abs(Math.round(v)).toLocaleString('ko-KR') + '원'
    const key = text + glow.toFixed(2)
    if (key === drawn.current) return
    drawn.current = key
    const g = canvas.getContext('2d')!
    g.clearRect(0, 0, W, H)
    // 반투명 유리판 + 창구색 테두리
    g.fillStyle = 'rgba(4, 8, 20, 0.72)'
    g.beginPath(); g.roundRect(6, 6, W - 12, H - 12, 26); g.fill()
    g.strokeStyle = color; g.lineWidth = 4; g.globalAlpha = 0.85; g.stroke(); g.globalAlpha = 1
    // 주사선
    g.fillStyle = 'rgba(255,255,255,0.035)'
    for (let y = 14; y < H - 14; y += 6) g.fillRect(14, y, W - 28, 2)
    g.textAlign = 'center'
    g.fillStyle = color
    g.font = `700 46px ${FONT}`
    g.fillText(`${label} 창구 잔액`, W / 2, 84)
    const col = neg ? '#ff4d6d' : '#ffffff'
    let size = 138
    g.font = `800 ${size}px ${FONT}`
    while (g.measureText(text).width > W - 90 && size > 60) { size -= 6; g.font = `800 ${size}px ${FONT}` }
    g.shadowColor = neg ? '#ff4d6d' : color
    g.shadowBlur = 26 + glow * 40
    g.fillStyle = col
    g.fillText(text, W / 2, 222)
    g.shadowBlur = 0
    tex.needsUpdate = true
  }
  useFrame((_, dt) => {
    if (shown.current === null) shown.current = balance
    const diff = balance - shown.current
    if (Math.abs(diff) > 0.5) {
      if (flash.current < 0.05) flash.current = 1
      shown.current += diff * (1 - Math.exp(-4.5 * dt))
      if (Math.abs(balance - shown.current) < 1) shown.current = balance
    }
    flash.current = Math.max(0, flash.current - dt * 1.2)
    paint(shown.current, flash.current)
  })
  const bw = Math.min(width - 0.8, 1.95)
  return (
    <mesh position={[0, 2.5, -1.0]}>
      <planeGeometry args={[bw, bw * (H / W)]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} opacity={active ? 1 : 0.85} />
    </mesh>
  )
}

/** 창구 뒷벽에 흐르는 숫자 비 (흰 글자, 재질 색으로 물들임). 창구마다 따로 흐르도록 하나씩 만든다. */
function codeRain() {
  let seed = 1 + Math.floor(Math.random() * 1e6)
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const t = canvasTex(256, 512, (g) => {
    g.font = 'bold 18px Consolas, "Courier New", monospace'
    g.textAlign = 'center'
    g.fillStyle = '#ffffff'
    const chars = '0123456789₩$%01'
    for (let x = 12; x < 256; x += 24) {
      let y = rnd() * 120
      while (y < 512) {
        const len = 4 + Math.floor(rnd() * 9)
        for (let k = 0; k < len && y < 512; k++, y += 20) {
          g.globalAlpha = k === len - 1 ? 0.95 : 0.08 + (k / len) * 0.45
          g.fillText(chars[Math.floor(rnd() * chars.length)], x, y)
        }
        y += 30 + rnd() * 140
      }
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

export function CounterDesk({ position, width, color, label, active, balance, onClick }: {
  position: V3; width: number; color: string; label: string; active?: boolean; balance?: number; onClick?: () => void
}) {
  // 뒷벽: 어두운 디지털 화면 (격자 + 회로선 + 로봇 뒤 빛 번짐)
  const back = useMemo(() => canvasTex(512, 512, (g) => {
    g.fillStyle = '#070b22'
    g.fillRect(0, 0, 512, 512)
    g.strokeStyle = color
    g.globalAlpha = 0.16
    g.lineWidth = 1
    for (let i = 0; i <= 512; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke()
      g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke()
    }
    // 회로선: 격자를 따라 꺾이는 빛줄과 끝점
    let seed = color.charCodeAt(1) * 97 + color.charCodeAt(3)
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    g.globalAlpha = 0.55
    g.lineWidth = 2.5
    g.fillStyle = color
    for (let k = 0; k < 14; k++) {
      let x = Math.floor(rnd() * 16) * 32, y = Math.floor(rnd() * 16) * 32
      g.beginPath(); g.moveTo(x, y)
      for (let st = 0; st < 4; st++) {
        if (rnd() < 0.5) x += (rnd() < 0.5 ? -1 : 1) * 32 * (1 + Math.floor(rnd() * 3))
        else y += (rnd() < 0.5 ? -1 : 1) * 32 * (1 + Math.floor(rnd() * 3))
        g.lineTo(x, y)
      }
      g.stroke()
      g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill()
    }
    g.globalAlpha = 1
    const gr = g.createRadialGradient(256, 220, 10, 256, 256, 300)
    gr.addColorStop(0, color + 'aa')
    gr.addColorStop(0.5, color + '30')
    gr.addColorStop(1, color + '00')
    g.fillStyle = gr
    g.fillRect(0, 0, 512, 512)
  }), [color])
  const rain = useMemo(() => codeRain(), [])
  // 데스크 앞 유리 명판: 번호 없이 창구 이름만
  const front = useMemo(() => canvasTex(512, 160, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 160)
    gr.addColorStop(0, 'rgba(255,255,255,0.85)')
    gr.addColorStop(1, 'rgba(214,224,255,0.75)')
    g.fillStyle = gr
    g.beginPath(); g.roundRect(4, 4, 504, 152, 40); g.fill()
    g.strokeStyle = color; g.lineWidth = 5; g.stroke()
    g.textAlign = 'center'
    g.fillStyle = color
    g.font = `800 78px ${FONT}`
    g.fillText(label, 256, 108)
  }), [color, label])
  const edge = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(({ clock }, dt) => {
    if (edge.current) edge.current.opacity = active ? 0.75 + Math.sin(clock.elapsedTime * 5) * 0.25 : 0.7
    rain.offset.y += dt * 0.06
  })
  const w = width
  return (
    <group
      position={position}
      onClick={(e) => { e.stopPropagation(); onClick?.() }}
      onPointerOver={() => { if (onClick) document.body.style.cursor = 'pointer' }}
      onPointerOut={() => { document.body.style.cursor = '' }}
    >
      {/* 로봇이 서는 단 */}
      <mesh position={[0, 0.225, -0.3]} receiveShadow><boxGeometry args={[w - 0.2, 0.45, 1.3]} /><meshStandardMaterial color="#e9edff" metalness={0.3} roughness={0.3} /></mesh>
      {/* 뒤쪽 조명 패널 */}
      <mesh position={[0, 1.95, -1.05]}><planeGeometry args={[w - 0.3, 2.9]} /><meshStandardMaterial color="#262c6e" metalness={0.4} roughness={0.35} /></mesh>
      <mesh position={[0, 1.95, -1.04]}><planeGeometry args={[w - 0.3, 2.9]} /><meshBasicMaterial map={back} transparent toneMapped={false} depthWrite={false} opacity={active ? 1 : 0.85} /></mesh>
      <mesh position={[0, 1.95, -1.035]}><planeGeometry args={[w - 0.3, 2.9]} /><meshBasicMaterial map={rain} color={color} transparent blending={THREE.AdditiveBlending} toneMapped={false} depthWrite={false} opacity={active ? 0.5 : 0.3} /></mesh>
      {balance !== undefined && <BalanceBoard balance={balance} label={label} color={color} width={w} active={active} />}
      {/* 칸막이 기둥 */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * (w / 2), 0, 0]}>
          <mesh position={[0, 1.7, -0.3]} castShadow><boxGeometry args={[0.12, 3.4, 1.0]} /><meshPhysicalMaterial color="#f4f6ff" metalness={0.3} roughness={0.18} clearcoat={1} /></mesh>
          <mesh position={[0, 1.7, 0.21]}><boxGeometry args={[0.03, 3.3, 0.02]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
        </group>
      ))}
      {/* 상단 간판 띠 */}
      <mesh position={[0, 3.45, -0.3]}><boxGeometry args={[w + 0.1, 0.14, 1.0]} /><meshPhysicalMaterial color="#f4f6ff" metalness={0.3} roughness={0.18} clearcoat={1} /></mesh>
      <mesh position={[0, 3.45, 0.205]}><planeGeometry args={[w + 0.1, 0.04]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
      {/* 데스크 */}
      <mesh position={[0, 0.41, 0.95]} castShadow receiveShadow><boxGeometry args={[w - 0.16, 0.82, 0.6]} /><meshPhysicalMaterial color="#eef1ff" metalness={0.25} roughness={0.2} clearcoat={1} /></mesh>
      <mesh position={[0, 0.845, 0.92]} castShadow><boxGeometry args={[w - 0.1, 0.05, 0.8]} /><meshPhysicalMaterial color="#cfdcff" metalness={0.1} roughness={0.05} transmission={0.6} thickness={0.2} transparent opacity={0.85} /></mesh>
      <mesh position={[0, 0.815, 1.325]}><boxGeometry args={[w - 0.1, 0.02, 0.02]} /><meshBasicMaterial ref={edge} color={color} toneMapped={false} transparent /></mesh>
      <mesh position={[0, 0.43, 1.256]}><planeGeometry args={[Math.min(1.9, w * 0.62), Math.min(1.9, w * 0.62) * 0.3125]} /><meshBasicMaterial map={front} transparent toneMapped={false} /></mesh>
      {/* 데스크 위 홀로 모니터 */}
      <mesh position={[w * 0.3, 1.1, 0.95]} rotation={[-0.15, -0.35, 0]}><planeGeometry args={[0.5, 0.32]} /><meshBasicMaterial color={color} transparent opacity={0.25} toneMapped={false} side={THREE.DoubleSide} depthWrite={false} /></mesh>
      {/* 로봇 정면 조명 */}
      <pointLight position={[0, 2.6, 1.9]} color="#f3f0ff" intensity={active ? 7 : 4.5} distance={5} />
    </group>
  )
}

/** 1인칭 레이저 총. 카메라에 붙어 화면 오른쪽 아래에 보인다. */
export function Gun({ visible, shot, aim, muzzle }: { visible: boolean; shot: number; aim: V3 | null; muzzle: React.RefObject<THREE.Object3D | null> }) {
  const { camera, scene } = useThree()
  useEffect(() => {
    scene.add(camera)
    return () => { scene.remove(camera) }
  }, [camera, scene])
  const g = useRef<THREE.Group>(null)
  const flash = useRef<THREE.Mesh>(null)
  const light = useRef<THREE.PointLight>(null)
  const kick = useRef(0)
  const show = useRef(0)
  const q = useRef(new THREE.Quaternion())
  useEffect(() => { if (shot) kick.current = 1 }, [shot])
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), t: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), r: new THREE.Quaternion(), e: new THREE.Euler() }), [])
  useFrame((_, dt) => {
    const o = g.current
    if (!o) return
    show.current = THREE.MathUtils.damp(show.current, visible ? 1 : 0, 9, dt)
    kick.current = Math.max(0, kick.current - dt * 6)
    o.visible = show.current > 0.02
    o.scale.setScalar(0.42)
    o.position.set(0.19, -0.135 - (1 - show.current) * 0.3, -0.62 + kick.current * 0.05)
    // 조준: 카메라 좌표계에서 목표를 바라본다
    if (aim) tmp.t.set(...aim)
    else camera.localToWorld(tmp.t.set(-0.15, 0.05, -20))
    camera.worldToLocal(tmp.t)
    tmp.m.lookAt(o.position, tmp.t, tmp.up)
    tmp.r.setFromRotationMatrix(tmp.m)
    q.current.slerp(tmp.r, 1 - Math.exp(-14 * dt))
    o.quaternion.copy(q.current).multiply(tmp.r.setFromEuler(tmp.e.set(kick.current * 0.35, 0, 0)))
    const on = kick.current > 0.72
    if (flash.current) { flash.current.visible = on; flash.current.rotation.z = Math.random() * Math.PI }
    if (light.current) light.current.intensity = on ? 6 : 0
  })
  const body = <meshStandardMaterial color="#1f1a3c" metalness={0.85} roughness={0.3} />
  return createPortal(
    <group ref={g}>
      <mesh position={[0, 0, -0.18]}><boxGeometry args={[0.1, 0.12, 0.42]} />{body}</mesh>
      <mesh position={[0, 0.075, -0.2]}><boxGeometry args={[0.07, 0.035, 0.34]} /><meshStandardMaterial color="#383066" metalness={0.9} roughness={0.2} /></mesh>
      <mesh position={[0, 0.015, -0.48]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.028, 0.034, 0.22, 20]} /><meshStandardMaterial color="#cfcaf0" metalness={1} roughness={0.15} /></mesh>
      <mesh position={[0, 0.015, -0.58]}><torusGeometry args={[0.034, 0.008, 8, 24]} /><meshBasicMaterial color="#ff4fd8" toneMapped={false} /></mesh>
      <mesh position={[0.051, 0.01, -0.2]}><boxGeometry args={[0.004, 0.018, 0.3]} /><meshBasicMaterial color="#ff4fd8" toneMapped={false} /></mesh>
      <mesh position={[-0.051, 0.01, -0.2]}><boxGeometry args={[0.004, 0.018, 0.3]} /><meshBasicMaterial color="#ff4fd8" toneMapped={false} /></mesh>
      <mesh position={[0, -0.13, 0.0]} rotation-x={-0.28}><boxGeometry args={[0.075, 0.2, 0.1]} />{body}</mesh>
      <mesh position={[0, -0.035, 0.06]}><boxGeometry args={[0.06, 0.045, 0.1]} /><meshBasicMaterial color="#38bdf8" toneMapped={false} /></mesh>
      <object3D ref={muzzle} position={[0, 0.015, -0.62]} />
      <mesh ref={flash} position={[0, 0.015, -0.66]} visible={false}>
        <planeGeometry args={[0.32, 0.32]} />
        <meshBasicMaterial map={FLASH()} color="#ff9be8" transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <pointLight ref={light} position={[0, 0.05, -0.7]} color="#ff7be0" intensity={0} distance={3} />
    </group>,
    camera,
  )
}

let flashTex: THREE.Texture | null = null
function FLASH() {
  flashTex ??= canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62)
    gr.addColorStop(0, 'rgba(255,255,255,1)')
    gr.addColorStop(0.3, 'rgba(255,120,220,0.8)')
    gr.addColorStop(1, 'rgba(255,0,150,0)')
    g.fillStyle = gr
    g.beginPath()
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, r = i % 2 ? 26 : 62
      g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r)
    }
    g.fill()
  })
  return flashTex
}

/** 경찰봇 드론 */
export function Drone({ slot, down, delay = 0, onClick }: { slot: V3; down: boolean; delay?: number; onClick?: (e: ThreeEvent<MouseEvent>) => void }) {
  const g = useRef<THREE.Group>(null)
  const rotors = useRef<THREE.Group>(null)
  const sirenR = useRef<THREE.MeshBasicMaterial>(null)
  const sirenB = useRef<THREE.MeshBasicMaterial>(null)
  const state = useRef({ t: -delay, vy: 0, spin: 0 })
  useFrame(({ clock }, dt) => {
    const o = g.current
    if (!o) return
    const s = state.current
    s.t += dt
    if (!down) {
      const k = Math.min(1, Math.max(0, s.t / 0.9))
      const e = 1 - Math.pow(1 - k, 3)
      o.position.set(slot[0], THREE.MathUtils.lerp(slot[1] + 7, slot[1], e) + Math.sin(clock.elapsedTime * 2.2 + slot[0]) * 0.12, slot[2])
      o.rotation.z = Math.sin(clock.elapsedTime * 1.7) * 0.08
    } else if (o.position.y > -2) {
      s.vy -= 14 * dt
      o.position.y += s.vy * dt
      o.position.x += dt * 0.8
      o.rotation.x += dt * 6
      o.rotation.z += dt * 4
    }
    if (rotors.current) rotors.current.children.forEach((r) => (r.rotation.y += dt * 40))
    const on = Math.floor(clock.elapsedTime * 4) % 2 === 0
    if (sirenR.current) sirenR.current.color.set(on && !down ? '#ff2d55' : '#330510')
    if (sirenB.current) sirenB.current.color.set(!on && !down ? '#3d8ef0' : '#06122a')
  })
  return (
    <group ref={g} position={[slot[0], slot[1] + 7, slot[2]]} onClick={onClick}>
      <mesh castShadow>
        <sphereGeometry args={[0.36, 32, 32]} />
        <meshStandardMaterial color="#e8ecff" metalness={0.8} roughness={0.2} />
      </mesh>
      <mesh rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.37, 0.045, 12, 48]} />
        <meshBasicMaterial color="#3d8ef0" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 0.32]}>
        <sphereGeometry args={[0.12, 24, 24]} />
        <meshBasicMaterial color={down ? '#331018' : '#ff2d55'} toneMapped={false} />
      </mesh>
      <mesh position={[-0.09, 0.38, 0]}><boxGeometry args={[0.13, 0.08, 0.1]} /><meshBasicMaterial ref={sirenR} toneMapped={false} /></mesh>
      <mesh position={[0.09, 0.38, 0]}><boxGeometry args={[0.13, 0.08, 0.1]} /><meshBasicMaterial ref={sirenB} toneMapped={false} /></mesh>
      <group ref={rotors}>
        {[-0.62, 0.62].map((x) => (
          <group key={x} position={[x, 0.12, 0]}>
            <mesh><cylinderGeometry args={[0.03, 0.03, 0.2]} /><meshStandardMaterial color="#555" /></mesh>
            <mesh position-y={0.1}><boxGeometry args={[0.7, 0.015, 0.07]} /><meshStandardMaterial color="#c4b5fd" transparent opacity={0.6} /></mesh>
          </group>
        ))}
      </group>
      <mesh position={[-0.31, 0.12, 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.04, 0.04, 0.3]} /><meshStandardMaterial color="#aaa" metalness={1} /></mesh>
      <mesh position={[0.31, 0.12, 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.04, 0.04, 0.3]} /><meshStandardMaterial color="#aaa" metalness={1} /></mesh>
      {!down && <pointLight color="#ff2d55" intensity={2} distance={3} />}
      {/* 클릭 판정을 넉넉하게 */}
      <mesh><sphereGeometry args={[0.8, 12, 12]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
    </group>
  )
}

/** 금고 안쪽 깊은 곳의 블랙홀: 보라·군청빛 사건의 지평선, 빛나는 광자 고리, 빨려 들어가며 도는 강착 원반. pull이 1이면 빠르게 돌며 커진다. */
let swirlTex: THREE.CanvasTexture | undefined
let coreTex: THREE.CanvasTexture | undefined
function BlackHole({ position, pull }: { position: V3; pull: boolean }) {
  swirlTex ??= canvasTex(512, 512, (g) => {
    const bg = g.createRadialGradient(256, 256, 0, 256, 256, 256)
    bg.addColorStop(0, '#2a1470')
    bg.addColorStop(0.45, '#1a2a8c')
    bg.addColorStop(0.75, '#3a1a7a')
    bg.addColorStop(1, '#0e1650')
    g.fillStyle = bg
    g.fillRect(0, 0, 512, 512)
    g.translate(256, 256)
    // 바깥에서 안으로 감겨 드는 나선 팔
    for (let arm = 0; arm < 5; arm++) {
      for (let k = 0; k < 260; k++) {
        const t = k / 260
        const r = 250 * (1 - t) + 50 * t
        const a = arm * ((Math.PI * 2) / 5) + t * Math.PI * 3.2
        const w = 3 + (1 - t) * 12
        const light = 55 + t * 35
        g.fillStyle = `hsla(${225 + t * 40}, 100%, ${light}%, ${0.12 + t * 0.45})`
        g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, w, 0, Math.PI * 2); g.fill()
      }
    }
    // 지평선 바로 바깥의 밝은 띠
    const gr = g.createRadialGradient(0, 0, 40, 0, 0, 140)
    gr.addColorStop(0, 'rgba(255,255,255,0)')
    gr.addColorStop(0.28, 'rgba(220,232,255,0.95)')
    gr.addColorStop(0.5, 'rgba(140,120,255,0.45)')
    gr.addColorStop(1, 'rgba(60,40,160,0)')
    g.fillStyle = gr
    g.beginPath(); g.arc(0, 0, 140, 0, Math.PI * 2); g.fill()
  })
  coreTex ??= canvasTex(256, 256, (g) => {
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128)
    gr.addColorStop(0, '#05061c')
    gr.addColorStop(0.55, '#141a5c')
    gr.addColorStop(0.85, '#3a1d82')
    gr.addColorStop(1, '#5a2aa8')
    g.fillStyle = gr
    g.fillRect(0, 0, 256, 256)
  })
  const disc = useRef<THREE.Mesh>(null)
  const core = useRef<THREE.Group>(null)
  const speed = useRef(0.6)
  useFrame((_, dt) => {
    speed.current = THREE.MathUtils.damp(speed.current, pull ? 7 : 0.6, 1.5, dt)
    if (disc.current) disc.current.rotation.z += dt * speed.current
    if (core.current) core.current.scale.setScalar(THREE.MathUtils.damp(core.current.scale.x, pull ? 3.2 : 1, 1.1, dt))
  })
  return (
    <group position={position}>
      <mesh ref={disc}><circleGeometry args={[1.94, 64]} /><meshBasicMaterial map={swirlTex} fog={false} /></mesh>
      <group ref={core} position-z={0.02}>
        <mesh><circleGeometry args={[0.55, 48]} /><meshBasicMaterial map={coreTex} fog={false} /></mesh>
        <mesh position-z={0.005}><ringGeometry args={[0.55, 0.6, 64]} /><meshBasicMaterial color="#dfe6ff" fog={false} /></mesh>
        <mesh position-z={0.004}><ringGeometry args={[0.6, 0.78, 64]} /><meshBasicMaterial color="#9a8cff" transparent opacity={0.45} fog={false} /></mesh>
      </group>
    </group>
  )
}

/** 원형 금고 문. 열리면 안쪽 통로 끝의 블랙홀이 보인다. */
export function VaultDoor({ position, open, scale = 1, ajar = 0, glowColor = '#8f7bff' }: {
  position: V3; open: boolean; scale?: number
  /** 닫혀 있을 때도 살짝 열어 둘 각도(라디안). 틈으로 빛이 새어 나온다. */
  ajar?: number
  glowColor?: string
}) {
  const door = useRef<THREE.Group>(null)
  const wheel = useRef<THREE.Group>(null)
  const glow = useRef<THREE.PointLight>(null)
  useFrame((_, dt) => {
    if (wheel.current) wheel.current.rotation.z += dt * (open ? 5 : 0.12)
    if (door.current) door.current.rotation.y = THREE.MathUtils.damp(door.current.rotation.y, open ? -1.95 : -ajar, 2.2, dt)
    if (glow.current) glow.current.intensity = THREE.MathUtils.damp(glow.current.intensity, open ? 10 : ajar ? 18 : 3, 2, dt)
  })
  const steel = <meshStandardMaterial color="#dfe4f5" metalness={0.7} roughness={0.18} />
  return (
    <group position={position} scale={scale}>
      {/* 문틀 */}
      <mesh position-z={-0.15} castShadow><torusGeometry args={[2.12, 0.3, 32, 96]} />{steel}</mesh>
      {Array.from({ length: 16 }, (_, i) => (
        <mesh key={i} position={[Math.cos((i / 16) * Math.PI * 2) * 2.12, Math.sin((i / 16) * Math.PI * 2) * 2.12, 0.14]}>
          <sphereGeometry args={[0.07, 12, 12]} /><meshStandardMaterial color="#9fc2ff" metalness={1} roughness={0.2} />
        </mesh>
      ))}
      {/* 안쪽 통로 + 블랙홀 */}
      <mesh position-z={-1.1} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[1.95, 1.95, 1.9, 48, 1, true]} />
        <meshStandardMaterial color="#1c2150" metalness={0.8} roughness={0.3} side={THREE.BackSide} />
      </mesh>
      <BlackHole position={[0, 0, -2.04]} pull={open} />
      <pointLight ref={glow} position={[0, 0.4, -0.9]} color={glowColor} intensity={3} distance={9} />
      {/* 문 (왼쪽 경첩) */}
      <group ref={door} position={[-1.95, 0, 0]}>
        <group position={[1.95, 0, 0]}>
          <mesh rotation-x={Math.PI / 2} castShadow><cylinderGeometry args={[1.95, 1.95, 0.42, 64]} /><meshPhysicalMaterial color="#f2f5ff" metalness={0.55} roughness={0.14} clearcoat={1} /></mesh>
          {[1.55, 1.05].map((r) => (
            <mesh key={r} position-z={0.215}><ringGeometry args={[r - 0.04, r, 64]} /><meshStandardMaterial color="#9fc2ff" metalness={1} roughness={0.15} /></mesh>
          ))}
          <mesh position-z={0.22}><ringGeometry args={[1.72, 1.76, 64]} /><meshBasicMaterial color="#7fb2ff" toneMapped={false} /></mesh>
          {/* 가운데 푸른 유리 원판 */}
          <mesh position-z={0.218}><circleGeometry args={[1.0, 64]} /><meshPhysicalMaterial color="#9cc0ff" metalness={0.1} roughness={0.05} transparent opacity={0.6} emissive="#6f9cff" emissiveIntensity={0.35} /></mesh>
          <group ref={wheel} position-z={0.36}>
            {[0, 1, 2].map((i) => (
              <mesh key={i} rotation-z={(i * Math.PI) / 3}><boxGeometry args={[1.7, 0.1, 0.1]} /><meshStandardMaterial color="#c9d6f5" metalness={1} roughness={0.12} /></mesh>
            ))}
            {Array.from({ length: 6 }, (_, i) => (
              <mesh key={i} position={[Math.cos((i / 6) * Math.PI * 2) * 0.85, Math.sin((i / 6) * Math.PI * 2) * 0.85, 0]}>
                <sphereGeometry args={[0.1, 14, 14]} /><meshStandardMaterial color="#c9d6f5" metalness={1} roughness={0.12} />
              </mesh>
            ))}
            <mesh rotation-x={Math.PI / 2}><cylinderGeometry args={[0.26, 0.26, 0.16, 32]} /><meshStandardMaterial color="#ffffff" metalness={1} roughness={0.08} /></mesh>
          </group>
          {/* 잠금 볼트 */}
          {Array.from({ length: 8 }, (_, i) => (
            <mesh key={i} position={[Math.cos((i / 8) * Math.PI * 2) * 1.88, Math.sin((i / 8) * Math.PI * 2) * 1.88, 0]} rotation-z={(i / 8) * Math.PI * 2}>
              <boxGeometry args={[0.3, 0.16, 0.3]} /><meshStandardMaterial color="#c4cdea" metalness={1} roughness={0.2} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  )
}

/** 레이저 */
export function Beam({ from, to, enemy }: { from: V3; to: V3; enemy?: boolean }) {
  return (
    <group>
      <Line points={[from, to]} color={enemy ? '#ff2d55' : '#ff7ae6'} lineWidth={enemy ? 3 : 6} transparent opacity={0.55} toneMapped={false} />
      <Line points={[from, to]} color="#ffffff" lineWidth={enemy ? 1 : 2} toneMapped={false} />
    </group>
  )
}

/** 명중/폭발 섬광 */
export function Burst({ at, big }: { at: V3; big?: boolean }) {
  const m = useRef<THREE.Mesh>(null)
  const l = useRef<THREE.PointLight>(null)
  const t = useRef(0)
  useFrame((_, dt) => {
    t.current += dt
    const k = t.current / (big ? 0.7 : 0.35)
    if (m.current) {
      m.current.scale.setScalar((big ? 1.4 : 0.5) * Math.min(1, k * 2))
      ;(m.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k)
    }
    if (l.current) l.current.intensity = Math.max(0, (big ? 40 : 12) * (1 - k))
  })
  return (
    <group position={at}>
      <mesh ref={m}>
        <icosahedronGeometry args={[1, 1]} />
        <meshBasicMaterial color={big ? '#ffcf70' : '#ffd6f6'} transparent toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <pointLight ref={l} color="#ffb86b" distance={8} />
    </group>
  )
}

/** 포물선으로 날아가는 물체 (동전·데이터 큐브) */
function Flyer({ from, to, delay, dur, children }: { from: V3; to: V3; delay: number; dur: number; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  const t = useRef(-delay)
  useFrame((_, dt) => {
    t.current += dt
    const o = g.current
    if (!o) return
    const k = Math.min(1, Math.max(0, t.current / dur))
    o.visible = t.current > 0 && k < 1
    o.position.set(
      THREE.MathUtils.lerp(from[0], to[0], k),
      THREE.MathUtils.lerp(from[1], to[1], k) + Math.sin(k * Math.PI) * 1.6,
      THREE.MathUtils.lerp(from[2], to[2], k),
    )
    o.rotation.y += dt * 8
  })
  return <group ref={g} visible={false}>{children}</group>
}

export function Coins({ from, to, count = 16 }: { from: V3; to: V3; count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Flyer key={i} from={[from[0] + ((i * 37) % 9) / 10 - 0.4, from[1] + ((i * 13) % 5) / 10, from[2]]} to={to} delay={i * 0.06} dur={0.9}>
          <mesh rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.16, 0.16, 0.04, 6]} />
            <meshStandardMaterial color="#ffcf70" emissive="#ffb020" emissiveIntensity={1.6} metalness={1} roughness={0.2} toneMapped={false} />
          </mesh>
        </Flyer>
      ))}
    </>
  )
}

export function DataCubeFlight({ from, to }: { from: V3; to: V3 }) {
  return (
    <Flyer from={from} to={to} delay={0} dur={1}>
      <mesh>
        <boxGeometry args={[0.32, 0.32, 0.32]} />
        <meshStandardMaterial color="#7dd3fc" emissive="#38bdf8" emissiveIntensity={2.2} transparent opacity={0.9} toneMapped={false} />
      </mesh>
      <pointLight color="#38bdf8" intensity={6} distance={3} />
    </Flyer>
  )
}

/** 조준선 */
export function Reticle({ at, size = 0.6 }: { at: V3; size?: number }) {
  const g = useRef<THREE.Group>(null)
  useFrame((_, dt) => { if (g.current) g.current.rotation.z += dt * 1.5 })
  return (
    <Billboard position={at}>
      <group ref={g} scale={size}>
        <mesh>
          <ringGeometry args={[0.9, 1, 48, 1, 0, Math.PI * 0.4]} />
          <meshBasicMaterial color="#ff2d55" toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh rotation-z={Math.PI * 0.66}>
          <ringGeometry args={[0.9, 1, 48, 1, 0, Math.PI * 0.4]} />
          <meshBasicMaterial color="#ff2d55" toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh rotation-z={Math.PI * 1.33}>
          <ringGeometry args={[0.9, 1, 48, 1, 0, Math.PI * 0.4]} />
          <meshBasicMaterial color="#ff2d55" toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </Billboard>
  )
}
