import { useEffect, useRef, useState } from 'react'

export const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
export const signedWon = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('ko-KR')}원`

/** 숫자가 목표값까지 부드럽게 굴러가는 효과. */
export function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = performance.now()
    const begin = from.current
    if (begin === target) return
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      setValue(Math.round(begin + (target - begin) * eased))
      if (p < 1) raf = requestAnimationFrame(tick)
      else from.current = target
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      from.current = target
    }
  }, [target, duration])
  return value
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 털린 돈을 손에 잡히는 것으로 바꿔 아쉬움이 들게: [이름, 개수 문자열, 단위] */
export function worthOf(amount: number): [string, string, string] {
  const items: [number, string, string][] = [
    [1_000_000, '한 달 월세', '번'], [300_000, '제주도 왕복 항공권', '장'], [20_000, '치킨', '마리'], [4_500, '아메리카노', '잔'],
  ]
  const [price, name, unit] = items.find(([p]) => amount >= p) ?? items[items.length - 1]
  const n = amount / price
  const count = n >= 10 ? Math.round(n).toLocaleString('ko-KR') : (Math.round(n * 10) / 10).toString()
  return [name, count, unit]
}
