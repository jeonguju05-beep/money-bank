import { ChevronLeft, ChevronRight, Lock, PiggyBank, Trash2, TrendingUp } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Loading } from '../App'
import { useBank } from '../bank'
import { api, type CounterKey, type History as H, type HistoryRow } from '../lib/api'
import { signedWon, won } from '../lib/format'

const ICON = { investment: TrendingUp, savings: PiggyBank, installment: Lock } satisfies Record<CounterKey, unknown>
const DOW = ['일', '월', '화', '수', '목', '금', '토']

function dayLabel(iso: string) {
  const d = new Date(`${iso}T00:00:00`)
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일`
}

export default function History() {
  const [params, setParams] = useSearchParams()
  const month = params.get('month') ?? ''
  const { reload } = useBank()
  const [data, setData] = useState<H | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api<H>(`/history${month ? `?month=${month}` : ''}`).then(setData).catch((e: Error) => setError(e.message))
  }, [month])
  useEffect(load, [load])

  async function remove(row: HistoryRow) {
    if (!confirm(`${row.item || row.category} ${won(row.amount)} 기록을 지울까요?`)) return
    await api(`/transactions/${row.id}`, { method: 'DELETE' })
    load()
    void reload()
  }

  if (error) return <main className="page"><p className="empty">{error}</p></main>
  if (!data) return <Loading />
  const maxCat = data.robbed_by_cat[0]?.[1] ?? 0
  const days = data.rows.reduce<Record<string, HistoryRow[]>>((acc, r) => ((acc[r.occurred_on] ??= []).push(r), acc), {})

  return (
    <main className="page">
      <div className="month-nav">
        <button className="icon-btn" aria-label="이전 달" onClick={() => setParams({ month: data.prev })}><ChevronLeft /></button>
        <h1>{data.label}</h1>
        <button className="icon-btn" aria-label="다음 달" disabled={!data.next} style={{ opacity: data.next ? 1 : 0.25 }} onClick={() => data.next && setParams({ month: data.next })}><ChevronRight /></button>
      </div>

      <div className="stats">
        <div className="stat"><span>입금</span><b className="num plus">{won(data.totals.deposited)}</b></div>
        <div className="stat"><span>털림</span><b className="num minus">{won(data.totals.robbed)}</b></div>
        <div className="stat"><span>남은 돈</span><b className={`num ${data.totals.net < 0 ? 'minus' : ''}`}>{signedWon(data.totals.net)}</b></div>
      </div>

      <h2 className="section-title">어디에 털렸나</h2>
      <section className="card">
        {data.robbed_by_cat.length === 0 ? <p className="empty">이번 달은 한 번도 안 털렸어요 👏</p> : (
          <ul className="catbars">
            {data.robbed_by_cat.map(([cat, amt]) => (
              <li key={cat}>
                <span>{cat}</span>
                <span className="track"><i style={{ width: `${(amt / maxCat) * 100}%` }} /></span>
                <span className="amt num">{won(amt)}<small>{Math.round((amt / data.totals.robbed) * 100)}%</small></span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <h2 className="section-title">내역</h2>
      <section className="card">
        {data.rows.length === 0 ? <p className="empty">기록이 없어요.</p> : Object.entries(days).map(([day, rows]) => (
          <div key={day}>
            <div className="tx-day">{dayLabel(day)}</div>
            {rows.map((r) => {
              const Icon = ICON[r.counter_key]
              const dep = r.kind === 'deposit'
              return (
                <div className="tx" key={r.id}>
                  <div className="ic" style={{ background: dep ? '#e8f3ff' : '#ffeeee', color: dep ? '#3182f6' : '#f04452' }}><Icon size={18} /></div>
                  <div className="body"><b>{r.item || r.category}</b><span>{r.counter_name} · {r.category}</span></div>
                  <div className={`amt num ${dep ? 'plus' : 'minus'}`}>{signedWon(dep ? r.amount : -r.amount)}</div>
                  <button className="icon-btn del" aria-label="기록 지우기" onClick={() => void remove(r)}><Trash2 size={16} /></button>
                </div>
              )
            })}
          </div>
        ))}
      </section>
    </main>
  )
}
