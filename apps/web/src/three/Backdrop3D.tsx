import { Grid, MeshReflectorMaterial } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Interior } from '../lib/api'
import { VaultDoor } from './Props'
import { Robot, type Skin } from './Robot'
import { ArchWall, canvasTex, City, Effects, FONT, HoloPlatform, Sky, THEME, type Theme } from './World3D'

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
    camera.lookAt(0, 4.5 - e * 2, DOOR[2] - e * 3)
  })
  return null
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
        { r: 3.25, c: '#ffffff', dash: 48, w: 0.025 },
        { r: 3.55, c: '#7fb2ff', dash: 18, w: 0.018 },
        { r: 3.9, c: '#c9d8ff', dash: 96, w: 0.012 },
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

/** 정문 위 홀로그램 간판: 금고 로고 + 은행 이름 + 한 줄 다짐 */
function HoloSign({ name }: { name: string }) {
  const tex = useMemo(() => canvasTex(1024, 320, (g) => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    // 로고: 금고 다이얼 속 ₩
    g.shadowColor = '#8fb4ff'
    g.shadowBlur = 18
    g.strokeStyle = '#ffffff'
    g.lineWidth = 7
    g.beginPath(); g.arc(512, 62, 46, 0, Math.PI * 2); g.stroke()
    g.lineWidth = 3
    g.beginPath(); g.arc(512, 62, 34, 0, Math.PI * 2); g.stroke()
    g.fillStyle = '#ffffff'
    g.font = `800 44px ${FONT}`
    g.fillText('₩', 512, 64)
    g.shadowBlur = 28
    g.font = `800 112px ${FONT}`
    g.fillText(`${name || '나의'} 은행`, 512, 184)
    g.shadowBlur = 10
    g.fillStyle = '#dbe6ff'
    g.font = `600 30px ${FONT}`
    g.fillText('Y O U R   M O N E Y ,   P R O T E C T E D', 512, 280)
  }), [name])
  return (
    <mesh position={[0, 7.3, DOOR[2] + 0.12]}>
      <planeGeometry args={[4.8, 1.5]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  )
}

