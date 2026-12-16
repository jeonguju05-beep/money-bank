import { Grid, MeshReflectorMaterial } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Interior } from '../lib/api'
import { Drone, VaultDoor } from './Props'
import { canvasTex, Effects, FONT } from './World3D'

const DOOR: [number, number, number] = [0, 2.55, -5.6]

/** 금고 문 앞에서 천천히 흔들리는 카메라. warp면 열린 금고 안으로 들어간다. */
function Orbit({ warp }: { warp: boolean }) {
  const { camera } = useThree()
  const t = useRef(0)
  const z = useRef(0)
  useFrame((_, dt) => {
    t.current += dt * 0.12
    z.current = warp ? Math.min(1, z.current + dt * 0.7) : 0
    const e = z.current * z.current
    camera.position.set(Math.sin(t.current) * 1.6 * (1 - e), 2.0 + Math.sin(t.current * 0.8) * 0.12 + e * 0.5, 7.2 - e * 11.5)
    camera.lookAt(0, 1.55 + e * 0.95, DOOR[2] - e * 3)
  })
  return null
}

/** 벽 가득 들어찬 대여 금고 칸 (가운데 금고 문 자리는 비운다) */
function SafeWall({ position, rotationY = 0, cols, rows, hole }: {
  position: [number, number, number]; rotationY?: number; cols: number; rows: number; hole?: { x: number; y: number; r: number }
}) {
  const W = 0.64, H = 0.44, G = 0.035
  const cells = useMemo(() => {
    const out: [number, number][] = []
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * (W + G)
      const y = 0.3 + r * (H + G) + H / 2
      if (hole && Math.hypot(x - hole.x, y - hole.y) < hole.r) continue
      out.push([x, y])
    }
    return out
  }, [cols, rows, hole])
  const boxes = useRef<THREE.InstancedMesh>(null)
  const holes = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    cells.forEach(([x, y], i) => {
      boxes.current?.setMatrixAt(i, m.makeTranslation(x, y, 0))
      holes.current?.setMatrixAt(i, m.makeTranslation(x + W * 0.32, y, 0.151))
    })
    if (boxes.current) boxes.current.instanceMatrix.needsUpdate = true
    if (holes.current) holes.current.instanceMatrix.needsUpdate = true
  }, [cells])
  return (
    <group position={position} rotation-y={rotationY}>
      <instancedMesh ref={boxes} args={[undefined, undefined, cells.length]} castShadow receiveShadow>
        <boxGeometry args={[W, H, 0.3]} />
        <meshStandardMaterial color="#34304e" metalness={0.92} roughness={0.28} />
      </instancedMesh>
      <instancedMesh ref={holes} args={[undefined, undefined, cells.length]}>
        <circleGeometry args={[0.035, 12]} />
        <meshBasicMaterial color="#6a5cc8" toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

/** 금고 문 위 명판 */
function NamePlate({ name }: { name: string }) {
  const tex = useMemo(() => canvasTex(1024, 128, (g) => {
    g.fillStyle = '#16122e'
    g.fillRect(0, 0, 1024, 128)
    g.strokeStyle = '#8e86c4'
    g.lineWidth = 4
    g.strokeRect(6, 6, 1012, 116)
    g.fillStyle = '#efeaff'
    g.font = `800 64px ${FONT}`
    g.textAlign = 'center'
    g.fillText(`${name || '나의'} 은행  ·  VAULT`, 512, 86)
  }), [name])
  return (
    <mesh position={[0, 5.45, DOOR[2] + 0.2]}>
      <planeGeometry args={[4.8, 0.6]} />
      <meshStandardMaterial map={tex} metalness={0.6} roughness={0.4} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.35} />
    </mesh>
  )
}

/** 금고 문 앞 경고 줄무늬 */
function Hazard() {
  const tex = useMemo(() => {
    const t = canvasTex(256, 32, (g) => {
      g.fillStyle = '#1a1626'
      g.fillRect(0, 0, 256, 32)
      g.fillStyle = '#b8902e'
      for (let x = -32; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 0); g.lineTo(x + 32, 0); g.lineTo(x + 16, 32); g.fill() }
    })
    t.wrapS = THREE.RepeatWrapping
    t.repeat.set(4, 1)
    return t
  }, [])
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, -3.9]}>
      <planeGeometry args={[7, 0.45]} />
      <meshStandardMaterial map={tex} metalness={0.4} roughness={0.6} />
    </mesh>
  )
}

