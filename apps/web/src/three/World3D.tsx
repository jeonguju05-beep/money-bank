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

interface Theme { accent: string; accent2: string; wall: string; trim: string; light: number; led: number }
const THEME: Record<Interior, Theme> = {
  high: { accent: '#ffcf70', accent2: '#5eead4', wall: '#04121a', trim: '#67e8f9', light: 1.15, led: 1 },
  mid: { accent: '#22d3ee', accent2: '#67e8f9', wall: '#04121a', trim: '#22d3ee', light: 1, led: 0.85 },
  low: { accent: '#ff4d8d', accent2: '#1f7e8c', wall: '#030c12', trim: '#16606c', light: 0.6, led: 0.4 },
}

/** 서버 랙 앞면: 촘촘한 LED 점과 막대 (발광 맵) */
function ledTexture(seed: number, density: number) {
  let x = seed
  const r = () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646
  const t = canvasTex(128, 512, (g) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, 128, 512)
    for (let y = 4; y < 512; y += 12) {
      // 랙 유닛 테두리
      g.fillStyle = 'rgba(80,200,230,0.10)'
      g.fillRect(6, y + 10, 116, 1)
      if (r() > density) continue
      const kind = r()
      if (kind < 0.45) {
        for (let i = 0; i < 6; i++) if (r() > 0.35) { g.fillStyle = r() > 0.3 ? '#bff8ff' : '#2fd9f2'; g.fillRect(10 + i * 7, y + 3, 3, 3) }
      } else if (kind < 0.8) {
        g.fillStyle = r() > 0.5 ? '#e9fdff' : '#38e1f7'
        g.fillRect(12 + r() * 40, y + 4, 14 + r() * 50, 2)
      } else {
        for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) if (r() > 0.5) { g.fillStyle = '#9af3ff'; g.fillRect(60 + i * 4, y + 2 + j * 4, 2, 2) }
      }
    }
  })
  t.wrapT = THREE.RepeatWrapping
  return t
}

/** 복도 양옆의 서버 랙 줄. LED는 무늬를 계단식으로 옮겨 깜빡이는 것처럼 보이게. */
function RackRows({ th, x = 6.9 }: { th: Theme; x?: number }) {
  const Z0 = 10, Z1 = -66, STEP = 1.32
  const variants = useMemo(() => [ledTexture(7, 0.85), ledTexture(19, 0.65), ledTexture(41, 0.75)], [])
  const slots = useMemo(() => {
    const out: [number, number, number][][] = [[], [], []]
    let i = 0
    for (const side of [-1, 1]) for (let z = Z0; z > Z1; z -= STEP) { out[i % 3].push([side * x, 3.2, z]); i++ }
    return out
  }, [x])
  const refs = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)]
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    refs.forEach((ref, v) => {
      slots[v].forEach((p, i) => ref.current?.setMatrixAt(i, m.makeTranslation(...p)))
      if (ref.current) ref.current.instanceMatrix.needsUpdate = true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots])
  const tick = useRef(0)
  useFrame((_, dt) => {
    tick.current += dt
    if (tick.current < 0.22) return
    tick.current = 0
    const v = variants[Math.floor(Math.random() * 3)]
    v.offset.y = Math.floor(Math.random() * 40) / 42.67
  })
  return (
    <group>
      {refs.map((ref, v) => (
        <instancedMesh key={v} ref={ref} args={[undefined, undefined, slots[v].length]} castShadow receiveShadow>
          <boxGeometry args={[1.25, 6.4, 1.26]} />
          <meshStandardMaterial color="#071820" metalness={0.85} roughness={0.35} emissive="#ffffff" emissiveMap={variants[v]} emissiveIntensity={1.1 * th.led} />
        </instancedMesh>
      ))}
    </group>
  )
}

