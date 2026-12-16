import { Settings2 } from 'lucide-react'
import { Suspense, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Backdrop3D } from '../App'
import { useBank } from '../bank'
import { api, post, type Bank, type CounterKey } from '../lib/api'
import { sleep, won } from '../lib/format'
import { sound } from '../lib/sound'

const FIELDS: { key: CounterKey; label: string; hint: string; color: string }[] = [
  { key: 'investment', label: '투자', hint: '주식·펀드·코인', color: '#ff4fd8' },
  { key: 'savings', label: '저축', hint: '통장·현금', color: '#38bdf8' },
  { key: 'installment', label: '적금', hint: '만기까지 묶인 돈', color: '#ff3b5c' },
]

const digits = (v: string) => v.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '').slice(0, 13)
const fmt = (v: string) => (v ? Number(v).toLocaleString('ko-KR') : '')

/** 은행 입구. 처음엔 은행 이름과 지금 가진 돈(창구별 잔액)을 정하고, 이후엔 바로 입장한다. */
/** 털린 돈을 손에 잡히는 것으로 바꿔 아쉬움이 들게 */
function worth(amount: number): string {
  const items: [number, string, string][] = [
    [1_000_000, '한 달 월세', '번'], [300_000, '제주도 왕복 항공권', '장'], [20_000, '치킨', '마리'], [4_500, '아메리카노', '잔'],
  ]
  const [price, name, unit] = items.find(([p]) => amount >= p) ?? items[items.length - 1]
  const n = amount / price
  const count = n >= 10 ? Math.round(n).toLocaleString('ko-KR') : (Math.round(n * 10) / 10).toString()
  return `${name} ${count}${unit} 값이었어요…`
}

export default function Entrance() {
  const { bank, setBank } = useBank()
  const navigate = useNavigate()
  const location = useLocation()
  // 은행을 털고 막 빠져나온 경우: 홀에서 넘겨준 탈취 내역
  const escaped = (location.state as { escaped?: { amount: number; counter: string; item: string; total: number; month?: number } } | null)?.escaped
  const saved = bank?.owner_name ?? ''
  const [setup, setSetup] = useState(!saved)
  const [name, setName] = useState(saved)
  const [amounts, setAmounts] = useState<Record<CounterKey, string>>(() => ({
    investment: String(bank?.opening?.investment || ''),
    savings: String(bank?.opening?.savings || ''),
    installment: String(bank?.opening?.installment || ''),
  }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [warp, setWarp] = useState(false)
  const openingTotal = FIELDS.reduce((s, f) => s + Number(amounts[f.key] || 0), 0)

  async function enter() {
    setWarp(true)
    sound.open()
    await sleep(1400)
    navigate('/hall')
  }

  async function openBank(e?: FormEvent) {
    e?.preventDefault()
    if (!name.trim()) return setError('은행 이름부터 지어주세요.')
    setBusy(true)
    try {
      await post('/setup', {
        name,
        balances: Object.fromEntries(FIELDS.map((f) => [f.key, Number(amounts[f.key] || 0)])),
      })
      setBank(await api<Bank>('/bank'))
      setError('')
      setSetup(false)
      await enter()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`entrance ${warp ? 'warping' : ''} ${escaped ? 'arrived' : ''}`}>
      <Suspense fallback={<div className="backdrop-fallback" />}><Backdrop3D tier={bank?.interior} name={bank?.owner_name} warp={warp} /></Suspense>

      {setup ? (
        <form className="entrance-card setup" onSubmit={openBank}>
          <span className="eyebrow-label">{saved ? '은행 설정' : '은행 개점'}</span>
          <div className="bank-name">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="이름" maxLength={20} aria-label="은행 이름" autoFocus={!saved}
              style={{ width: `${Math.max(2, [...name].length) + 0.3}em` }} />
            <span>은행</span>
          </div>
          <p className="tagline">지금 갖고 있는 돈을 창구별로 맡겨 주세요. 없으면 비워 두면 됩니다.</p>
          <div className="opening">
            {FIELDS.map((f) => (
              <label key={f.key} className="opening-row" style={{ ['--c' as string]: f.color }}>
                <span className="opening-label"><i />{f.label}<small>{f.hint}</small></span>
                <span className="opening-input">
                  <input inputMode="numeric" placeholder="0" value={fmt(amounts[f.key])} aria-label={`${f.label} 잔액`}
                    onChange={(e) => setAmounts((a) => ({ ...a, [f.key]: digits(e.target.value) }))} />
                  <span>원</span>
                </span>
              </label>
            ))}
          </div>
          <div className="opening-total"><span>시작 자산</span><b className="num">{won(openingTotal)}</b></div>
          <p className="form-msg err" role="alert">{error}</p>
          <button className="g-btn primary wide" disabled={busy || warp || !name.trim()}>
            {busy ? '여는 중…' : saved ? '저장하고 입장' : '이 은행 열기'}
          </button>
          {saved && <button type="button" className="link-btn" onClick={() => setSetup(false)}>취소</button>}
        </form>
      ) : (
        <div className="entrance-card">
          <button className="icon-btn card-corner" onClick={() => setSetup(true)} aria-label="은행 설정" title="은행 이름·시작 잔액 수정"><Settings2 size={18} /></button>
          <span className="eyebrow-label">MONEY BANK</span>
          {escaped && (
            <div className="escaped" role="status">
              <b>금고가 털렸어요</b>
              <p className="lost-amt num">−{won(escaped.amount)}</p>
              <p>{escaped.counter}에서 빠져나간 돈은 다시 돌아오지 않아요.</p>
              <p className="lost-worth">{worth(escaped.amount)}</p>
              {!!escaped.month && <p className="lost-month">이번 달 털린 돈 <strong className="num">{won(escaped.month)}</strong></p>}
            </div>
          )}
          <div className="bank-name"><b>{saved}</b><span>은행</span></div>
          <p className="tagline">{escaped ? '남은 자산' : '총 자산'} <b className="num">{won(bank?.total_balance ?? 0)}</b></p>
          <p className="form-msg err" role="alert">{error}</p>
          <button className="g-btn primary wide" onClick={() => void enter()} disabled={warp}>{escaped ? '이번엔 금고를 지키러 가기' : '금고 문 열고 입장'}</button>
          <Link to="/history" className="link-btn">가계부 바로 보기</Link>
        </div>
      )}
      {warp && <div className="warp-flash" />}
      {escaped && <div className="arrive-flash" />}
    </div>
  )
}
