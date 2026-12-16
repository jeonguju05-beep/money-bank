import { useEffect, useState } from 'react'
import type { Kind, Line } from '../lib/api'
import Sheet from './Sheet'

function role(speaker: string) {
  if (speaker === '상황') return 'narr'
  if (speaker.endsWith('님')) return 'me'
  return 'them'
}

/** 은행원과의 대화. 한 줄씩 타이핑하듯 나타난다. 탭하면 바로 다음 줄. */
export default function Conversation({ lines, kind, onClose }: { lines: Line[]; kind: Kind; onClose: () => void }) {
  const [shown, setShown] = useState(1)
  const done = shown >= lines.length
  useEffect(() => {
    if (done) return
    const t = setTimeout(() => setShown((n) => n + 1), 900)
    return () => clearTimeout(t)
  }, [shown, done])

  return (
    <Sheet onClose={done ? onClose : undefined} label="은행 창구 대화">
      <div className="chat" onClick={() => !done && setShown((n) => n + 1)} aria-live="polite">
        {lines.slice(0, shown).map((l, i) => {
          const r = role(l.speaker)
          return (
            <div key={i} className={`bubble ${r} ${r === 'me' && kind === 'robbery' ? 'red' : ''}`}>
              {r === 'them' && <span className="who">{l.speaker}</span>}
              {l.text}
            </div>
          )
        })}
        {!done && <div className="typing" aria-hidden><i /><i /><i /></div>}
      </div>
      <button className={`btn block ${done ? 'dark' : 'ghost'}`} onClick={() => (done ? onClose() : setShown(lines.length))}>
        {done ? '확인' : '건너뛰기'}
      </button>
    </Sheet>
  )
}
