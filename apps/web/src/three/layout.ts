import { useEffect, useState } from 'react'
import type { CounterKey } from '../lib/api'

export type V3 = [number, number, number]

/**
 * 1인칭 시점. 세 창구가 안쪽 금고를 둘러싸고 반원으로 서 있고,
 * 카메라는 로비에서 창구 앞으로 다가간다.
 */
export interface Layout {
  tall: boolean
  pads: Record<CounterKey, V3>
  desk: number
  cam: { pos: V3; look: V3; fov: number }
  /** 창구 앞 카메라 거리 배율 (세로 화면은 더 멀리) */
  zoom: number
}

const Z = -2.6
/** 양옆 창구는 조금 앞으로: 금고를 둘러싼 반원 */
const ZS = Z + 0.9
const WIDE: Layout = {
  tall: false,
  pads: { investment: [-4.3, 0, ZS], savings: [0, 0, Z], installment: [4.3, 0, ZS] },
  desk: 3.2,
  cam: { pos: [0, 2.3, 9.6], look: [0, 2.15, Z], fov: 46 },
  zoom: 1,
}
const TALL: Layout = {
  tall: true,
  pads: { investment: [-2.45, 0, ZS], savings: [0, 0, Z], installment: [2.45, 0, ZS] },
  desk: 2.2,
  cam: { pos: [0, 2.2, 11.6], look: [0, 2.05, Z], fov: 58 },
  zoom: 1.3,
}

export const HEIGHT = { teller: 1.7, guard: 1.95 }

/** 큰돈을 털수록 경찰봇이 많이 출동한다. */
export const droneCount = (amount: number) => (amount < 10_000 ? 1 : amount < 100_000 ? 2 : 3)

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const v3 = { sub, add, mul }

/** 창구 바로 앞에 선 1인칭 카메라 */
export function counterCam(L: Layout, pad: V3, raid: boolean): { pos: V3; look: V3 } {
  const d = (raid ? 6.6 : 4) * L.zoom
  return { pos: add(pad, [0, raid ? 2.2 : 1.85, d]), look: add(pad, [0, raid ? 1.95 : 1.55, 0]) }
}

/** 경찰봇 드론 자리 (창구 앞 공중) */
export function droneSlot(L: Layout, pad: V3, i: number): V3 {
  const w = L.tall ? 0.95 : 1.75
  const s: V3[] = [[-w, 2.6, 0.9], [w, 2.85, 0.7], [0, 3.35, 1.3]]
  return add(pad, s[i % 3])
}

export function useLayout(): Layout {
  const pick = () => (window.innerWidth / window.innerHeight < 0.9 ? TALL : WIDE)
  const [L, setL] = useState(pick)
  useEffect(() => {
    const on = () => setL(pick())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return L
}
