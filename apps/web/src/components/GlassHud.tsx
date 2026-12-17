import { useEffect, useState, type ReactNode } from 'react'
import type { CounterKey, Interior } from '../lib/api'

/** 레퍼런스의 반투명 푸른 유리 패널: 아이콘 + 대문자 제목 + 내용 */
export function GlassPanel({ title, icon, className = '', children }: { title: string; icon?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`gpanel ${className}`}>
      <h2 className="gpanel-title">{icon}<span>{title}</span></h2>
      {children}
    </section>
  )
}

/** 인테리어 등급을 레벨처럼 보여 준다 */
export const levelOf = (i: Interior) => ({ low: 1, mid: 2, high: 3 })[i]

const DAY = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

export function GlassClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10_000)
    return () => clearInterval(t)
  }, [])
  const h = now.getHours()
  const hh = String(h % 12 || 12).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const date = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')} ${DAY[now.getDay()]}`
  const day = h >= 6 && h < 18
  return (
    <section className="gpanel gclock" aria-label="현재 시각">
      <div className="gclock-time num">{hh}:{mm}<small>{h < 12 ? 'AM' : 'PM'}</small></div>
      <div className="gclock-date">{date}</div>
      <span className={`gclock-sky ${day ? 'sun' : 'moon'}`} aria-hidden />
    </section>
  )
}

export type Spot = 'plaza' | 'hall' | CounterKey
const SPOT_NAME: Record<Spot, string> = { plaza: '정문 광장', hall: '창구 홀', investment: '투자 창구', savings: '저축 창구', installment: '적금 창구' }

/** 은행 지도: 아래 정문 광장 → 창구 홀(반원 창구 셋) → 맨 안쪽 금고. 지금 있는 곳이 빛난다. */
export function BankMap({ here, color }: { here: Spot; color?: Partial<Record<CounterKey, string>> }) {
  const on = (s: Spot) => (here === s ? 'on' : '')
  const desk = (k: CounterKey, x: number, y: number) => (
    <g className={`bm-desk ${on(k)}`} style={{ ['--c' as string]: color?.[k] ?? '#9fc2ff' }}>
      <path d={`M${x} ${y} l14 -8 l14 8 l-14 8 z`} />
      <path className="bm-side" d={`M${x} ${y} l14 8 v5 l-14 -8 z`} />
      <path className="bm-side2" d={`M${x + 28} ${y} l-14 8 v5 l14 -8 z`} />
    </g>
  )
  return (
    <div className="bmap">
      <div className="bmap-text">
        <span>현재 위치</span>
        <b>{SPOT_NAME[here]}</b>
      </div>
      <svg viewBox="0 0 150 100" className="bmap-svg" role="img" aria-label={`은행 지도, 현재 위치 ${SPOT_NAME[here]}`}>
        {/* 홀 바닥 */}
        <path className={`bm-floor ${here === 'plaza' ? '' : 'on'}`} d="M75 8 L140 45 L75 82 L10 45 Z" />
        {/* 정문 광장 */}
        <path className={`bm-plaza ${on('plaza')}`} d="M75 70 L104 86 L75 100 L46 86 Z" />
        {/* 금고 */}
        <g className="bm-vault">
          <ellipse cx="75" cy="24" rx="11" ry="6" />
          <ellipse cx="75" cy="24" rx="5" ry="2.8" />
        </g>
        {desk('investment', 30, 44)}
        {desk('savings', 61, 36)}
        {desk('installment', 92, 44)}
        {here !== 'plaza' && here !== 'hall' ? null : <circle className="bm-me" cx="75" cy={here === 'plaza' ? 86 : 60} r="3.2" />}
      </svg>
    </div>
  )
}