/** 은행 건물: 둥근 구멍에 금고 문이 박힌 흰 정면 벽, 뒤쪽 유리 본관, 양옆 기둥과 지붕 차양 */
function BankFacade({ th }: { th: Theme }) {
  const Z = DOOR[2] - 0.3
  const bands = [3.2, 6.4, 9.6, 12.8]
  return (
    <group>
      <group position={[0, 0, Z]}>
        <ArchWall width={17} height={10} holeR={3.0} holeY={DOOR[1]} depth={0.7} base={-1} />
      </group>
      {/* 정면 벽 아래·위 빛줄 */}
      <mesh position={[0, 0.06, Z + 0.08]}><boxGeometry args={[17, 0.04, 0.04]} /><meshBasicMaterial color={th.trim} toneMapped={false} /></mesh>
      <mesh position={[0, 9.4, Z + 0.08]}><boxGeometry args={[15.6, 0.04, 0.04]} /><meshBasicMaterial color={th.trim} toneMapped={false} /></mesh>
      {/* 기둥 */}
      {[-7.6, -5.4, 5.4, 7.6].map((x) => (
        <group key={x} position={[x, 0, Z + 0.55]}>
          <mesh position-y={4.6} castShadow><cylinderGeometry args={[0.3, 0.34, 9.2, 24]} /><meshPhysicalMaterial color="#f7f8ff" metalness={0.2} roughness={0.15} clearcoat={1} /></mesh>
          <mesh position={[0, 4.6, 0.33]}><boxGeometry args={[0.04, 8.4, 0.02]} /><meshBasicMaterial color={th.trim} toneMapped={false} /></mesh>
        </group>
      ))}
      {/* 지붕 차양 */}
      <mesh position={[0, 10.15, Z + 0.4]} castShadow><boxGeometry args={[19, 0.32, 2.2]} /><meshPhysicalMaterial color="#ffffff" metalness={0.2} roughness={0.15} clearcoat={1} /></mesh>
      <mesh position={[0, 9.98, Z + 1.51]}><boxGeometry args={[19, 0.04, 0.03]} /><meshBasicMaterial color={th.accent2} toneMapped={false} /></mesh>
      {/* 뒤쪽 유리 본관 (층마다 흰 띠) */}
      <group position={[0, 0, Z - 6]}>
        <mesh position-y={8}><boxGeometry args={[24, 16, 10]} /><meshPhysicalMaterial color="#c9d8ff" metalness={0.3} roughness={0.08} transparent opacity={0.45} /></mesh>
        {bands.map((y) => (
          <mesh key={y} position={[0, y, 5.02]}><boxGeometry args={[24.1, 0.18, 0.06]} /><meshStandardMaterial color="#f4f6ff" metalness={0.3} roughness={0.25} /></mesh>
        ))}
        <mesh position={[0, 16.1, 0]}><boxGeometry args={[24.4, 0.3, 10.4]} /><meshStandardMaterial color="#f4f6ff" metalness={0.3} roughness={0.25} /></mesh>
        <mesh position={[0, 16.3, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[4.5, 0.08, 8, 96]} /><meshBasicMaterial color={th.accent2} toneMapped={false} /></mesh>
      </group>
    </group>
  )
}

const GUARD: Skin = { main: '#f4f6ff', trim: '#c4cdea', dark: '#10162e', glow: '#7fb2ff', glowIntensity: 1.6, metal: 0.7 }

/** 로그인·입구 화면 뒤: 미래 도시 광장에 선 은행 건물. 금고 문이 정문이고 양옆을 경비 로봇이 지킨다. */
export default function Backdrop3D({ tier = 'mid', name = '', warp = false }: { tier?: Interior; name?: string; warp?: boolean }) {
  const th = THEME[tier]
  return (
    <div className="backdrop3d" aria-hidden>
      <Canvas shadows dpr={[1, 1.5]} camera={{ position: [0, 2.3, 7.2], fov: 50 }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
        <Suspense fallback={null}>
          <color attach="background" args={[th.horizon]} />
          <fog attach="fog" args={[th.fog, 18, 120]} />
          <Orbit warp={warp} />
          <ambientLight intensity={0.6 * th.light} color="#e6ebff" />
          <hemisphereLight args={[th.skyMid, th.floor, 0.9 * th.light]} />
          <directionalLight position={[5, 12, 9]} intensity={1.5 * th.light} color="#fff8ee" castShadow shadow-mapSize={[1024, 1024]} />
          <pointLight position={[0, 5, 0]} intensity={14 * th.light} distance={14} color="#eef2ff" />
          {/* 흰 정면 벽을 밝게 비추는 앞쪽 조명 */}
          <spotLight position={[0, 9, 6]} angle={0.9} penumbra={0.8} intensity={60 * th.light} distance={30} color="#f4f6ff" />

          {/* 미래 도시 한가운데 광장에 떠 있는 금고 문 */}
          <Sky th={th} />
          <group position-z={10}><City th={th} /></group>
          <mesh rotation-x={-Math.PI / 2} receiveShadow>
            <planeGeometry args={[80, 80]} />
            <MeshReflectorMaterial blur={[300, 80]} resolution={512} mixBlur={1} mixStrength={4} roughness={0.7} depthScale={1}
              minDepthThreshold={0.4} maxDepthThreshold={1.4} color={th.floor} metalness={0.3} mirror={0.35} />
          </mesh>
          <Grid position={[0, 0.01, 0]} args={[60, 60]} cellSize={0.8} cellThickness={0.35} cellColor="#c3cdfa" sectionSize={4} sectionThickness={0.8} sectionColor="#ffffff" fadeDistance={30} fadeStrength={1.6} infiniteGrid />
          <HoloPlatform th={th} position={[DOOR[0], 0.02, DOOR[2] + 0.6]} />
          {/* 금고 문 둘레의 흰 유리 프레임 */}
          <mesh position={[DOOR[0], DOOR[1], DOOR[2] - 0.25]}><torusGeometry args={[3.05, 0.22, 20, 96]} /><meshPhysicalMaterial color="#f5f7ff" metalness={0.3} roughness={0.12} clearcoat={1} /></mesh>
          <mesh position={[DOOR[0], DOOR[1], DOOR[2] - 0.02]}><torusGeometry args={[3.3, 0.035, 8, 128]} /><meshBasicMaterial color={th.accent2} toneMapped={false} /></mesh>
          <mesh position={[DOOR[0], DOOR[1], DOOR[2] - 0.4]}><ringGeometry args={[2.1, 3.0, 64]} /><meshStandardMaterial color="#4a58b8" metalness={0.6} roughness={0.3} /></mesh>
          <HaloRings />
          <BankFacade th={th} />

          <VaultDoor position={DOOR} open={warp} />
          <HoloSign name={name} />
          {[-1, 1].map((sd) => (
            <Robot key={sd} skin={GUARD} height={1.9} armor stand position={[sd * 4.1, 0, DOOR[2] + 1.6]} rotationY={-sd * 0.18} />
          ))}
          <Effects tier={tier} />
        </Suspense>
      </Canvas>
    </div>
  )
}
