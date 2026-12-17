import { BarChart3, BellRing, BookOpen, ChevronRight, Landmark, LayoutGrid, Lock, MapPin, PiggyBank, Settings2, TrendingUp, Vault } from 'lucide-react'
import { Suspense, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Backdrop3D } from '../App'
import { BankMap, GlassClock, GlassPanel, levelOf } from '../components/GlassHud'
import { useBank } from '../bank'
import { api, post, type Bank, type CounterKey } from '../lib/api'
import { sleep, won, worthOf } from '../lib/format'
import { sound } from '../lib/sound'

const FIELDS: { key: CounterKey; label: string; hint: string; color: string }[] = [
  { key: 'investment', label: '투자', hint: '주식·펀드·코인', color: '#ff4fd8' },
  { key: 'savings', label: '저축', hint: '통장·현금', color: '#38bdf8' },
  { key: 'installment', label: '적금', hint: '만기까지 묶인 돈', color: '#ff3b5c' },
]

const digits = (v: string) => v.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '').slice(0, 13)
const fmt = (v: string) => (v ? Number(v).toLocaleString('ko-KR') : '')

/** 털린 돈을 손에 잡히는 것으로 바꿔 아쉬움이 들게 */
function worth(amount: number): string {
  const [name, count, unit] = worthOf(amount)
  return `${name} ${count}${unit} 값이었어요…`
}

const ICON = { investment: TrendingUp, savings: PiggyBank, installment: Lock } satisfies Record<CounterKey, unknown>
const TIER = { high: '고급 인테리어', mid: '중급 인테리어', low: '절전 모드' } as const

type Notice = { tag: string; text: string; tone: 'warn' | 'good' | 'info' }

/** 알림판: 이번 달 숫자에서 바로 뽑은 세 줄 */
function notices(bank: Bank): Notice[] {
  const { deposited, robbed, net } = bank.month
  const out: Notice[] = []
  if (robbed > 0) {
    const [n, c, u] = worthOf(robbed)
    out.push({ tag: '이번 달', text: `털린 돈 ${won(robbed)} · ${n} ${c}${u} 값`, tone: 'warn' })
  } else out.push({ tag: '이번 달', text: '아직 털린 돈이 없어요', tone: 'good' })
  if (net < 0) out.push({ tag: '경고', text: `들어온 돈보다 ${won(-net)} 더 털렸어요`, tone: 'warn' })
  if (deposited > 0) out.push({ tag: '입금', text: `이번 달 맡긴 돈 ${won(deposited)}`, tone: 'info' })
  if (bank.interior === 'low') out.push({ tag: '절전', text: '잔고가 낮아 은행 불이 어두워졌어요', tone: 'warn' })
  if (out.length < 2) out.push({ tag: '안내', text: '창구를 골라 입금하거나 지출을 기록하세요', tone: 'info' })
  return out.slice(0, 3)
}

