import { Float, Grid, MeshReflectorMaterial, Sparkles } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Bloom, ChromaticAberration, EffectComposer, Glitch, Noise, Vignette } from '@react-three/postprocessing'
import { GlitchMode } from 'postprocessing'
import { useMemo, useRef } from 'react'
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

interface Theme { accent: string; accent2: string; wall: string; trim: string; light: number }
const THEME: Record<Interior, Theme> = {
  high: { accent: '#ffcf70', accent2: '#c4b5fd', wall: '#120d2c', trim: '#ffcf70', light: 1.15 },
  mid: { accent: '#8b7bff', accent2: '#38bdf8', wall: '#0e0b26', trim: '#8b7bff', light: 1 },
  low: { accent: '#ff4d8d', accent2: '#6b5f9a', wall: '#0a0818', trim: '#4a3f73', light: 0.55 },
}

/** 정면 대형 전광판: 은행 이름 + 자산 그래프 */
function MainScreen({ name, tier, th }: { name: string; tier: Interior; th: Theme }) {
  const tex = useMemo(() => canvasTex(2048, 460, (g) => {
    const bg = g.createLinearGradient(0, 0, 2048, 460)
    bg.addColorStop(0, '#0b0726')
    bg.addColorStop(1, '#170d3d')
    g.fillStyle = bg
    g.fillRect(0, 0, 2048, 460)
    g.strokeStyle = 'rgba(255,255,255,0.05)'
    g.lineWidth = 2
    for (let x = 0; x < 2048; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 460); g.stroke() }
    for (let y = 0; y < 460; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(2048, y); g.stroke() }
    g.fillStyle = th.accent
    g.font = `700 40px ${FONT}`
    g.fillText(tier === 'low' ? 'POWER SAVING MODE' : 'DIGITAL ASSET BANK', 90, 130)
    g.fillStyle = '#ffffff'
    g.font = `800 150px ${FONT}`
    g.fillText(`${name || '나의'} 은행`, 84, 300)
    g.fillStyle = 'rgba(255,255,255,0.55)'
    g.font = `500 38px ${FONT}`
    g.fillText('쓰고 싶다면, 직접 털어야 합니다.', 92, 380)
    const x0 = 1180, y0 = 90, w = 780, h = 290
    g.strokeStyle = 'rgba(255,255,255,0.1)'
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(x0, y0 + (h / 4) * i); g.lineTo(x0 + w, y0 + (h / 4) * i); g.stroke() }
    const pts: [number, number][] = []
    let v = tier === 'low' ? 0.7 : 0.25
    for (let i = 0; i <= 36; i++) {
      v += Math.sin(i * 1.7) * 0.06 + Math.cos(i * 0.6) * 0.04 + (tier === 'low' ? -0.014 : 0.014)
      pts.push([x0 + (w / 36) * i, y0 + h * (1 - Math.min(0.95, Math.max(0.05, v)))])
    }
    const fill = g.createLinearGradient(0, y0, 0, y0 + h)
    fill.addColorStop(0, th.accent + '66')
    fill.addColorStop(1, th.accent + '00')
    g.beginPath(); g.moveTo(pts[0][0], y0 + h)
    for (const p of pts) g.lineTo(p[0], p[1])
    g.lineTo(pts[pts.length - 1][0], y0 + h); g.closePath(); g.fillStyle = fill; g.fill()
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
    g.strokeStyle = th.accent; g.lineWidth = 6; g.stroke()
  }), [name, tier, th])
  const ref = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    if (ref.current && tier === 'low') ref.current.opacity = Math.random() > 0.97 ? 0.4 : 0.9
  })
  return (
    <group position={[0, 5.05, -6.05]}>
      <mesh position-z={-0.05}>
        <boxGeometry args={[11.4, 2.75, 0.1]} />
        <meshStandardMaterial color="#1c1640" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh>
        <planeGeometry args={[11, 2.47]} />
        <meshBasicMaterial ref={ref} map={tex} toneMapped={false} transparent opacity={0.92} color="#d8d4ff" />
      </mesh>
    </group>
  )
}

