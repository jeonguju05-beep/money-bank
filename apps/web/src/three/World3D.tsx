import { Float, Grid, MeshReflectorMaterial, Sparkles } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Bloom, ChromaticAberration, EffectComposer, Noise, Vignette } from '@react-three/postprocessing'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Interior } from '../lib/api'

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export const FONT = '"Pretendard Variable", Pretendard, "Malgun Gothic", system-ui, sans-serif'

export interface Theme {
  /** 하늘 위 → 지평선 */ skyTop: string; skyMid: string; horizon: string
  fog: string; accent: string; accent2: string; wall: string; trim: string; floor: string
  light: number; glow: number
}
export const THEME: Record<Interior, Theme> = {
  // 맑은 낮의 미래 도시 (레퍼런스: 밝은 페리윙클 하늘, 유리 고리, 흰 바닥)
  high: { skyTop: '#5b6fe0', skyMid: '#97a8f5', horizon: '#eef1ff', fog: '#c9d2ff', accent: '#ffd98a', accent2: '#7fb2ff', wall: '#dfe5ff', trim: '#8fc0ff', floor: '#aab6ec', light: 1.15, glow: 1 },
  mid: { skyTop: '#4a5bc8', skyMid: '#8494e6', horizon: '#dde3ff', fog: '#b8c2f5', accent: '#9fd0ff', accent2: '#7aa8ff', wall: '#d3dafa', trim: '#86b4ff', floor: '#a2aee6', light: 1, glow: 0.85 },
  // 절전 모드: 해 진 뒤 어두운 보랏빛, 경고등
  low: { skyTop: '#141838', skyMid: '#2a2f66', horizon: '#5a5f9e', fog: '#3a3f7a', accent: '#ff5c8a', accent2: '#6f7fd6', wall: '#3b4074', trim: '#6c78c8', floor: '#3a3f72', light: 0.55, glow: 0.45 },
}

const rng = (seed: number) => { let x = seed; return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646 }

/** 하늘: 위는 짙은 페리윙클, 지평선은 하얗게. 옅은 구름 띠. */
export function Sky({ th }: { th: Theme }) {
  const tex = useMemo(() => canvasTex(16, 512, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 512)
    gr.addColorStop(0, th.skyTop)
    gr.addColorStop(0.32, th.skyMid)
    gr.addColorStop(0.5, th.horizon)
    gr.addColorStop(0.56, th.horizon)
    gr.addColorStop(1, th.skyMid)
    g.fillStyle = gr
    g.fillRect(0, 0, 16, 512)
  }), [th])
  const cloud = useMemo(() => canvasTex(512, 256, (g) => {
    const r = rng(5)
    for (let i = 0; i < 26; i++) {
      const x = r() * 512, y = 120 + (r() - 0.5) * 90, rad = 30 + r() * 70
      const gr = g.createRadialGradient(x, y, 0, x, y, rad)
      gr.addColorStop(0, 'rgba(255,255,255,0.55)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = gr
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
    }
  }), [])
  return (
    <group>
      <mesh>
        <sphereGeometry args={[150, 32, 24]} />
        <meshBasicMaterial map={tex} side={THREE.BackSide} fog={false} depthWrite={false} />
      </mesh>
      {[[-60, 26, -120, 120], [55, 34, -125, 140], [0, 44, -135, 110]].map(([x, y, z, w], i) => (
        <mesh key={i} position={[x, y, z]}>
          <planeGeometry args={[w, w * 0.32]} />
          <meshBasicMaterial map={cloud} transparent fog={false} depthWrite={false} opacity={th.glow * 0.8} />
        </mesh>
      ))}
    </group>
  )
}