/** 은행 입구. 처음엔 은행 이름과 지금 가진 돈(창구별 잔액)을 정하고, 이후엔 바로 입장한다. */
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

  /** 금고 문을 열고 홀로. 창구를 골랐으면 홀에서 바로 그 창구로 걸어간다. */
  async function enter(counter?: CounterKey) {
    setWarp(true)
    sound.open()
    await sleep(1400)
    navigate('/hall', counter ? { state: { counter } } : undefined)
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
      ) : bank && (
        <div className="gh">
          <div className="gh-chip">
            <span className="gh-avatar" aria-hidden><Landmark size={22} /></span>
            <div>
              <div className="gh-chip-name"><b>{saved} 은행</b><span className="gh-lv">LV.{levelOf(bank.interior)}</span></div>
              <small>{TIER[bank.interior]}</small>
            </div>
          </div>
          <div className="gh-tools">
            <button className="gh-tool" onClick={() => setSetup(true)} title="은행 이름·시작 잔액 수정"><Settings2 size={16} /><span>설정</span></button>
            <Link className="gh-tool" to="/history"><BookOpen size={16} /><span>가계부</span></Link>
          </div>

          <div className="gh-welcome">
            {escaped ? (
              <div className="escaped gpanel" role="status">
                <b>금고가 털렸어요</b>
                <p className="lost-amt num">−{won(escaped.amount)}</p>
                <p>{escaped.counter}에서 빠져나간 돈은 다시 돌아오지 않아요.</p>
                <p className="lost-worth">{worth(escaped.amount)}</p>
                {!!escaped.month && <p className="lost-month">이번 달 털린 돈 <strong className="num">{won(escaped.month)}</strong></p>}
              </div>
            ) : (
              <>
                <span className="gh-eyebrow">어서 오세요!</span>
                <h1>오늘 내 금고는 안전할까요?</h1>
                <p>은행에 들어가 이번 달 돈의 흐름을 확인하세요.</p>
              </>
            )}
          </div>

          <aside className="gh-left">
            <GlassPanel title="TODAY'S VAULT" icon={<Vault size={18} />} className="p-vault">
              <div className="gv-total">
                <span>{escaped ? '남은 자산' : '총 자산'}</span>
                <b className={`num ${bank.total_balance < 0 ? 'neg' : ''}`}>{won(bank.total_balance)}</b>
              </div>
              <ul className="gv-rows">
                {bank.counters.map((c) => (
                  <li key={c.key} style={{ ['--c' as string]: FIELDS.find((f) => f.key === c.key)?.color }}>
                    <i />{c.name}<b className={`num ${c.balance < 0 ? 'neg' : ''}`}>{won(c.balance)}</b>
                  </li>
                ))}
              </ul>
            </GlassPanel>
            <GlassPanel title="NOTICE" icon={<BellRing size={18} />} className="p-notice">
              <ul className="gn-list">
                {notices(bank).map((n) => (
                  <li key={n.tag}><b className={`t-${n.tone}`}>[{n.tag}]</b> {n.text}</li>
                ))}
              </ul>
              <Link to="/report" className="gn-more">더보기 <ChevronRight size={14} /></Link>
            </GlassPanel>
          </aside>

          <aside className="gh-right">
            <GlassClock />
            <GlassPanel title="MY COUNTERS" icon={<LayoutGrid size={18} />}>
              <div className="gc-grid">
                {FIELDS.map((f) => {
                  const Icon = ICON[f.key]
                  return (
                    <button key={f.key} className="gc-item" style={{ ['--c' as string]: f.color }} onClick={() => void enter(f.key)} disabled={warp}>
                      <Icon size={20} /><span>{f.label}</span>
                    </button>
                  )
                })}
                <Link className="gc-item" to="/history"><BookOpen size={20} /><span>가계부</span></Link>
                <Link className="gc-item" to="/report"><BarChart3 size={20} /><span>통계</span></Link>
                <button className="gc-item" onClick={() => setSetup(true)}><Settings2 size={20} /><span>설정</span></button>
              </div>
            </GlassPanel>
            <GlassPanel title="BANK MAP" icon={<MapPin size={18} />}>
              <BankMap here="plaza" color={Object.fromEntries(FIELDS.map((f) => [f.key, f.color]))} />
            </GlassPanel>
          </aside>

          <div className="gh-cta">
            <p className="form-msg err" role="alert">{error}</p>
            <button className="g-btn primary gh-start" onClick={() => void enter()} disabled={warp}>
              {escaped ? '이번엔 금고를 지키러 가기' : '입장하기'}<ChevronRight size={22} />
            </button>
            <button className="gh-sub" onClick={() => setSetup(true)}><Settings2 size={15} />은행 이름·시작 잔액 설정</button>
          </div>
        </div>
      )}
      {warp && <div className="warp-flash" />}
      {escaped && <div className="arrive-flash" />}
    </div>
  )
}
