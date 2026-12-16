import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useBank } from '../bank'
import { post } from '../lib/api'
import { sleep } from '../lib/format'
import { sound } from '../lib/sound'

export default function Entrance() {
  const { bank, setBank } = useBank()
  const navigate = useNavigate()
  const saved = bank?.owner_name ?? ''
  const [name, setName] = useState(saved)
  const [error, setError] = useState('')
  const [opening, setOpening] = useState(false)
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
    if (dirty && !(await save())) return
    if (!name.trim()) return setError('은행 이름부터 지어주세요.')
    setOpening(true)
    sound.open()
    await sleep(1500)
    navigate('/hall')
  }

  return (
    <div className="center-screen">
      <div className="entrance">
        <div className="eyebrow">MONEY BANK</div>
        <form className="bank-name" onSubmit={save}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="이름" maxLength={20} aria-label="내 이름" style={{ width: `${Math.max(2, [...name].length) + 0.3}em` }} />
          <span>은행</span>
        </form>
        <p className="tagline">숫자로 흘러가는 돈, 이제 <b>은행을 털어야만</b> 쓸 수 있어요.</p>
        <button className={`vault ${opening ? 'open' : ''}`} onClick={() => void enter()} aria-label="금고 문 열고 입장하기" type="button">
          <span className="vault-glow" />
          <span className="vault-door">
            <span className="vault-ring" />
            <span className="vault-wheel"><i /><i /><i /><b /></span>
          </span>
        </button>
        <p className="form-msg err" role="alert">{error}</p>
        <button className="btn dark block" onClick={() => void enter()} disabled={opening || !name.trim()}>
          {saved ? '입장하기' : '이 이름으로 은행 열기'}
        </button>
        {saved && <p style={{ marginTop: 16 }}><Link to="/history" className="link-btn">가계부 바로 보기</Link></p>}
      </div>
    </div>
  )
}
