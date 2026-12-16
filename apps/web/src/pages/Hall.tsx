import { Crown, Frown, Gem, Lock, PiggyBank, Smile, TrendingUp, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import Conversation from '../components/Conversation'
import TxSheet from '../components/TxSheet'
import VaultBreaker from '../components/VaultBreaker'
import { useBank } from '../bank'
import { api, post, type Counter, type CounterKey, type Kind, type Kospi, type TxIn, type TxOut } from '../lib/api'
import { signedWon, useCountUp, won } from '../lib/format'
import { sound } from '../lib/sound'

const LOOK: Record<CounterKey, { icon: LucideIcon; color: string; bg: string; role: string }> = {
  investment: { icon: TrendingUp, color: '#f04452', bg: '#ffeeee', role: '가면 쓴 투자 담당' },
  savings: { icon: PiggyBank, color: '#3182f6', bg: '#e8f3ff', role: '친절한 저축 담당' },
  installment: { icon: Lock, color: '#6b4eff', bg: '#f0edff', role: '금고지기 · 털려면 10번 내리쳐야 해요' },
}
const TIER = {
  high: { label: '고급 인테리어', icon: Crown, note: '대리석 바닥에 금빛 샹들리에. 잔고 5천만 원 이상' },
  mid: { label: '중급 인테리어', icon: Gem, note: '깔끔한 지점. 5천만 원을 넘기면 고급으로 리모델링돼요' },
  low: { label: '하급 인테리어', icon: null, note: '1천만 원을 모으면 중급 인테리어로 리모델링돼요' },
} as const

function useKospi() {
  const [k, setK] = useState<Kospi | null>(null)
  useEffect(() => {
    const load = () => api<Kospi>('/market/kospi').then(setK).catch(() => setK({ available: false }))
    void load()
    const t = setInterval(load, 60_000)
    return () => clearInterval(t)
  }, [])
  return k
}

function KospiLine({ k }: { k: Kospi | null }) {
  if (!k?.available) return <span>코스피 시세를 불러오지 못했어요 · 웃는 가면을 써요</span>
  const up = k.direction !== 'down'
  const Mask = up ? Smile : Frown
  return (
    <>
      <Mask size={16} color={up ? '#f04452' : '#3182f6'} strokeWidth={2.4} />
      <span>
        코스피 <b className="num kospi" style={{ color: up ? '#f04452' : '#3182f6' }}>{k.price?.toLocaleString('ko-KR', { maximumFractionDigits: 2 })} ({(k.change_pct ?? 0) > 0 ? '+' : ''}{k.change_pct}%)</b>
        {' · '}{up ? '빨간 웃는 가면' : '파란 우는 가면'}을 썼어요
      </span>
    </>
  )
}

function CounterCard({ c, kospi, onOpen, pulse }: { c: Counter; kospi: Kospi | null; onOpen: (k: Kind) => void; pulse: boolean }) {
  const look = LOOK[c.key]
  const Icon = look.icon
  const balance = useCountUp(c.balance)
  return (
    <section className={`card counter-card ${pulse ? 'pop' : ''}`} aria-label={c.name}>
      <div className="counter-head">
        <div className="counter-icon" style={{ background: look.bg, color: look.color }}><Icon size={24} strokeWidth={2.2} /></div>
        <div className="counter-title">
          <b>{c.name}</b>
          <span>{c.teller_name} · {look.role}</span>
        </div>
        <div className={`counter-balance num ${c.balance < 0 ? 'minus' : ''}`}>{won(balance)}</div>
      </div>
      {c.key === 'investment' && <div className="persona"><KospiLine k={kospi} /></div>}
      <div className="counter-actions">
        <button className="btn soft-blue" onClick={() => onOpen('deposit')}>입금</button>
        <button className="btn soft-red" onClick={() => onOpen('robbery')}>털기</button>
      </div>
    </section>
  )
}

export default function Hall() {
  const { bank, setBank } = useBank()
  const kospi = useKospi()
  const [form, setForm] = useState<{ counter: Counter; kind: Kind } | null>(null)
  const [vault, setVault] = useState<{ counter: Counter; payload: TxIn } | null>(null)
  const [talk, setTalk] = useState<TxOut | null>(null)
  const [fx, setFx] = useState<{ shake: boolean; flash: number; pulse: CounterKey | null }>({ shake: false, flash: 0, pulse: null })
  const total = useCountUp(bank?.total_balance ?? 0, 1200)
  if (!bank) return null

  const tier = TIER[bank.interior]
  const TierIcon = tier.icon

  async function send(counter: Counter, kind: Kind, payload: TxIn) {
    const out = await post<TxOut>(`/counters/${counter.key}/${kind}`, payload)
    setForm(null)
    setVault(null)
    setBank({
      ...bank!,
      counters: bank!.counters.map((c) => (c.key === counter.key ? { ...c, balance: out.balance } : c)),
      month: { deposited: out.month_deposited, robbed: out.month_robbed, net: out.month_deposited - out.month_robbed },
      total_balance: out.total_balance,
      interior: out.interior,
    })
    if (kind === 'robbery') {
      sound.alarm()
      setFx({ shake: true, flash: Date.now(), pulse: counter.key })
      setTimeout(() => setFx((f) => ({ ...f, shake: false })), 600)
    } else {
      sound.ding()
      setFx({ shake: false, flash: 0, pulse: counter.key })
    }
    setTimeout(() => setFx((f) => ({ ...f, pulse: null })), 700)
    setTalk(out)
  }

  async function submit(counter: Counter, kind: Kind, payload: TxIn) {
    if (kind === 'robbery' && counter.key === 'installment') {
      setForm(null)
      setVault({ counter, payload })
      return
    }
    await send(counter, kind, payload)
  }

  return (
    <main className={`page interior-${bank.interior} ${fx.shake ? 'shake' : ''}`}>
      {fx.flash > 0 && <div className="flash" key={fx.flash} onAnimationEnd={() => setFx((f) => ({ ...f, flash: 0 }))} />}

      <section className="card hero" aria-label="총 자산">
        <span className="tier">{TierIcon && <TierIcon size={13} />}{tier.label}</span>
        <div className="label">{bank.owner_name} 은행 금고 전체</div>
        <div className={`big num ${bank.total_balance < 0 ? 'minus' : ''}`}>{won(total)}</div>
        <div className="split">
          <div><span>이번 달 입금</span><b className="num plus">{signedWon(bank.month.deposited)}</b></div>
          <div><span>이번 달 털린 돈</span><b className="num minus">{signedWon(-bank.month.robbed)}</b></div>
        </div>
        <p className="note">{tier.note}</p>
      </section>

      <h2 className="section-title">창구</h2>
      {bank.counters.map((c) => (
        <CounterCard key={c.key} c={c} kospi={kospi} pulse={fx.pulse === c.key} onOpen={(kind) => setForm({ counter: c, kind })} />
      ))}

      {form && (
        <TxSheet
          counter={form.counter} initialKind={form.kind} categories={bank.categories} today={bank.today}
          onClose={() => setForm(null)} onSubmit={(kind, p) => submit(form.counter, kind, p)}
        />
      )}
      {vault && (
        <VaultBreaker
          teller={vault.counter.teller_name}
          onDone={(won_) => {
            if (!won_) return setVault(null)
            send(vault.counter, 'robbery', vault.payload).catch((e: Error) => { setVault(null); alert(e.message) })
          }}
        />
      )}
      {talk && <Conversation lines={talk.lines} kind={talk.kind} onClose={() => setTalk(null)} />}
    </main>
  )
}
