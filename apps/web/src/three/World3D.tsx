import { Float, Grid, Line, MeshReflectorMaterial, Sparkles } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Bloom, ChromaticAberration, EffectComposer, Noise, Vignette } from '@react-three/postprocessing'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Interior } from '../lib/api'
import { VaultDoor } from './Props'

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

/** 디지털 공간 색: 평소엔 밝은 하늘색 하늘에 푸른 코드, 절전 모드는 어두운 붉은 경고빛 */
interface Digi { top: string; mid: string; horizon: string; fog: string; floor: string; line: string; code: string; head: string; bright: boolean }
const DIGI: Record<Interior, Digi> = {
  high: { top: '#5b6fe0', mid: '#97a8f5', horizon: '#eef1ff', fog: '#c9d2ff', floor: '#c4cefa', line: '#8aa6ff', code: '#3d5fe6', head: '#ffffff', bright: true },
  mid: { top: '#4a5bc8', mid: '#8494e6', horizon: '#dde3ff', fog: '#b8c2f5', floor: '#b6c1f2', line: '#7d98f5', code: '#3553d4', head: '#ffffff', bright: true },
  low: { top: '#060109', mid: '#1a0620', horizon: '#8a1a4a', fog: '#1a0620', floor: '#08030c', line: '#ff3d7a', code: '#ff6f9a', head: '#ffe3ec', bright: false },
}