/** 창문 불빛 무늬 (유리 빌딩 표면) */
function windowTexture(seed: number) {
  const r = rng(seed)
  const t = canvasTex(64, 256, (g) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, 64, 256)
    for (let y = 2; y < 256; y += 6) for (let x = 2; x < 64; x += 5) {
      if (r() < 0.45) continue
      g.fillStyle = r() > 0.8 ? '#ffffff' : '#9cc0ff'
      g.globalAlpha = 0.25 + r() * 0.5
      g.fillRect(x, y, 3, 3)
    }
    g.globalAlpha = 1
    // 세로 유리 띠
    g.fillStyle = 'rgba(255,255,255,0.35)'
    g.fillRect(30, 0, 2, 256)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** 홀 밖으로 보이는 미래 도시: 유리 타워 숲 + 원반 전망대 */
export function City({ th }: { th: Theme }) {
  const win = useMemo(() => windowTexture(11), [])
  const towers = useMemo(() => {
    const r = rng(23)
    const out: { p: THREE.Vector3; s: THREE.Vector3; round: boolean }[] = []
    for (let i = 0; i < 90; i++) {
      const side = r() < 0.5 ? -1 : 1
      // 홀 양옆 뒤쪽 + 정면 먼 곳
      const far = r() < 0.4
      const x = far ? (r() - 0.5) * 120 : side * (16 + r() * 50)
      const z = far ? -80 - r() * 40 : -10 - r() * 90
      const h = 10 + Math.pow(r(), 1.6) * 55
      const w = 3 + r() * 6
      out.push({ p: new THREE.Vector3(x, h / 2 - 2, z), s: new THREE.Vector3(w, h, w * (0.7 + r() * 0.6)), round: r() < 0.35 })
    }
    return out
  }, [])
  const boxRef = useRef<THREE.InstancedMesh>(null)
  const cylRef = useRef<THREE.InstancedMesh>(null)
  const boxes = towers.filter((t) => !t.round)
  const cyls = towers.filter((t) => t.round)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion()
    boxes.forEach((t, i) => boxRef.current?.setMatrixAt(i, m.compose(t.p, q, t.s)))
    cyls.forEach((t, i) => cylRef.current?.setMatrixAt(i, m.compose(t.p, q, t.s)))
    if (boxRef.current) boxRef.current.instanceMatrix.needsUpdate = true
    if (cylRef.current) cylRef.current.instanceMatrix.needsUpdate = true
  }, [boxes, cyls])
  const mat = <meshStandardMaterial color={th.wall} metalness={0.55} roughness={0.25} emissive="#ffffff" emissiveMap={win} emissiveIntensity={0.35 * th.glow + (th.glow < 0.5 ? 0.5 : 0)} />
  // 원반 전망대 (레퍼런스의 떠 있는 원형 데크)
  const decks = useMemo(() => {
    const r = rng(77)
    return Array.from({ length: 7 }, () => ({ x: (r() < 0.5 ? -1 : 1) * (18 + r() * 30), y: 8 + r() * 22, z: -30 - r() * 60, rad: 3 + r() * 4 }))
  }, [])
  return (
    <group>
      <instancedMesh ref={boxRef} args={[undefined, undefined, boxes.length]}><boxGeometry />{mat}</instancedMesh>
      <instancedMesh ref={cylRef} args={[undefined, undefined, cyls.length]}><cylinderGeometry args={[0.5, 0.5, 1, 20]} />{mat}</instancedMesh>
      {decks.map((d, i) => (
        <group key={i} position={[d.x, d.y, d.z]}>
          <mesh><cylinderGeometry args={[d.rad, d.rad * 0.7, 0.6, 32]} /><meshStandardMaterial color="#f4f6ff" metalness={0.4} roughness={0.2} /></mesh>
          <mesh position-y={-0.32} rotation-x={Math.PI / 2}><torusGeometry args={[d.rad * 0.85, 0.08, 8, 48]} /><meshBasicMaterial color={th.accent2} toneMapped={false} /></mesh>
          <mesh position-y={-d.y / 2}><cylinderGeometry args={[0.35, 0.5, d.y, 12]} /><meshStandardMaterial color={th.wall} metalness={0.5} roughness={0.3} /></mesh>
        </group>
      ))}
    </group>
  )
}

