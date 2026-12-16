import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Loading } from '../App'
import { api, type Report as R, type SeriesRow } from '../lib/api'
import { signedWon, won } from '../lib/format'

function Change({ row }: { row: SeriesRow }) {
  if (row.robbed_change == null) return <span className="muted">—</span>
  if (row.robbed_change === 0) return <span className="muted">변화 없음</span>
  const more = row.robbed_change > 0
  return (
    <span className={more ? 'minus' : 'plus'}>
      {more ? '▲' : '▼'} {won(Math.abs(row.robbed_change))}{row.robbed_change_pct != null && ` (${Math.abs(row.robbed_change_pct)}%)`}
    </span>
  )
}

/** 입금(파랑) vs 털림(빨강) 막대. 마우스를 올리거나 탭/포커스하면 금액이 보인다. */
function Bars({ rows, label }: { rows: SeriesRow[]; label: (r: SeriesRow) => string }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.deposited, r.robbed]))
  const h = (v: number) => `${v ? Math.max(2, (v / max) * 100) : 0}%`
  return (
    <>
      <div className="legend"><span><i style={{ background: 'var(--blue)' }} />입금</span><span><i style={{ background: 'var(--red)' }} />털림</span></div>
      <div className="chart" role="img" aria-label="입금과 털린 돈 비교 막대그래프. 아래 표에 같은 값이 있어요.">
        {rows.map((r) => (
          <div className="col" key={label(r)} tabIndex={0}>
            <div className="pair"><i className="d" style={{ height: h(r.deposited) }} /><i className="r" style={{ height: h(r.robbed) }} /></div>
            <span className="xl">{label(r)}</span>
            <span className="tip">
              <b>{label(r)}</b>
              <span><i style={{ background: 'var(--blue)' }} />입금 {won(r.deposited)}</span>
              <span><i style={{ background: 'var(--red)' }} />털림 {won(r.robbed)}</span>
            </span>
          </div>
        ))}
      </div>
    </>
  )
}

function Table({ rows, label, head }: { rows: SeriesRow[]; label: (r: SeriesRow) => string; head: string }) {
  return (
    <div className="table-wrap">
      <table className="t">
        <thead><tr><th>{head}</th><th className="r">입금</th><th className="r">털림</th><th className="r">남은 돈</th><th className="r">털림 증감</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={label(r)}>
              <td>{label(r)}</td>
              <td className="r num">{won(r.deposited)}</td>
              <td className="r num">{won(r.robbed)}</td>
              <td className={`r num ${r.net < 0 ? 'minus' : ''}`}>{signedWon(r.net)}</td>
              <td className="r num"><Change row={r} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Report() {
  const [params, setParams] = useSearchParams()
  const year = params.get('year') ?? ''
  const [data, setData] = useState<R | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<R>(`/report${year ? `?year=${year}` : ''}`).then(setData).catch((e: Error) => setError(e.message))
  }, [year])

  if (error) return <main className="page wide"><p className="empty">{error}</p></main>
  if (!data) return <Loading />
  const monthLabel = (r: SeriesRow) => `${r.month}월`
  const yearLabel = (r: SeriesRow) => `${r.year}`
  const yearRobbed = data.months.reduce((s, r) => s + r.robbed, 0)

  return (
    <main className="page wide">
      <div className="month-nav">
        <button className="icon-btn" aria-label="이전 해" onClick={() => setParams({ year: String(data.year - 1) })}><ChevronLeft /></button>
        <h1>{data.year}년 비교</h1>
        <button className="icon-btn" aria-label="다음 해" disabled={data.year >= data.this_year} style={{ opacity: data.year < data.this_year ? 1 : 0.25 }} onClick={() => setParams({ year: String(data.year + 1) })}><ChevronRight /></button>
      </div>

      <div className="stats">
        {data.counters.map((c) => (
          <div className="stat" key={c.key}><span>{c.name} 털림</span><b className="num minus">{won(c.robbed)}</b></div>
        ))}
      </div>

      <h2 className="section-title">달마다 <span className="muted" style={{ fontSize: 15, fontWeight: 600 }}>올해 털린 돈 {won(yearRobbed)}</span></h2>
      <section className="card">
        <Bars rows={data.months} label={monthLabel} />
        <Table rows={data.months} label={monthLabel} head="월" />
      </section>

      <h2 className="section-title">해마다</h2>
      <section className="card">
        <Bars rows={data.years} label={yearLabel} />
        <Table rows={data.years} label={yearLabel} head="연도" />
      </section>
    </main>
  )
}