/** 흘러내리는 숫자 기둥 텍스처 (0·1·₩·$ 등) */
function codeTexture(seed: number, d: Digi) {
  const r = rng(seed)
  const t = canvasTex(128, 1024, (g) => {
    g.clearRect(0, 0, 128, 1024)
    g.font = 'bold 20px Consolas, "Courier New", monospace'
    g.textAlign = 'center'
    const chars = '0123456789₩$%+01010110'
    for (let c = 0; c < 4; c++) {
      const x = 16 + c * 32
      let y = r() * 200
      while (y < 1024) {
        // 한 줄기: 머리는 하얗게, 꼬리는 점점 옅게
        const len = 6 + Math.floor(r() * 14)
        for (let k = 0; k < len && y < 1024; k++, y += 22) {
          const a = k === len - 1 ? 1 : 0.12 + (k / len) * 0.7
          g.fillStyle = k === len - 1 ? d.head : d.code
          g.globalAlpha = a
          g.fillText(chars[Math.floor(r() * chars.length)], x, y)
        }
        y += 40 + r() * 160
      }
    }
    g.globalAlpha = 1
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** 떠 있는 데이터 패널 텍스처 (차트·숫자) */
function panelTexture(seed: number, d: Digi) {
  const r = rng(seed)
  return canvasTex(512, 300, (g) => {
    g.fillStyle = d.bright ? 'rgba(255,255,255,0.35)' : 'rgba(10,30,80,0.35)'
    g.fillRect(0, 0, 512, 300)
    g.strokeStyle = d.line
    g.globalAlpha = 0.9
    g.lineWidth = 3
    g.strokeRect(4, 4, 504, 292)
    g.fillStyle = d.bright ? '#2a3fb8' : d.head
    g.font = `bold 34px ${FONT}`
    g.fillText(`₩ ${Math.floor(r() * 9000 + 1000).toLocaleString()},${String(Math.floor(r() * 1000)).padStart(3, '0')}`, 28, 60)
    g.font = `600 22px ${FONT}`
    g.fillStyle = d.code
    g.fillText(`${r() > 0.3 ? '+' : '-'}${(r() * 9).toFixed(2)}%`, 400, 58)
    // 꺾은선 차트
    g.beginPath()
    let y = 200
    for (let x = 28; x <= 484; x += 19) {
      y = Math.max(100, Math.min(270, y + (r() - 0.55) * 34))
      if (x === 28) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.strokeStyle = d.code
    g.lineWidth = 4
    g.stroke()
    // 막대
    g.globalAlpha = 0.4
    g.fillStyle = d.line
    for (let x = 28; x < 484; x += 24) {
      const h = 10 + r() * 50
      g.fillRect(x, 286 - h, 14, h)
    }
    g.globalAlpha = 1
  })
}

/** 홀 밖: 어두운 디지털 공간. 코드 비가 흐르는 기둥, 빛나는 격자 바닥, 떠 있는 데이터 패널과 와이어프레임 도형. */
function DigitalSpace({ tier }: { tier: Interior }) {
  const d = DIGI[tier]
  const sky = useMemo(() => canvasTex(16, 512, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 512)
    gr.addColorStop(0, d.top)
    gr.addColorStop(d.bright ? 0.4 : 0.36, d.mid)
    gr.addColorStop(0.5, d.horizon)
    gr.addColorStop(0.53, d.bright ? d.horizon : d.mid)
    gr.addColorStop(1, d.bright ? d.mid : d.top)
    g.fillStyle = gr
    g.fillRect(0, 0, 16, 512)
  }), [d])
  const codes = useMemo(() => [codeTexture(3, d), codeTexture(8, d), codeTexture(13, d)], [d])
  const panels = useMemo(() => [1, 2, 3, 4].map((s) => panelTexture(s * 31, d)), [d])
  const streams = useMemo(() => {
    const r = rng(41)
    return Array.from({ length: 64 }, (_, i) => {
      const a = r() * Math.PI * 2
      const rad = 30 + r() * 70
      const h = 24 + r() * 50
      return { x: Math.sin(a) * rad, z: Math.cos(a) * rad - 20, h, w: 2 + r() * 2.5, tex: i % 3, op: 0.35 + r() * 0.55 }
    })
  }, [])
  const boards = useMemo(() => {
    const r = rng(97)
    return Array.from({ length: 10 }, (_, i) => {
      const side = i % 2 ? 1 : -1
      return { x: side * (18 + r() * 22), y: 7 + r() * 14, z: -8 - r() * 55, s: 5 + r() * 3, tex: i % 4 }
    })
  }, [])
  const shapes = useMemo(() => {
    const r = rng(7)
    return Array.from({ length: 7 }, () => ({ x: (r() < 0.5 ? -1 : 1) * (22 + r() * 35), y: 12 + r() * 25, z: -20 - r() * 70, rad: 2 + r() * 5 }))
  }, [])
  const spin = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    codes.forEach((t, i) => (t.offset.y += dt * (0.05 + i * 0.025)))
    spin.current?.children.forEach((c, i) => { c.rotation.x += dt * (0.08 + i * 0.01); c.rotation.y += dt * 0.12 })
  })
  return (
    <group>
      <mesh>
        <sphereGeometry args={[150, 32, 24]} />
        <meshBasicMaterial map={sky} side={THREE.BackSide} fog={false} depthWrite={false} />
      </mesh>
      {/* 바닥: 끝없이 이어지는 빛 격자 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.03, -40]}><planeGeometry args={[300, 300]} /><meshStandardMaterial color={d.floor} metalness={0.4} roughness={0.5} /></mesh>
      <Grid position={[0, -0.02, -20]} args={[200, 200]} cellSize={2} cellThickness={0.5} cellColor={d.line} sectionSize={10} sectionThickness={1.2}
        sectionColor={d.code} fadeDistance={130} fadeStrength={1.2} infiniteGrid />
      {/* 지평선 빛 고리 */}
      <mesh rotation-x={Math.PI / 2} position={[0, 0.05, -20]}><torusGeometry args={[105, 0.25, 8, 200]} /><meshBasicMaterial color={d.code} toneMapped={false} fog={false} /></mesh>
      {/* 코드 비 기둥 */}
      {streams.map((s, i) => (
        <mesh key={i} position={[s.x, s.h / 2 - 1, s.z]} rotation-y={Math.atan2(-s.x, -(s.z + 20))}>
          <planeGeometry args={[s.w, s.h]} />
          <meshBasicMaterial map={codes[s.tex]} transparent opacity={s.op} blending={d.bright ? THREE.NormalBlending : THREE.AdditiveBlending} depthWrite={false} fog={false} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      ))}
      {/* 떠 있는 데이터 패널 */}
      {boards.map((b, i) => (
        <Float key={i} speed={1} rotationIntensity={0.1} floatIntensity={0.8}>
          <mesh position={[b.x, b.y, b.z]} rotation-y={Math.atan2(-b.x, 6 - b.z)}>
            <planeGeometry args={[b.s, b.s * 0.586]} />
            <meshBasicMaterial map={panels[b.tex]} transparent opacity={0.85} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        </Float>
      ))}
      {/* 와이어프레임 도형 */}
      <group ref={spin}>
        {shapes.map((s, i) => (
          <mesh key={i} position={[s.x, s.y, s.z]}>
            {i % 2 ? <icosahedronGeometry args={[s.rad, 1]} /> : <octahedronGeometry args={[s.rad, 0]} />}
            <meshBasicMaterial color={i % 3 ? d.line : d.code} wireframe transparent opacity={0.45} toneMapped={false} fog={false} />
          </mesh>
        ))}
      </group>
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
export function HoloPlatform({ th, position = [0, 0.02, -14], beam = true }: { th: Theme; position?: [number, number, number]; beam?: boolean }) {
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
      <mesh position-y={3} visible={beam}><cylinderGeometry args={[2.6, 3.2, 6, 48, 1, true]} /><meshBasicMaterial color="#cfe0ff" transparent opacity={0.12 * th.glow} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} /></mesh>
    </group>
  )
}