/** 홀 양옆: 흰 기둥 + 큰 유리창 (밖의 도시가 비친다) */
function GlassHall({ th, x = 7.4 }: { th: Theme; x?: number }) {
  const cols = useMemo(() => { const c: number[] = []; for (let z = 8; z > -60; z -= 6) c.push(z); return c }, [])
  return (
    <group>
      {[-1, 1].map((sd) => (
        <group key={sd}>
          {/* 유리창 */}
          <mesh position={[sd * x, 4, -26]} rotation-y={-sd * Math.PI / 2}>
            <planeGeometry args={[72, 8]} />
            <meshPhysicalMaterial color="#cfe0ff" transparent opacity={0.12} metalness={0.2} roughness={0.05} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          {/* 아래 흰 턱 + 빛줄 */}
          <mesh position={[sd * x, 0.25, -26]}><boxGeometry args={[0.6, 0.5, 72]} /><meshStandardMaterial color="#f2f4ff" metalness={0.3} roughness={0.25} /></mesh>
          <mesh position={[sd * (x - 0.31), 0.5, -26]}><boxGeometry args={[0.02, 0.03, 72]} /><meshBasicMaterial color={th.trim} toneMapped={false} /></mesh>
          {cols.map((z) => (
            <group key={z} position={[sd * x, 0, z]}>
              <mesh position-y={4} castShadow><boxGeometry args={[0.45, 8, 0.45]} /><meshStandardMaterial color="#eef1ff" metalness={0.35} roughness={0.2} /></mesh>
              <mesh position={[-sd * 0.235, 4, 0]}><boxGeometry args={[0.02, 7.4, 0.06]} /><meshBasicMaterial color={th.trim} toneMapped={false} transparent opacity={0.9} /></mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  )
}

/** 머리 위 유리 고리 아치 (레퍼런스의 둥근 홀로 프레임) */
export function HaloArches({ th }: { th: Theme }) {
  const ring = useRef<THREE.Group>(null)
  useFrame((_, dt) => { if (ring.current) ring.current.rotation.z += dt * 0.03 })
  const arches = [-6, -18, -32]
  return (
    <group>
      {arches.map((z, i) => (
        <group key={z} position={[0, 2.5, z]}>
          <mesh><torusGeometry args={[8.6 + i * 0.6, 0.32, 16, 96, Math.PI]} /><meshPhysicalMaterial color="#f5f7ff" metalness={0.3} roughness={0.12} clearcoat={1} transparent opacity={0.92} /></mesh>
          <mesh position-z={0.33}><torusGeometry args={[8.6 + i * 0.6, 0.05, 8, 128, Math.PI]} /><meshBasicMaterial color={th.accent2} toneMapped={false} transparent opacity={0.95 * th.glow} /></mesh>
          <mesh position-z={-0.33}><torusGeometry args={[8.6 + i * 0.6, 0.03, 8, 128, Math.PI]} /><meshBasicMaterial color="#ffffff" toneMapped={false} transparent opacity={0.7 * th.glow} /></mesh>
        </group>
      ))}
      {/* 천장 위 커다란 빛 고리 */}
      <group ref={ring} position={[0, 13, -12]} rotation-x={Math.PI / 2}>
        <mesh><torusGeometry args={[11, 0.12, 8, 160]} /><meshBasicMaterial color="#ffffff" toneMapped={false} transparent opacity={0.65 * th.glow} /></mesh>
        <mesh><torusGeometry args={[13.5, 0.06, 8, 160]} /><meshBasicMaterial color={th.accent2} toneMapped={false} transparent opacity={0.6 * th.glow} /></mesh>
      </group>
    </group>
  )
}

/** 창구 뒤쪽 바닥의 원형 홀로 플랫폼 */
export function HoloPlatform({ th, position = [0, 0.02, -14] }: { th: Theme; position?: [number, number, number] }) {
  const disc = useRef<THREE.Group>(null)
  useFrame(({ clock }) => { if (disc.current) disc.current.rotation.y = clock.elapsedTime * 0.15 })
  const tex = useMemo(() => canvasTex(512, 512, (g) => {
    const gr = g.createRadialGradient(256, 256, 0, 256, 256, 256)
    gr.addColorStop(0, 'rgba(255,255,255,0.95)')
    gr.addColorStop(0.35, 'rgba(170,200,255,0.55)')
    gr.addColorStop(1, 'rgba(120,150,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 512, 512)
    g.strokeStyle = 'rgba(255,255,255,0.8)'
    for (const [rad, w] of [[120, 3], [170, 2], [220, 4]]) { g.lineWidth = w; g.beginPath(); g.arc(256, 256, rad, 0, Math.PI * 2); g.stroke() }
  }), [])
  return (
    <group position={position}>
      <mesh rotation-x={-Math.PI / 2}><circleGeometry args={[5, 64]} /><meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} opacity={th.glow} /></mesh>
      <group ref={disc}>
        {[3.2, 4.2].map((r, i) => (
          <mesh key={r} position-y={0.12 + i * 0.1} rotation-x={Math.PI / 2}><torusGeometry args={[r, 0.04, 8, 96]} /><meshBasicMaterial color={i ? th.accent2 : '#ffffff'} toneMapped={false} /></mesh>
        ))}
      </group>
      {/* 빛 기둥 */}
      <mesh position-y={3}><cylinderGeometry args={[2.6, 3.2, 6, 48, 1, true]} /><meshBasicMaterial color="#cfe0ff" transparent opacity={0.12 * th.glow} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} /></mesh>
    </group>
  )
}

/** 떠 있는 홀로그램 은행 이름 */
function HoloTitle({ name, tier, th }: { name: string; tier: Interior; th: Theme }) {
  const tex = useMemo(() => canvasTex(1024, 220, (g) => {
    g.textAlign = 'center'
    g.fillStyle = tier === 'low' ? th.accent : '#e8efff'
    g.font = `600 30px ${FONT}`
    g.fillText(tier === 'low' ? 'POWER SAVING MODE' : 'DIGITAL ASSET BANK', 512, 46)
    g.shadowColor = '#7fa8ff'
    g.shadowBlur = 24
    g.fillStyle = '#ffffff'
    g.font = `800 112px ${FONT}`
    g.fillText(`${name || '나의'} 은행`, 512, 168)
  }), [name, tier, th])
  return (
    <mesh position={[0, 6.1, -12]}>
      <planeGeometry args={[7.6, 1.63]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} opacity={0.95} />
    </mesh>
  )
}

/** 바닥 빛길 */
function FloorLines({ th }: { th: Theme }) {
  return (
    <group>
      {[-5.6, -2.2, 2.2, 5.6].map((x, i) => (
        <mesh key={x} position={[x, 0.012, -26]}>
          <boxGeometry args={[i === 0 || i === 3 ? 0.07 : 0.04, 0.01, 72]} />
          <meshBasicMaterial color={i === 0 || i === 3 ? th.trim : '#ffffff'} toneMapped={false} transparent opacity={0.85} />
        </mesh>
      ))}
    </group>
  )
}

/** 떠다니는 ₩ 홀로그램 */
function WonHolo({ position, color }: { position: [number, number, number]; color: string }) {
  const tex = useMemo(() => canvasTex(256, 256, (g) => {
    g.strokeStyle = color
    g.lineWidth = 10
    g.beginPath(); g.arc(128, 128, 110, 0, Math.PI * 2); g.stroke()
    g.fillStyle = color
    g.font = `800 140px ${FONT}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('₩', 128, 136)
  }), [color])
  return (
    <Float speed={1.4} rotationIntensity={0.6} floatIntensity={1.2} position={position}>
      <mesh>
        <planeGeometry args={[0.8, 0.8]} />
        <meshBasicMaterial map={tex} transparent opacity={0.5} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </Float>
  )
}

/** 로비 뒤쪽 출구: 유리 자동문. 털고 나면 열리고 그 너머로 빠져나간다. */
function ExitDoors({ open, th }: { open: boolean; th: Theme }) {
  const L = useRef<THREE.Group>(null)
  const Rr = useRef<THREE.Group>(null)
  const out = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((_, dt) => {
    const k = 1 - Math.exp(-5 * dt)
    if (L.current) L.current.position.x = THREE.MathUtils.lerp(L.current.position.x, open ? -2.6 : -0.85, k)
    if (Rr.current) Rr.current.position.x = THREE.MathUtils.lerp(Rr.current.position.x, open ? 2.6 : 0.85, k)
    if (out.current) out.current.opacity = THREE.MathUtils.lerp(out.current.opacity, open ? 1 : 0.35, k)
  })
  const sign = useMemo(() => canvasTex(512, 128, (g) => {
    g.fillStyle = '#04140c'
    g.fillRect(0, 0, 512, 128)
    g.fillStyle = '#3cff9a'
    g.font = `800 72px ${FONT}`
    g.textAlign = 'center'
    g.fillText('EXIT  →', 256, 92)
  }), [])
  const wall = <meshStandardMaterial color={th.wall} metalness={0.4} roughness={0.6} />
  const Z = 12.2
  return (
    <group position={[0, 0, Z]} rotation-y={Math.PI}>
      {/* 출구 벽 (가운데 3.4 × 3.8 문 구멍) */}
      <mesh position={[-8.35, 4, 0]}>{wall}<planeGeometry args={[13.3, 8.4]} /></mesh>
      <mesh position={[8.35, 4, 0]}>{wall}<planeGeometry args={[13.3, 8.4]} /></mesh>
      <mesh position={[0, 6.1, 0]}>{wall}<planeGeometry args={[3.4, 4.2]} /></mesh>
      {/* 문틀 빛 */}
      <mesh position={[0, 3.82, 0.02]}><boxGeometry args={[3.5, 0.06, 0.06]} /><meshBasicMaterial color={th.trim} toneMapped={false} /></mesh>
      {[-1.72, 1.72].map((x) => (
        <mesh key={x} position={[x, 1.9, 0.02]}><boxGeometry args={[0.06, 3.8, 0.06]} /><meshBasicMaterial color={th.trim} toneMapped={false} /></mesh>
      ))}
      <mesh position={[0, 4.35, 0.03]}><planeGeometry args={[1.4, 0.35]} /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
      {/* 바깥 빛 */}
      <mesh position={[0, 1.9, -1.2]}><planeGeometry args={[6, 5]} /><meshBasicMaterial ref={out} color="#e9e4ff" transparent opacity={0.35} toneMapped={false} /></mesh>
      {/* 유리문 두 짝 */}
      {[L, Rr].map((ref, i) => (
        <group key={i} ref={ref} position={[i ? 0.85 : -0.85, 1.9, -0.05]}>
          <mesh><boxGeometry args={[1.7, 3.76, 0.05]} /><meshStandardMaterial color="#9d94e0" transparent opacity={0.22} metalness={0.9} roughness={0.05} /></mesh>
          <mesh position={[i ? -0.82 : 0.82, 0, 0.03]}><boxGeometry args={[0.04, 3.7, 0.02]} /><meshBasicMaterial color={th.accent2} toneMapped={false} /></mesh>
        </group>
      ))}
    </group>
  )
}

/** 잔고 등급에 따라 밝기가 바뀌는 미래 도시 속 유리 은행 홀 */
export function World3D({ tier, name = '', exitOpen = false }: { tier: Interior; name?: string; exitOpen?: boolean }) {
  const th = THEME[tier]
  const low = tier === 'low'
  const high = tier === 'high'
  return (
    <>
      <color attach="background" args={[th.horizon]} />
      <fog attach="fog" args={[th.fog, 22, 140]} />
      <ambientLight intensity={0.55 * th.light} color="#e6ebff" />
      <hemisphereLight args={[th.skyMid, th.floor, 0.9 * th.light]} />
      <directionalLight position={[6, 14, 10]} intensity={1.6 * th.light} color="#fff8ee" castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[0, 5, -14]} color="#a9c4ff" intensity={22 * th.light} distance={30} />
      {low && <pointLight position={[0, 6, 0]} color="#ff2d55" intensity={6} distance={14} />}

      <Sky th={th} />
      <City th={th} />
      <mesh rotation-x={-Math.PI / 2} position-z={-26} receiveShadow>
        <planeGeometry args={[15, 76]} />
        <MeshReflectorMaterial
          blur={[300, 80]} resolution={512} mixBlur={0.9} mixStrength={low ? 5 : 4} roughness={0.7} depthScale={1}
          minDepthThreshold={0.4} maxDepthThreshold={1.4} color={th.floor} metalness={0.3} mirror={0.35}
        />
      </mesh>
      {/* 홀 밖 바닥 (도시 광장) */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, -40]}><planeGeometry args={[300, 300]} /><meshStandardMaterial color={th.wall} metalness={0.2} roughness={0.6} /></mesh>
      <Grid position={[0, 0.01, 0]} args={[15, 76]} cellSize={0.75} cellThickness={0.3} cellColor={low ? '#4a4f8a' : '#c3cdfa'} sectionSize={6} sectionThickness={0.7}
        sectionColor={low ? '#6c78c8' : '#ffffff'} fadeDistance={55} fadeStrength={1.5} infiniteGrid={false} />
      <FloorLines th={th} />
      <GlassHall th={th} />
      <HaloArches th={th} />
      <HoloPlatform th={th} />
      <HoloTitle name={name} tier={tier} th={th} />
      <ExitDoors open={exitOpen} th={th} />
      {!low && <WonHolo position={[-5, 4.6, -6]} color="#ffffff" />}
      {high && <WonHolo position={[5.2, 4.9, -7]} color={th.accent} />}
      <Sparkles count={low ? 30 : 90} scale={[12, 7, 40]} position={[0, 3.5, -16]} size={2.4} speed={0.3} color="#ffffff" opacity={0.8} />
    </>
  )
}

/** 후처리: 빛 번짐(블룸), 비네트. 절전 모드는 옅은 노이즈, 강도 작전 중엔 약한 색수차. */
export function Effects({ tier, alarm }: { tier: Interior; alarm?: boolean }) {
  const offset = useMemo(() => new THREE.Vector2(0.0011, 0.0007), [])
  const fx = [
    <Bloom key="b" mipmapBlur intensity={tier === 'low' ? 0.7 : 0.45} luminanceThreshold={tier === 'low' ? 0.72 : 0.92} luminanceSmoothing={0.2} />,
    <Vignette key="v" darkness={tier === 'low' ? 0.6 : 0.32} offset={0.3} />,
  ]
  if (tier === 'low') {
    // 절전 모드는 화면을 흔들지 않고 살짝 거친 질감만
    fx.push(<Noise key="n" opacity={0.035} />)
  }
  if (alarm) fx.push(<ChromaticAberration key="c" offset={offset} radialModulation={false} modulationOffset={0} />)
  return <EffectComposer multisampling={0}>{fx}</EffectComposer>
}