/** 흘러가는 시세 띠 */
function Ticker({ th }: { th: Theme }) {
  const tex = useMemo(() => {
    const t = canvasTex(2048, 64, (g) => {
      g.fillStyle = '#07051a'
      g.fillRect(0, 0, 2048, 64)
      g.font = `600 30px ${FONT}`
      const items = ['KOSPI', '₩ 입금', '투자 창구', '저축 창구', '적금 금고', 'SECURE VAULT', '경찰봇 대기 중', 'DATA BANK']
      let x = 20
      for (const it of [...items, ...items]) {
        g.fillStyle = th.accent2
        g.fillText('◆', x, 43)
        g.fillStyle = 'rgba(255,255,255,0.75)'
        g.fillText(it, x + 40, 43)
        x += g.measureText(it).width + 110
      }
    })
    t.wrapS = THREE.RepeatWrapping
    return t
  }, [th])
  useFrame((_, dt) => { tex.offset.x = (tex.offset.x + dt * 0.03) % 1 })
  return (
    <mesh position={[0, 3.45, -6.08]}>
      <planeGeometry args={[22, 0.36]} />
      <meshBasicMaterial map={tex} toneMapped={false} color="#bdb6ea" />
    </mesh>
  )
}

/** 빛 줄이 들어간 기둥 */
function Pillar({ x, z, th }: { x: number; z: number; th: Theme }) {
  return (
    <group position={[x, 4, z]}>
      <mesh castShadow>
        <boxGeometry args={[1, 8, 1]} />
        <meshStandardMaterial color="#17123a" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position-z={0.505}>
        <planeGeometry args={[0.08, 7.4]} />
        <meshBasicMaterial color={th.trim} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 천장 조명 바 (절전 모드면 깜빡) */
function CeilingLights({ th, low }: { th: Theme; low: boolean }) {
  const mats = useRef<THREE.MeshBasicMaterial[]>([])
  useFrame(() => {
    if (!low) return
    mats.current.forEach((m, i) => { if (m && i % 2 && Math.random() > 0.985) m.opacity = m.opacity > 0.5 ? 0.15 : 1 })
  })
  const xs = [-9, -5.4, -1.8, 1.8, 5.4, 9]
  return (
    <group>
      <mesh position={[0, 8.2, 0]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color="#0a0820" side={THREE.DoubleSide} />
      </mesh>
      {xs.map((x, i) => (
        <mesh key={x} position={[x, 8.1, 1]}>
          <boxGeometry args={[0.16, 0.05, 16]} />
          <meshBasicMaterial ref={(m) => { if (m) mats.current[i] = m }} color={i % 2 ? th.accent2 : '#e9e6ff'} toneMapped={false} transparent opacity={1} />
        </mesh>
      ))}
    </group>
  )
}

/** 옆벽 홀로그램 패널 */
function SidePanel({ x, th, flip }: { x: number; th: Theme; flip?: boolean }) {
  const tex = useMemo(() => canvasTex(512, 640, (g) => {
    g.fillStyle = '#0b0828'
    g.fillRect(0, 0, 512, 640)
    g.strokeStyle = th.accent2
    g.lineWidth = 3
    g.strokeRect(14, 14, 484, 612)
    g.fillStyle = 'rgba(255,255,255,0.8)'
    g.font = `700 34px ${FONT}`
    g.fillText(flip ? 'VAULT STATUS' : 'ASSET FLOW', 44, 80)
    for (let i = 0; i < 9; i++) {
      const w = 80 + ((i * 97) % 300)
      g.fillStyle = i % 3 === 0 ? th.accent : 'rgba(255,255,255,0.18)'
      g.fillRect(44, 130 + i * 52, w, 22)
    }
  }), [th, flip])
  return (
    <mesh position={[x, 3.2, -1]} rotation-y={flip ? -Math.PI / 2 + 0.25 : Math.PI / 2 - 0.25}>
      <planeGeometry args={[2.6, 3.25]} />
      <meshBasicMaterial map={tex} toneMapped={false} color="#9c95cc" />
    </mesh>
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

/** 잔고 등급에 따라 화려함이 바뀌는 디지털 은행 홀 */
export function World3D({ tier, name = '' }: { tier: Interior; name?: string }) {
  const th = THEME[tier]
  const low = tier === 'low'
  const high = tier === 'high'
  return (
    <>
      <color attach="background" args={['#05031a']} />
      <fog attach="fog" args={['#07051c', 14, 34]} />
      <ambientLight intensity={0.35 * th.light} color="#a99cff" />
      <hemisphereLight args={['#bfb4ff', '#0b0620', 0.55 * th.light]} />
      <directionalLight position={[4, 9, 8]} intensity={1.3 * th.light} color="#f1eeff" castShadow shadow-mapSize={[1024, 1024]} />
      {low && <pointLight position={[0, 6, 0]} color="#ff2d55" intensity={6} distance={14} />}

      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <MeshReflectorMaterial
          blur={[300, 80]} resolution={512} mixBlur={1} mixStrength={low ? 6 : 18} roughness={0.9} depthScale={1}
          minDepthThreshold={0.4} maxDepthThreshold={1.4} color="#0c0922" metalness={0.5} mirror={0.5}
        />
      </mesh>
      <Grid position={[0, 0.01, 0]} args={[40, 40]} cellSize={1.5} cellThickness={0.4} cellColor="#1c1645" sectionSize={6} sectionThickness={0.8}
        sectionColor={low ? '#2a2150' : high ? '#5c4a2a' : '#352a75'} fadeDistance={30} fadeStrength={2} infiniteGrid />

      <mesh position={[0, 4, -6.2]} receiveShadow>
        <planeGeometry args={[30, 8.4]} />
        <meshStandardMaterial color={th.wall} metalness={0.4} roughness={0.6} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 12.5, 4, 2]} rotation-y={(-s * Math.PI) / 2}>
          <planeGeometry args={[20, 8.4]} />
          <meshStandardMaterial color={th.wall} metalness={0.4} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 0.06, -6.15]}><boxGeometry args={[30, 0.05, 0.05]} /><meshBasicMaterial color={th.trim} toneMapped={false} /></mesh>
      <mesh position={[0, 7.7, -6.15]}><boxGeometry args={[30, 0.05, 0.05]} /><meshBasicMaterial color={th.trim} toneMapped={false} /></mesh>

      <MainScreen name={name} tier={tier} th={th} />
      <Ticker th={th} />
      <CeilingLights th={th} low={low} />
      <Pillar x={-7.4} z={-5.4} th={th} />
      <Pillar x={7.4} z={-5.4} th={th} />
      <Pillar x={-11} z={1} th={th} />
      <Pillar x={11} z={1} th={th} />
      <SidePanel x={-12.3} th={th} />
      <SidePanel x={12.3} th={th} flip />
      {!low && <WonHolo position={[-8.6, 2.6, -3]} color={th.accent} />}
      {!low && <WonHolo position={[8.8, 3.1, -2.6]} color={th.accent2} />}
      {high && <WonHolo position={[-5.8, 6.4, -5]} color={th.accent} />}
      {high && <WonHolo position={[6.2, 6.6, -5]} color={th.accent} />}
      <Sparkles count={low ? 20 : 60} scale={[22, 7, 12]} position={[0, 3.5, -1]} size={2.2} speed={0.25} color={high ? '#ffe7a8' : '#c4b5fd'} opacity={0.6} />
    </>
  )
}

/** 후처리: 빛 번짐(블룸), 비네트. 절전 모드는 노이즈·글리치, 강도 작전 중엔 색수차. */
export function Effects({ tier, alarm }: { tier: Interior; alarm?: boolean }) {
  const offset = useMemo(() => new THREE.Vector2(0.0011, 0.0007), [])
  const fx = [
    <Bloom key="b" mipmapBlur intensity={tier === 'high' ? 0.85 : 0.7} luminanceThreshold={0.72} luminanceSmoothing={0.25} />,
    <Vignette key="v" darkness={0.6} offset={0.28} />,
  ]
  if (tier === 'low') {
    fx.push(<Noise key="n" opacity={0.06} />)
    fx.push(<Glitch key="g" delay={new THREE.Vector2(5, 10)} duration={new THREE.Vector2(0.1, 0.25)} strength={new THREE.Vector2(0.04, 0.1)} mode={GlitchMode.SPORADIC} />)
  }
  if (alarm) fx.push(<ChromaticAberration key="c" offset={offset} radialModulation={false} modulationOffset={0} />)
  return <EffectComposer multisampling={0}>{fx}</EffectComposer>
}