/** 둥근 구멍이 뚫린 흰 벽 (은행 정면·금고실 벽). 구멍에 금고 문이 들어간다. */
export function ArchWall({ width, height, holeR, holeY, depth = 0.6, base = 0, color = '#f3f5ff' }: {
  width: number; height: number; holeR: number; holeY: number; depth?: number
  /** 벽 밑단 높이. 구멍이 바닥에 걸리면 땅속까지 내려 구멍이 벽 안에 들어가게 한다. */
  base?: number
  color?: string
}) {
  const geo = useMemo(() => {
    const r = 0.6
    const w = width / 2
    const s = new THREE.Shape()
    s.moveTo(-w, base)
    s.lineTo(w, base)
    s.lineTo(w, height - r)
    s.quadraticCurveTo(w, height, w - r, height)
    s.lineTo(-w + r, height)
    s.quadraticCurveTo(-w, height, -w, height - r)
    s.lineTo(-w, base)
    const hole = new THREE.Path()
    hole.absarc(0, holeY, holeR, 0, Math.PI * 2, true)
    s.holes.push(hole)
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 64 })
    g.translate(0, 0, -depth)
    return g
  }, [width, height, holeR, holeY, depth, base])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      <meshPhysicalMaterial color={color} metalness={0.25} roughness={0.18} clearcoat={1} clearcoatRoughness={0.15} />
    </mesh>
  )
}

/** 홀 위를 덮는 유리 돔: 얇은 유리 껍질 + 흰 갈비뼈 + 푸른 위도선 */
function GlassDome({ th }: { th: Theme }) {
  const R = { x: 7.6, y: 10, z: 15 }
  const C: [number, number, number] = [0, 6.5, -10]
  const ribs = useMemo(() => {
    const out: { pts: [number, number, number][]; lat: boolean }[] = []
    // 경선: 앞뒤로 뻗는 아치
    for (let i = 1; i < 8; i++) {
      const phi = (i / 8) * Math.PI
      const pts: [number, number, number][] = []
      for (let k = 0; k <= 40; k++) {
        const th2 = (k / 40) * Math.PI
        pts.push([Math.cos(phi) * Math.sin(th2) * R.x, Math.sin(phi) * Math.sin(th2) * R.y, Math.cos(th2) * R.z])
      }
      out.push({ pts, lat: false })
    }
    // 위도선: 돔 높이별 고리
    for (const h of [0.35, 0.65, 0.88]) {
      const pts: [number, number, number][] = []
      const rr = Math.sqrt(1 - h * h)
      for (let k = 0; k <= 96; k++) {
        const a = (k / 96) * Math.PI * 2
        pts.push([Math.cos(a) * rr * R.x, h * R.y, Math.sin(a) * rr * R.z])
      }
      out.push({ pts, lat: true })
    }
    return out
  }, [R.x, R.y, R.z])
  return (
    <group position={C}>
      <mesh scale={[R.x, R.y, R.z]}>
        <sphereGeometry args={[1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial color="#dbe6ff" transparent opacity={0.1} roughness={0.05} metalness={0.1} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {ribs.map((r, i) => (
        <Line key={i} points={r.pts} color={r.lat ? th.trim : '#ffffff'} lineWidth={r.lat ? 1.4 : 2.4} transparent opacity={r.lat ? 0.75 * th.glow : 0.9} />
      ))}
    </group>
  )
}

/** 홀 안쪽 정중앙: 흰 금고실 벽과 살짝 열린 거대한 원형 금고 문. 틈으로 푸른 빛이 샌다. */
function VaultSanctum({ th, z = -16 }: { th: Theme; z?: number }) {
  const S = 1.55
  const Y = 4.1
  const spill = useMemo(() => canvasTex(256, 256, (g) => {
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128)
    gr.addColorStop(0, 'rgba(190,215,255,0.9)')
    gr.addColorStop(0.5, 'rgba(120,160,255,0.35)')
    gr.addColorStop(1, 'rgba(120,160,255,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 256, 256)
  }), [])
  return (
    <group position={[0, 0, z]}>
      <ArchWall width={13} height={9.6} holeR={2.2 * S} holeY={Y} depth={0.8} />
      {/* 벽 양옆 세로 빛줄 */}
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[sd * 5.6, 4.6, 0.1]}><boxGeometry args={[0.06, 8.2, 0.04]} /><meshBasicMaterial color={th.trim} toneMapped={false} /></mesh>
      ))}
      {/* 문틀 링 */}
      <mesh position={[0, Y, 0.12]}><torusGeometry args={[2.32 * S, 0.12, 16, 128]} /><meshPhysicalMaterial color="#ffffff" metalness={0.3} roughness={0.1} clearcoat={1} /></mesh>
      <mesh position={[0, Y, 0.2]}><torusGeometry args={[2.5 * S, 0.035, 8, 160]} /><meshBasicMaterial color={th.accent2} toneMapped={false} /></mesh>
      {/* 받침 계단 */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0, 0.12 + i * 0.24, 1.6 - i * 0.45]} receiveShadow>
          <boxGeometry args={[7 - i * 1.2, 0.24, 1.2]} />
          <meshPhysicalMaterial color="#f6f8ff" metalness={0.2} roughness={0.2} clearcoat={1} />
        </mesh>
      ))}
      <VaultDoor position={[0, Y, -0.1]} open={false} scale={S} ajar={0.32} glowColor="#8fb4ff" />
      {/* 틈새로 새는 빛 */}
      <mesh position={[0, Y, 0.35]}><planeGeometry args={[9, 9]} /><meshBasicMaterial map={spill} transparent opacity={0.35 * th.glow} toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>
      <pointLight position={[0, Y, 2]} color="#a9c4ff" intensity={16 * th.light} distance={14} />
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
    <mesh position={[0, 10.9, -15.6]}>
      <planeGeometry args={[9.5, 2.04]} />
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

