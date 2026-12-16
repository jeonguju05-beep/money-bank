import { useCallback, useEffect, useRef, useState } from 'react'
import { sleep } from '../lib/format'
import { sound } from '../lib/sound'

const HP = 10
const TAUNTS = [
  '…간지럽군.', '그게 다냐?', '모기가 물었나?', '이 금고는 만기까지 안 열린다.', '적금은 기다리는 사람의 것이다.',
  '크흠… 조금 따끔하군.', '그만둬…! 이자가 날아간다…!', '헉… 헉… 아직이다…', '이렇게까지… 해야 하나…', '크아아아악!!!',
]
// 금고 문 위에 하나씩 늘어나는 금
const CRACKS = [
  'M130 130 L168 104 L182 112', 'M130 130 L98 96 L86 100', 'M130 130 L160 166 L176 168', 'M130 130 L92 160 L80 176',
  'M168 104 L196 92', 'M98 96 L92 70', 'M160 166 L170 196', 'M92 160 L64 166', 'M130 130 L134 82 L148 66', 'M130 130 L124 184 L110 204',
]

/** 적금 털기: 잠금장치 10개를 모두 부숴야 열린다. 포기하면 기록하지 않는다. */
export default function VaultBreaker({ teller, onDone }: { teller: string; onDone: (won: boolean) => void }) {
  const [hits, setHits] = useState(0)
  const [quote, setQuote] = useState('멈춰라. 만기 전엔 아무도 못 지나간다.')
  const [shaking, setShaking] = useState(false)
  const lock = useRef(false)
  const broken = hits >= HP

  const hit = useCallback(async () => {
    if (lock.current || broken) return
    lock.current = true
    sound.hit()
    setShaking(true)
    const n = hits + 1
    setHits(n)
    setQuote(TAUNTS[n - 1])
    await sleep(220)
    setShaking(false)
    lock.current = false
    if (n >= HP) {
      sound.open()
      await sleep(1100)
      onDone(true)
    }
  }, [hits, broken, onDone])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); void hit() }
      if (e.code === 'Escape') onDone(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [hit, onDone])

  return (
    <div className="breaker" role="dialog" aria-modal="true" aria-label="적금 금고 부수기">
      <h2>적금 금고</h2>
      <p className="sub">금고를 눌러 잠금장치를 부수세요 · 스페이스바도 돼요</p>
      <div className={`lock ${shaking ? 'hit' : ''} ${hits >= 7 ? 'rage' : ''} ${broken ? 'broken' : ''}`} onClick={() => void hit()} role="button" aria-label={`금고 내리치기, ${HP - hits}개 남음`}>
        <svg viewBox="0 0 260 260">
          <defs>
            <radialGradient id="steel" cx="35%" cy="30%"><stop offset="0" stopColor="#4a5361" /><stop offset=".65" stopColor="#1f252e" /><stop offset="1" stopColor="#12161c" /></radialGradient>
            <radialGradient id="gold" cx="50%" cy="50%"><stop offset="0" stopColor="#fff6d6" /><stop offset=".5" stopColor="#ffd36b" /><stop offset="1" stopColor="#c9a24a" /></radialGradient>
          </defs>
          <circle cx="130" cy="130" r="118" fill="url(#gold)" />
          <g className="door">
            <circle cx="130" cy="130" r="120" fill="url(#steel)" />
            <circle cx="130" cy="130" r="84" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="2" />
            {Array.from({ length: HP }, (_, i) => {
              const a = (i / HP) * Math.PI * 2 - Math.PI / 2
              const gone = i < hits
              return <circle key={i} cx={130 + Math.cos(a) * 102} cy={130 + Math.sin(a) * 102} r="9" fill={gone ? '#f04452' : '#aab3bf'} opacity={gone ? 0.35 : 1} />
            })}
            {CRACKS.slice(0, hits).map((d, i) => <path key={i} d={d} stroke="#f4f6f8" strokeWidth="2.5" fill="none" strokeLinecap="round" opacity=".85" />)}
            <circle className="core" cx="130" cy="130" r="30" fill="#6b4eff" />
            <rect x="120" y="124" width="20" height="16" rx="3" fill="#fff" />
            <path d="M123 124 v-6 a7 7 0 0 1 14 0 v6" stroke="#fff" strokeWidth="4" fill="none" />
          </g>
        </svg>
      </div>
      <div className="hp" aria-hidden>{Array.from({ length: HP }, (_, i) => <i key={i} className={i < hits ? 'gone' : ''} />)}</div>
      <p className="quote" key={quote}><small>{teller} · 금고지기</small>{broken ? '(무릎을 꿇는다) …열렸다.' : quote}</p>
      <div className="actions">
        <button className="btn ghost" onClick={() => onDone(false)} disabled={broken}>포기하기</button>
        <button className="btn red" onClick={() => void hit()} disabled={broken}>내리치기 ({HP - hits})</button>
      </div>
    </div>
  )
}