/** 로그인·입구 화면 뒤: 대여 금고로 둘러싸인 금고실과 거대한 원형 금고 문 */
export default function Backdrop3D({ tier = 'mid', name = '', warp = false }: { tier?: Interior; name?: string; warp?: boolean }) {
  const dim = tier === 'low' ? 0.7 : 1
  return (
    <div className="backdrop3d" aria-hidden>
      <Canvas shadows dpr={[1, 1.5]} camera={{ position: [0, 2.3, 7.2], fov: 50 }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
        <Suspense fallback={null}>
          <color attach="background" args={['#05031a']} />
          <fog attach="fog" args={['#07051c', 10, 26]} />
          <Orbit warp={warp} />
          <ambientLight intensity={0.3 * dim} color="#a99cff" />
          <hemisphereLight args={['#c9c1ff', '#0b0620', 0.45 * dim]} />
          <pointLight position={[0, 6.2, -1.2]} intensity={45 * dim} distance={14} color="#f3f0ff" castShadow />
          <pointLight position={[2.5, 4.8, -1.5]} intensity={9 * dim} distance={9} color="#d9d4ff" />
          <pointLight position={[-6, 3, -1]} color="#38bdf8" intensity={8 * dim} distance={12} />
          <pointLight position={[6, 3, -1]} color="#ff4fd8" intensity={8 * dim} distance={12} />

          {/* 바닥 */}
          <mesh rotation-x={-Math.PI / 2} receiveShadow>
            <planeGeometry args={[30, 30]} />
            <MeshReflectorMaterial blur={[300, 80]} resolution={512} mixBlur={1} mixStrength={14} roughness={0.85} depthScale={1}
              minDepthThreshold={0.4} maxDepthThreshold={1.4} color="#0e0b24" metalness={0.6} mirror={0.5} />
          </mesh>
          <Grid position={[0, 0.01, 0]} args={[30, 30]} cellSize={1} cellThickness={0.4} cellColor="#1c1645" sectionSize={4} sectionThickness={0.7} sectionColor="#2e2566" fadeDistance={22} fadeStrength={2} infiniteGrid />
          <Hazard />

          {/* 벽: 대여 금고 칸 */}
          <mesh position={[0, 3.6, -6.05]}><planeGeometry args={[18, 7.6]} /><meshStandardMaterial color="#0d0a22" /></mesh>
          <mesh position={[DOOR[0], DOOR[1], -5.98]}><circleGeometry args={[2.75, 64]} /><meshStandardMaterial color="#1b1734" metalness={0.9} roughness={0.3} /></mesh>
          <SafeWall position={[0, 0, -5.9]} cols={23} rows={14} hole={{ x: DOOR[0], y: DOOR[1], r: 2.95 }} />
          <SafeWall position={[-7.9, 0, 0]} rotationY={Math.PI / 2} cols={18} rows={14} />
          <SafeWall position={[7.9, 0, 0]} rotationY={-Math.PI / 2} cols={18} rows={14} />
          {/* 천장 */}
          <mesh position={[0, 7.1, 0]} rotation-x={Math.PI / 2}><planeGeometry args={[18, 18]} /><meshStandardMaterial color="#0a0820" side={THREE.DoubleSide} /></mesh>
          {[-3, 0, 3].map((x) => (
            <mesh key={x} position={[x, 7.05, 0]}><boxGeometry args={[0.12, 0.04, 12]} /><meshBasicMaterial color="#e9e6ff" toneMapped={false} /></mesh>
          ))}

          <VaultDoor position={DOOR} open={warp} />
          <NamePlate name={name} />
          <Drone slot={[-3.2, 3.6, -2.5]} down={false} />
          <Drone slot={[3.4, 4.1, -3]} down={false} delay={0.3} />
          <Effects tier={tier} />
        </Suspense>
      </Canvas>
    </div>
  )
}
