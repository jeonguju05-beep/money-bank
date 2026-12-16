import { useEffect, useState } from 'react'
import type { CounterKey } from '../lib/api'

export interface Pt { x: number; y: number }
export interface StageLayout {
  w: number
  h: number
  tall: boolean
  pads: Record<CounterKey, Pt>
  home: Pt
  scale: number
  player: number
}

const WIDE: StageLayout = {
  w: 1200, h: 700, tall: false,
  pads: { investment: { x: 230, y: 440 }, savings: { x: 600, y: 410 }, installment: { x: 970, y: 440 } },
  home: { x: 600, y: 790 }, scale: 1, player: 1.25,
}
const TALL: StageLayout = {
  w: 700, h: 1050, tall: true,
  pads: { investment: { x: 175, y: 470 }, savings: { x: 525, y: 470 }, installment: { x: 350, y: 760 } },
  home: { x: 350, y: 1150 }, scale: 0.95, player: 1.15,
}

/** 플레이어가 창구 앞에 섰을 때의 위치와 크기 (은행원봇을 가리지 않게). */
export function approach(L: StageLayout, p: Pt): Pt & { s: number } {
  if (!L.tall) {
    const side = p.x < L.w / 2 - 10 ? 1 : -1
    return { x: p.x + side * 130, y: p.y + 250, s: 1 }
  }
  // 세로 화면: 위쪽 창구는 바깥쪽에 작게(멀리), 아래쪽 창구는 오른쪽 앞에
  if (p.y < L.h * 0.6) return { x: p.x + (p.x < L.w / 2 ? -95 : 95), y: p.y + 160, s: 0.72 }
  return { x: p.x + 185, y: p.y + 215, s: 1 }
}

/** 경찰봇 드론이 떠 있을 자리. */
export function dronePos(L: StageLayout, p: Pt, i: number): Pt {
  const spots = [{ x: -175, y: -235 }, { x: 175, y: -255 }, { x: -255, y: -120 }]
  const s = spots[i % 3]
  return { x: Math.min(L.w - 50, Math.max(50, p.x + s.x * L.scale)), y: Math.max(60, p.y + s.y * L.scale) }
}

export function useStageLayout(): StageLayout {
  const pick = () => (window.innerWidth / window.innerHeight < 1 ? TALL : WIDE)
  const [L, setL] = useState(pick)
  useEffect(() => {
    const on = () => setL(pick())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return L
}

/** 큰돈을 털수록 경찰봇이 많이 출동한다. */
export const droneCount = (amount: number) => (amount < 10_000 ? 1 : amount < 100_000 ? 2 : 3)
