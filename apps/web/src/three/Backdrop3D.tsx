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
    const c = new THREE.Color()
    cells.forEach((_, i) => holes.current?.setColorAt(i, c.set(Math.random() > 0.8 ? '#7df9ff' : '#0f4a5a')))
    if (holes.current?.instanceColor) holes.current.instanceColor.needsUpdate = true
  }, [cells])
  // LED가 데이터를 주고받듯 여기저기 깜빡인다
  const tick = useRef(0)
  useFrame((_, dt) => {
    tick.current += dt
    if (tick.current < 0.08 || !holes.current?.instanceColor) return
    tick.current = 0
    const c = new THREE.Color()
    for (let k = 0; k < 6; k++) {
      const i = Math.floor(Math.random() * cells.length)
      holes.current.setColorAt(i, c.set(Math.random() > 0.55 ? (Math.random() > 0.85 ? '#ff4fd8' : '#7df9ff') : '#0f4a5a'))
    }
    holes.current.instanceColor.needsUpdate = true
  })
  return (
    <group position={position} rotation-y={rotationY}>
      <instancedMesh ref={boxes} args={[undefined, undefined, cells.length]} castShadow receiveShadow>
        <boxGeometry args={[W, H, 0.3]} />
        <meshStandardMaterial color="#0c1c28" metalness={0.9} roughness={0.25} />
      </instancedMesh>
      <instancedMesh ref={holes} args={[undefined, undefined, cells.length]}>
        <circleGeometry args={[0.035, 12]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  )
}

/** 허공에서 쏟아지는 데이터 빗줄기 */
function DataRain({ count = 260 }: { count?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const drops = useMemo(() => Array.from({ length: count }, () => {
    // 금고 벽 뒤와 옆, 위의 넓은 공간에 흩뿌린다
    const side = Math.random()
    const x = side < 0.5 ? (Math.random() * 2 - 1) * 16 : (Math.random() > 0.5 ? 1 : -1) * (8.5 + Math.random() * 8)
    const z = side < 0.5 ? -7 - Math.random() * 14 : -12 + Math.random() * 18
    return { x, z, y: Math.random() * 16, v: 2 + Math.random() * 5, l: 0.4 + Math.random() * 1.4 }
  }), [count])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const sc = useMemo(() => new THREE.Vector3(), [])
  const p = useMemo(() => new THREE.Vector3(), [])
  useLayoutEffect(() => {
    const c = new THREE.Color()
    drops.forEach((_, i) => ref.current?.setColorAt(i, c.set(Math.random() > 0.9 ? '#ff4fd8' : Math.random() > 0.4 ? '#36e6ff' : '#b8fbff')))
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [drops])
  useFrame((_, dt) => {
    drops.forEach((d, i) => {
      d.y -= d.v * dt
      if (d.y < -1) d.y = 14 + Math.random() * 4
      ref.current?.setMatrixAt(i, m.compose(p.set(d.x, d.y, d.z), q, sc.set(1, d.l, 1)))
    })
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[0.035, 1, 0.035]} />
      <meshBasicMaterial toneMapped={false} transparent opacity={0.85} />
    </instancedMesh>
  )
}

/** 금고 문을 감싸고 도는 홀로그램 고리 */
function HaloRings() {
  const g = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    g.current?.children.forEach((c, i) => {
      c.rotation.z += dt * (i % 2 ? -0.25 : 0.35)
      c.rotation.x = Math.sin(performance.now() / 2400 + i) * 0.12
    })
  })
  return (
    <group ref={g} position={[DOOR[0], DOOR[1], DOOR[2] + 0.5]}>
      {[
        { r: 3.25, c: '#36e6ff', dash: 48, w: 0.025 },
        { r: 3.55, c: '#ff4fd8', dash: 18, w: 0.018 },
        { r: 3.9, c: '#7df9ff', dash: 96, w: 0.012 },
      ].map((o, i) => (
        <group key={i}>
          {Array.from({ length: o.dash }, (_, k) => {
            const a = (k / o.dash) * Math.PI * 2
            if (k % 3 === 2) return null
            return (
              <mesh key={k} position={[Math.cos(a) * o.r, Math.sin(a) * o.r, 0]} rotation-z={a}>
                <boxGeometry args={[o.w, (Math.PI * 2 * o.r) / o.dash * 0.8, o.w]} />
                <meshBasicMaterial color={o.c} toneMapped={false} />
              </mesh>
            )
          })}
        </group>
      ))}
    </group>
  )
}

