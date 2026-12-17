import { Grid, MeshReflectorMaterial } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Interior } from '../lib/api'
import { Drone, VaultDoor } from './Props'
import { canvasTex, City, Effects, FONT, HaloArches, HoloPlatform, Sky, THEME } from './World3D'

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

/** 로그인·입구 화면 뒤: 대여 금고로 둘러싸인 금고실과 거대한 원형 금고 문 */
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
          <group position={[0, -2.5, 4.4]} scale={0.62}><HaloArches th={th} /></group>
          {/* 금고 문 둘레의 흰 유리 프레임 */}
          <mesh position={[DOOR[0], DOOR[1], DOOR[2] - 0.25]}><torusGeometry args={[3.05, 0.22, 20, 96]} /><meshPhysicalMaterial color="#f5f7ff" metalness={0.3} roughness={0.12} clearcoat={1} /></mesh>
          <mesh position={[DOOR[0], DOOR[1], DOOR[2] - 0.02]}><torusGeometry args={[3.3, 0.035, 8, 128]} /><meshBasicMaterial color={th.accent2} toneMapped={false} /></mesh>
          <mesh position={[DOOR[0], DOOR[1], DOOR[2] - 0.4]}><circleGeometry args={[2.95, 64]} /><meshStandardMaterial color="#2a3170" metalness={0.6} roughness={0.3} /></mesh>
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
