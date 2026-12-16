import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useBank } from '../bank'
import { RobotDefs, PoliceDrone } from '../game/Robots'
import { post } from '../lib/api'
import { sleep } from '../lib/format'
import { sound } from '../lib/sound'

/** 은행 입구: 홀로그램 간판에 이름을 새기고, 워프 포털로 입장. */
export default function Entrance() {
  const { bank, setBank } = useBank()
  const navigate = useNavigate()
  const saved = bank?.owner_name ?? ''
  const [name, setName] = useState(saved)
  const [error, setError] = useState('')
  const [warp, setWarp] = useState(false)
  const dirty = name.trim() !== saved

  async function save(e?: FormEvent) {
    e?.preventDefault()
    try {
      const { owner_name } = await post<{ owner_name: string }>('/owner', { name })
      setBank({ ...bank!, owner_name })
      setName(owner_name)
      setError('')
      return true
    } catch (err) {
      setError((err as Error).message)
      return false
    }
  }

  async function enter() {
    if (!name.trim()) return setError('은행 이름부터 새겨주세요.')
    if (dirty && !(await save())) return
    setWarp(true)
    sound.open()
    await sleep(1300)
    navigate('/hall')
  }

  return (
    <div className={`entrance ${warp ? 'warping' : ''}`}>
      <div className="sign">
        <div className="sign-eyebrow">VIRTUAL BANK · SECTOR 7</div>
        <form className="bank-name" onSubmit={save}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="이름" maxLength={20} aria-label="내 이름" style={{ width: `${Math.max(2, [...name].length) + 0.4}em` }} />
          <span>은행</span>
        </form>
        <p className="tagline">숫자로 흘러가는 돈. 이 은행에서 쓰려면 <b>직접 털어야</b> 한다.</p>
      </div>

      <button className="portal" onClick={() => void enter()} aria-label="포털로 입장하기" type="button">
        <svg viewBox="-200 -200 400 400">
          <RobotDefs />
          <defs>
            <radialGradient id="core"><stop offset="0" stopColor="#fff" /><stop offset=".3" stopColor="#f0abfc" /><stop offset=".7" stopColor="#7c3aed" stopOpacity=".6" /><stop offset="1" stopColor="#1e1b4b" stopOpacity="0" /></radialGradient>
          </defs>
          <circle r={150} fill="url(#core)" className="portal-core" />
          <circle r={170} fill="none" stroke="#c4b5fd" strokeWidth={2} strokeDasharray="2 10" className="ring r1" />
          <circle r={140} fill="none" stroke="#38bdf8" strokeWidth={6} strokeDasharray="60 22" filter="url(#glow)" className="ring r2" />
          <circle r={112} fill="none" stroke="#ff4fd8" strokeWidth={3} strokeDasharray="18 12" filter="url(#glow)" className="ring r3" />
          <polygon points="0,-70 61,-35 61,35 0,70 -61,35 -61,-35" fill="#0b0620" fillOpacity={0.7} stroke="#e9d5ff" strokeWidth={2} className="hex" />
          <text y={8} textAnchor="middle" className="portal-text">ENTER</text>
        </svg>
      </button>

      <svg className="guards" viewBox="0 0 600 120" aria-hidden>
        <RobotDefs />
        <g transform="translate(70 60) scale(.9)" className="patrol"><PoliceDrone /></g>
        <g transform="translate(530 60) scale(.9)" className="patrol p2"><PoliceDrone /></g>
      </svg>

      <p className="form-msg err" role="alert">{error}</p>
      <button className="g-btn cyan wide" onClick={() => void enter()} disabled={warp || !name.trim()}>
        {saved ? '포털 진입' : '이 이름으로 은행 개설'}
      </button>
      {saved && <Link to="/history" className="link-btn">가계부 바로 보기</Link>}
      {warp && <div className="warp-flash" />}
    </div>
  )
}