/** 바닥을 타고 금고로 빨려 들어가는 빛 줄기 */
function FloorStreams({ count = 40 }: { count?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const lanes = useMemo(() => Array.from({ length: count }, (_, i) => ({
    x: ((i % 10) - 4.5) * 1.1, z: 8 - Math.random() * 13, v: 3 + Math.random() * 4,
  })), [count])
  const m = useMemo(() => new THREE.Matrix4(), [])
  useFrame((_, dt) => {
    lanes.forEach((l, i) => {
      l.z -= l.v * dt
      if (l.z < -5.2) l.z = 8 + Math.random() * 3
      // 문에 가까워질수록 가운데로 모인다
      const k = THREE.MathUtils.clamp((8 - l.z) / 13, 0, 1)
      ref.current?.setMatrixAt(i, m.makeTranslation(l.x * (1 - k * 0.7), 0.02, l.z))
    })
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[0.04, 0.01, 0.9]} />
      <meshBasicMaterial color="#5ff3ff" toneMapped={false} />
    </instancedMesh>
  )
}

/** 떠다니는 와이어프레임 데이터 큐브 */
function DataCubes() {
  const cubes = useMemo(() => Array.from({ length: 16 }, (_, i) => ({
    p: [(Math.random() * 2 - 1) * 7, 1 + Math.random() * 5.5, -4 + Math.random() * 8] as [number, number, number],
    s: 0.18 + Math.random() * 0.35, sp: 0.3 + Math.random() * 0.8, ph: i * 1.7, c: Math.random() > 0.75 ? '#ff4fd8' : '#5ff3ff',
  })).filter((c) => Math.abs(c.p[0]) > 2.2), [])
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), [])
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    g.current?.children.forEach((c, i) => {
      const d = cubes[i]
      c.position.y = d.p[1] + Math.sin(t * d.sp + d.ph) * 0.3
      c.rotation.x = t * d.sp * 0.6
      c.rotation.y = t * d.sp
    })
  })
  return (
    <group ref={g}>
      {cubes.map((d, i) => (
        <group key={i} position={d.p} scale={d.s}>
          <lineSegments geometry={edges}><lineBasicMaterial color={d.c} toneMapped={false} /></lineSegments>
          <mesh><boxGeometry args={[0.98, 0.98, 0.98]} /><meshBasicMaterial color={d.c} transparent opacity={0.08} depthWrite={false} /></mesh>
        </group>
      ))}
    </group>
  )
}

/** 금고 문 위 명판 */
function NamePlate({ name }: { name: string }) {
  const tex = useMemo(() => canvasTex(1024, 128, (g) => {
    g.fillStyle = '#04141c'
    g.fillRect(0, 0, 1024, 128)
    g.strokeStyle = '#36e6ff'
    g.lineWidth = 4
    g.strokeRect(6, 6, 1012, 116)
    g.fillStyle = '#e8fdff'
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
          <color attach="background" args={['#010811']} />
          <fog attach="fog" args={['#021019', 9, 30]} />
          <Orbit warp={warp} />
          <ambientLight intensity={0.3 * dim} color="#8fe9ff" />
          <hemisphereLight args={['#a5f3fc', '#020a10', 0.45 * dim]} />
          <pointLight position={[0, 6.2, -1.2]} intensity={40 * dim} distance={14} color="#e6fdff" castShadow />
          <pointLight position={[2.5, 4.8, -1.5]} intensity={9 * dim} distance={9} color="#c9f7ff" />
          <pointLight position={[-6, 3, -1]} color="#22d3ee" intensity={10 * dim} distance={12} />
          <pointLight position={[6, 3, -1]} color="#ff4fd8" intensity={7 * dim} distance={12} />

          {/* 바닥: 끝없이 이어지는 디지털 격자 */}
          <mesh rotation-x={-Math.PI / 2} receiveShadow>
            <planeGeometry args={[60, 60]} />
            <MeshReflectorMaterial blur={[300, 80]} resolution={512} mixBlur={1} mixStrength={18} roughness={0.8} depthScale={1}
              minDepthThreshold={0.4} maxDepthThreshold={1.4} color="#03121a" metalness={0.6} mirror={0.55} />
          </mesh>
          <Grid position={[0, 0.01, 0]} args={[60, 60]} cellSize={0.8} cellThickness={0.45} cellColor="#0b3a46" sectionSize={4} sectionThickness={1} sectionColor="#16a3b8" fadeDistance={34} fadeStrength={1.6} infiniteGrid />
          <Hazard />
          <FloorStreams />

          {/* 금고 벽: 깜빡이는 LED 칸. 옆은 데이터가 쏟아지는 열린 공간 */}
          <mesh position={[0, 3.6, -6.05]}><planeGeometry args={[18, 7.6]} /><meshStandardMaterial color="#030c12" /></mesh>
          <mesh position={[DOOR[0], DOOR[1], -5.98]}><circleGeometry args={[2.75, 64]} /><meshStandardMaterial color="#0c1c28" metalness={0.9} roughness={0.3} /></mesh>
          <SafeWall position={[0, 0, -5.9]} cols={23} rows={14} hole={{ x: DOOR[0], y: DOOR[1], r: 2.95 }} />
          {[-7.85, 7.85].map((x) => (
            <mesh key={x} position={[x, 3.4, -5.9]}><boxGeometry args={[0.06, 6.8, 0.06]} /><meshBasicMaterial color="#36e6ff" toneMapped={false} /></mesh>
          ))}
          <mesh position={[0, 6.82, -5.9]}><boxGeometry args={[15.76, 0.06, 0.06]} /><meshBasicMaterial color="#36e6ff" toneMapped={false} /></mesh>
          <DataRain />
          <DataCubes />
          <HaloRings />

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
