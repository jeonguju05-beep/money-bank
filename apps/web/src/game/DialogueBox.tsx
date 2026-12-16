import { useEffect, useState } from 'react'
import type { Line } from '../lib/api'
import { sound } from '../lib/sound'

/** 게임식 대사창: 한 글자씩 출력, 클릭(또는 스페이스/엔터)으로 넘김. */
export default function DialogueBox({ lines, onDone }: { lines: Line[]; onDone: () => void }) {
  const [i, setI] = useState(0)
  const [n, setN] = useState(0)
  const line = lines[i]
  const full = n >= line.text.length

  useEffect(() => {
    if (full) return
    const t = setTimeout(() => {
      setN((v) => v + 1)
      if (n % 3 === 0) sound.blip()
    }, 22)
    return () => clearTimeout(t)
  }, [n, full])

  function next() {
    if (!full) return setN(line.text.length)
    if (i + 1 >= lines.length) return onDone()
    setI(i + 1)
    setN(0)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); next() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const narr = line.speaker === '상황'
  const me = line.speaker.endsWith('님')
  return (
    <button className={`dialogue ${narr ? 'narr' : me ? 'me' : 'bot'}`} onClick={next} aria-live="polite">
      {!narr && <span className="speaker">{line.speaker}</span>}
      <span className="text">{line.text.slice(0, n)}<span className="caret" /></span>
      <span className="progress">{i + 1} / {lines.length} {full && <b>▼</b>}</span>
    </button>
  )
}
