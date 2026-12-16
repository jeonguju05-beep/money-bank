import { Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { api, post, type Portfolio, type StockHit } from '../lib/api'
import { won } from '../lib/format'
import Sheet from './Sheet'

const pct = (v: number | null | undefined) => (v == null ? '—' : `${v > 0 ? '▲' : v < 0 ? '▼' : ''} ${Math.abs(v).toFixed(2)}%`)
const tone = (v: number | null | undefined) => (v == null || v === 0 ? '' : v > 0 ? 'up' : 'down')
const money = (v: number | null, cur: 'KRW' | 'USD') => (v == null ? '—' : cur === 'USD' ? `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : won(Math.round(v)))

/** 투자 창구: 내가 실제로 가진 주식을 등록하면 네이버 증권 시세로 평가한다 */
export default function PortfolioSheet({ initial, onClose, onChange }: { initial: Portfolio | null; onClose: () => void; onChange: (p: Portfolio) => void }) {
  const [p, setP] = useState<Portfolio | null>(initial)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<StockHit[]>([])
  const [pick, setPick] = useState<StockHit | null>(null)
  const [qty, setQty] = useState('')
  const [avg, setAvg] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const apply = (next: Portfolio) => { setP(next); onChange(next) }

  // 열려 있는 동안 30초마다 시세 새로고침
  useEffect(() => {
    const load = () => api<Portfolio>('/portfolio').then(apply).catch((e: Error) => setError(e.message))
    void load()
    const t = setInterval(load, 30_000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 종목 검색 (입력 멈추고 0.3초 뒤)
  useEffect(() => {
    if (!q.trim() || pick) { setHits([]); return }
    const t = setTimeout(() => {
      api<{ items: StockHit[] }>(`/stocks/search?q=${encodeURIComponent(q.trim())}`).then((r) => setHits(r.items)).catch((e: Error) => setError(e.message))
    }, 300)
    return () => clearTimeout(t)
  }, [q, pick])

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!pick) return setError('종목을 먼저 골라주세요.')
    const n = Number(qty)
    if (!(n > 0)) return setError('보유 수량을 입력해주세요.')
    setBusy(true)
    setError('')
    try {
      apply(await post<Portfolio>('/portfolio', { code: pick.code, name: pick.name, nation: pick.nation, quantity: n, avg_price: Number(avg) || 0 }))
      setPick(null); setQ(''); setQty(''); setAvg('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(id: number, name: string) {
    if (!confirm(`${name}을(를) 목록에서 뺄까요?`)) return
    try { apply(await api<Portfolio>(`/portfolio/${id}`, { method: 'DELETE' })) } catch (e) { setError((e as Error).message) }
  }

  const has = !!p?.holdings.length
  const usd = pick?.nation === 'USA'
  return (
    <Sheet onClose={onClose} label="내 주식">
      <h2>내 주식</h2>
      <div className="pf-summary">
        <div><span>평가액</span><b className="num">{won(p?.total_value ?? 0)}</b></div>
        <div><span>평가손익</span><b className={`num ${tone(p?.total_pl)}`}>{(p?.total_pl ?? 0) > 0 ? '+' : ''}{won(p?.total_pl ?? 0)} <small>{has ? pct(p?.total_pl_pct) : ''}</small></b></div>
        <div><span>오늘</span><b className={`num ${tone(p?.day_change_pct)}`}>{has ? pct(p?.day_change_pct) : '—'}</b></div>
      </div>
      <p className="pf-note">오늘 내 주식이 오르면 투자봇이 빨간 웃는 가면을, 내리면 파란 우는 가면을 써요.{p?.usdkrw ? ` · 환율 ${p.usdkrw.toLocaleString()}원` : ''}</p>

      {has && (
        <ul className="pf-list">
          {p!.holdings.map((h) => (
            <li key={h.id}>
              <div className="pf-name"><b>{h.name}</b><span>{h.code} · {h.quantity.toLocaleString()}주 · 평단 {money(h.avg_price, h.currency)}</span></div>
              <div className="pf-price"><b className="num">{money(h.price, h.currency)}</b><span className={tone(h.change_pct)}>{pct(h.change_pct)}</span></div>
              <div className="pf-value"><b className="num">{won(h.value_krw)}</b><span className={tone(h.pl_krw)}>{h.pl_krw == null ? '시세 없음' : `${h.pl_krw > 0 ? '+' : ''}${won(h.pl_krw)}`}</span></div>
              <button className="icon-btn" aria-label={`${h.name} 삭제`} onClick={() => void remove(h.id, h.name)}><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="pf-add">
        <label className="eyebrow" htmlFor="pf-q">종목 추가</label>
        {pick ? (
          <div className="pf-picked">
            <b>{pick.name}</b><span>{pick.market} · {pick.symbol}</span>
            <button type="button" className="chip" onClick={() => { setPick(null); setQ('') }}>바꾸기</button>
          </div>
        ) : (
          <div className="pf-search">
            <Search size={16} />
            <input id="pf-q" className="input" placeholder="종목 이름이나 코드 (예: 삼성전자, AAPL)" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
          </div>
        )}
        {!pick && hits.length > 0 && (
          <ul className="pf-hits">
            {hits.map((h) => (
              <li key={h.code}><button type="button" onClick={() => { setPick(h); setHits([]) }}><b>{h.name}</b><span>{h.market} · {h.symbol}</span></button></li>
            ))}
          </ul>
        )}
        {pick && (
          <div className="pf-row">
            <div className="field"><label htmlFor="pf-qty">보유 수량 (주)</label><input id="pf-qty" className="input" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d.]/g, ''))} autoFocus /></div>
            <div className="field"><label htmlFor="pf-avg">평균 단가 ({usd ? '달러' : '원'})</label><input id="pf-avg" className="input" inputMode="decimal" value={avg} onChange={(e) => setAvg(e.target.value.replace(/[^\d.]/g, ''))} /></div>
          </div>
        )}
        <p className="form-msg err" role="alert">{error}</p>
        <button className="btn block" disabled={busy || !pick}><Plus size={16} /> 내 주식에 추가</button>
      </form>
      <p className="pf-note">시세: 네이버 증권 (지연될 수 있어요). 증권사 계좌를 연결하는 게 아니라, 가진 종목을 직접 등록하는 방식이에요.</p>
    </Sheet>
  )
}