/** 천장 빛줄기 + 복도를 따라 늘어선 게이트 프레임 */
function Ceiling({ th, low, x = 6.9 }: { th: Theme; low: boolean; x?: number }) {
  const strips = [-4.4, -1.5, 1.5, 4.4]
  const gates = useMemo(() => { const g: number[] = []; for (let z = 8; z > -66; z -= 5.28) g.push(z); return g }, [])
  const inner = x - 0.7
  return (
    <group>
      <mesh position={[0, 7.05, -28]} rotation-x={Math.PI / 2}><planeGeometry args={[2 * x + 2, 82]} /><meshStandardMaterial color="#030d13" side={THREE.DoubleSide} /></mesh>
      {strips.map((sx, i) => (
        <mesh key={sx} position={[sx, 6.98, -28]}>
          <boxGeometry args={[0.2, 0.05, 80]} />
          <meshBasicMaterial color={i % 3 === 0 ? th.accent2 : '#c9fbff'} toneMapped={false} transparent opacity={low && i % 2 ? 0.12 : 1} />
        </mesh>
      ))}
      {gates.map((z) => (
        <group key={z} position-z={z}>
          <mesh position={[0, 6.7, 0]}><boxGeometry args={[2 * inner, 0.07, 0.07]} /><meshBasicMaterial color={th.trim} toneMapped={false} /></mesh>
          {[-1, 1].map((sd) => (
            <mesh key={sd} position={[sd * inner, 3.35, 0]}><boxGeometry args={[0.07, 6.7, 0.07]} /><meshBasicMaterial color={th.trim} toneMapped={false} /></mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

/** 복도 끝의 빛 */
function EndGlow({ th }: { th: Theme }) {
  const tex = useMemo(() => canvasTex(256, 256, (g) => {
    const gr = g.createRadialGradient(128, 128, 4, 128, 128, 128)
    gr.addColorStop(0, 'rgba(235,255,255,1)')
    gr.addColorStop(0.25, 'rgba(120,240,255,0.65)')
    gr.addColorStop(1, 'rgba(0,120,160,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 256, 256)
  }), [])
  return (
    <mesh position={[0, 3.2, -64]}>
      <planeGeometry args={[22, 14]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} fog={false} depthWrite={false} color={th.accent2} opacity={0.9} />
    </mesh>
  )
}

/** 떠 있는 홀로그램 은행 이름 (복도를 가리지 않게 투명) */
function HoloTitle({ name, tier, th }: { name: string; tier: Interior; th: Theme }) {
  const tex = useMemo(() => canvasTex(1024, 200, (g) => {
    g.textAlign = 'center'
    g.fillStyle = th.accent2
    g.font = `700 30px ${FONT}`
    g.fillText(tier === 'low' ? 'POWER SAVING MODE' : 'DIGITAL ASSET BANK', 512, 44)
    g.fillStyle = '#f2feff'
    g.font = `800 110px ${FONT}`
    g.fillText(`${name || '나의'} 은행`, 512, 162)
  }), [name, tier, th])
  return (
    <mesh position={[0, 5.55, -7]}>
      <planeGeometry args={[6.4, 1.25]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} opacity={0.85} />
    </mesh>
  )
}

/** 바닥 빛줄 */
function FloorLines({ th }: { th: Theme }) {
  return (
    <group>
      {[-5.9, -3.6, -1.2, 1.2, 3.6, 5.9].map((x, i) => (
        <mesh key={x} position={[x, 0.012, -28]}>
          <boxGeometry args={[i === 0 || i === 5 ? 0.08 : 0.035, 0.01, 80]} />
          <meshBasicMaterial color={i === 0 || i === 5 ? th.trim : '#0f5a68'} toneMapped={false} />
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

/** 잔고 등급에 따라 밝기가 바뀌는 데이터센터형 디지털 은행: 서버 랙 복도 */
export function World3D({ tier, name = '', exitOpen = false }: { tier: Interior; name?: string; exitOpen?: boolean }) {
  const th = THEME[tier]
  const low = tier === 'low'
  const high = tier === 'high'
  return (
    <>
      <color attach="background" args={['#020a10']} />
      <fog attach="fog" args={['#03161e', 12, 66]} />
      <ambientLight intensity={0.3 * th.light} color="#8fe9ff" />
      <hemisphereLight args={['#a5f3fc', '#020a10', 0.5 * th.light]} />
      <directionalLight position={[3, 9, 9]} intensity={1.2 * th.light} color="#eafcff" castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[0, 5, -20]} color="#22d3ee" intensity={30 * th.light} distance={40} />
      {low && <pointLight position={[0, 6, 0]} color="#ff2d55" intensity={5} distance={14} />}

      <mesh rotation-x={-Math.PI / 2} position-z={-26} receiveShadow>
        <planeGeometry args={[16, 84]} />
        <MeshReflectorMaterial
          blur={[200, 60]} resolution={512} mixBlur={0.8} mixStrength={low ? 8 : 26} roughness={0.75} depthScale={1}
          minDepthThreshold={0.4} maxDepthThreshold={1.4} color="#04141b" metalness={0.6} mirror={0.6}
        />
      </mesh>
      <Grid position={[0, 0.01, 0]} args={[16, 84]} cellSize={0.66} cellThickness={0.35} cellColor="#0a2a33" sectionSize={5.28} sectionThickness={0.8}
        sectionColor={low ? '#0c3038' : '#12606e'} fadeDistance={60} fadeStrength={1.5} infiniteGrid />
      <FloorLines th={th} />

      <RackRows th={th} />
      <Ceiling th={th} low={low} />
      <EndGlow th={th} />
      <HoloTitle name={name} tier={tier} th={th} />
      <ExitDoors open={exitOpen} th={th} />
      {!low && <WonHolo position={[-5, 4.6, -5]} color={th.accent2} />}
      {high && <WonHolo position={[5.2, 4.9, -6]} color={th.accent} />}
      <Sparkles count={low ? 30 : 110} scale={[11, 6, 50]} position={[0, 3.2, -18]} size={2} speed={0.3} color="#a5f3fc" opacity={0.7} />
    </>
  )
}

/** 후처리: 빛 번짐(블룸), 비네트. 절전 모드는 옅은 노이즈, 강도 작전 중엔 약한 색수차. */
export function Effects({ tier, alarm }: { tier: Interior; alarm?: boolean }) {
  const offset = useMemo(() => new THREE.Vector2(0.0011, 0.0007), [])
  const fx = [
    <Bloom key="b" mipmapBlur intensity={tier === 'high' ? 0.85 : 0.7} luminanceThreshold={0.72} luminanceSmoothing={0.25} />,
    <Vignette key="v" darkness={0.6} offset={0.28} />,
  ]
  if (tier === 'low') {
    // 절전 모드는 화면을 흔들지 않고 살짝 거친 질감만
    fx.push(<Noise key="n" opacity={0.035} />)
  }
  if (alarm) fx.push(<ChromaticAberration key="c" offset={offset} radialModulation={false} modulationOffset={0} />)
  return <EffectComposer multisampling={0}>{fx}</EffectComposer>
}
