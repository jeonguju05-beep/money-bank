import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useRef } from 'react'
import type { Interior } from '../lib/api'
import { CounterDesk, Drone, VaultDoor } from './Props'
import { Robot } from './Robot'
import { Effects, World3D } from './World3D'

/** 은행 로비를 천천히 둘러보는 카메라. warp면 금고 문으로 돌진. */
function Orbit({ warp }: { warp: boolean }) {
  const { camera } = useThree()
  const t = useRef(0)
  const z = useRef(0)
  useFrame((_, dt) => {
    t.current += dt * 0.08
    z.current = warp ? Math.min(1, z.current + dt * 0.9) : 0
    const r = 8.5 - z.current * 6
    camera.position.set(Math.sin(t.current) * 2.2 * (1 - z.current), 2.2, r)
    camera.lookAt(0, 1.9 + z.current * 1.2, -4)
  })
  return null
}

/** 로그인·입구 화면 뒤의 디지털 은행 로비 */
export default function Backdrop3D({ tier = 'mid', name = '', warp = false }: { tier?: Interior; name?: string; warp?: boolean }) {
  return (
    <div className="backdrop3d" aria-hidden>
      <Canvas dpr={[1, 1.5]} camera={{ position: [0, 2.2, 8.5], fov: 50 }} gl={{ antialias: false, powerPreference: 'high-performance' }}>
        <Suspense fallback={null}>
          <Orbit warp={warp} />
          <World3D tier={tier} name={name} />
          <VaultDoor position={[0, 2.5, -5.6]} open={warp} />
          <CounterDesk position={[-4.2, 0, -2.6]} width={3.2} color="#ff4fd8" no="01" label="투자" />
          <CounterDesk position={[4.2, 0, -2.6]} width={3.2} color="#38bdf8" no="02" label="저축" />
          <Robot skin={{ main: '#f4f1ff', trim: '#b9b2e6', dark: '#1a1033', glow: '#ff4fd8', glowIntensity: 1.4 }} height={1.7} position={[-4.2, 0.45, -2.9]} anim="Idle" />
          <Robot skin={{ main: '#eef8ff', trim: '#a9c4e6', dark: '#0c1a33', glow: '#38bdf8', glowIntensity: 1.4 }} height={1.7} position={[4.2, 0.45, -2.9]} anim="Wave" />
          <Drone slot={[-1.6, 3.4, -1.5]} down={false} />
          <Drone slot={[1.8, 3.8, -2]} down={false} delay={0.3} />
          <Effects tier={tier} />
        </Suspense>
      </Canvas>
    </div>
  )
}