/** 잔고 등급에 따라 밝기가 바뀌는 유리 돔 은행 홀. 창구는 반원으로 서 있고 안쪽 정중앙에 금고가 있다. */
export function World3D({ tier, name = '', exitOpen = false }: { tier: Interior; name?: string; exitOpen?: boolean }) {
  const th = THEME[tier]
  const low = tier === 'low'
  const high = tier === 'high'
  return (
    <>
      <color attach="background" args={[DIGI[tier].top]} />
      <fog attach="fog" args={[DIGI[tier].fog, 40, 210]} />
      <ambientLight intensity={0.55 * th.light} color="#e6ebff" />
      <hemisphereLight args={[th.skyMid, th.floor, 0.9 * th.light]} />
      <directionalLight position={[6, 14, 10]} intensity={1.6 * th.light} color="#fff8ee" castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[0, 5, -14]} color="#a9c4ff" intensity={22 * th.light} distance={30} />
      {low && <pointLight position={[0, 6, 0]} color="#ff2d55" intensity={6} distance={14} />}

      <DigitalSpace tier={tier} />
      <mesh rotation-x={-Math.PI / 2} position-z={-26} receiveShadow>
        <planeGeometry args={[15, 76]} />
        <MeshReflectorMaterial
          blur={[300, 80]} resolution={512} mixBlur={0.9} mixStrength={low ? 5 : 4} roughness={0.7} depthScale={1}
          minDepthThreshold={0.4} maxDepthThreshold={1.4} color={th.floor} metalness={0.3} mirror={0.35}
        />
      </mesh>
      <Grid position={[0, 0.01, 0]} args={[15, 76]} cellSize={0.75} cellThickness={0.3} cellColor={low ? '#4a4f8a' : '#c3cdfa'} sectionSize={6} sectionThickness={0.7}
        sectionColor={low ? '#6c78c8' : '#ffffff'} fadeDistance={55} fadeStrength={1.5} infiniteGrid={false} />
      <FloorLines th={th} />
      <GlassHall th={th} />
      <HaloArches th={th} />
      <GlassDome th={th} />
      <HoloPlatform th={th} position={[0, 0.02, -10]} />
      <VaultSanctum th={th} />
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
