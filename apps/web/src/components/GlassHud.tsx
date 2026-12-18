import { useEffect, useState, type ReactNode } from 'react'
import type { Interior } from '../lib/api'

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
