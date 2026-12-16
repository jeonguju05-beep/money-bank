import { Camera, ShieldAlert } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { api, type Counter, type Kind, type Receipt, type TxIn } from '../lib/api'
import { won } from '../lib/format'
import { droneCount } from '../three/layout'
import { shrinkImage } from '../lib/image'
import Sheet from './Sheet'

interface Props {
  counter: Counter
  initialKind: Kind
  categories: Record<Kind, string[]>
  fixed?: string[]
  today: string
  onClose: () => void
  onSubmit: (kind: Kind, payload: TxIn) => Promise<void>
}

const QUICK = [10_000, 50_000, 100_000, 1_000_000]

export default function TxSheet({ counter, initialKind, categories, fixed = [], today, onClose, onSubmit }: Props) {
  const [kind, setKind] = useState<Kind>(initialKind)
  const [amount, setAmount] = useState('')
  const [item, setItem] = useState('')
  const [category, setCategory] = useState(categories[initialKind][0])
  const [date, setDate] = useState(today)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [ocr, setOcr] = useState<{ state: 'busy' | 'ok' | 'err'; text: string } | null>(null)
  const value = Number(amount || 0)
  const robbing = kind === 'robbery'
  const bill = robbing && fixed.includes(category)
  const vault = robbing && !bill && counter.key === 'installment'

  function switchKind(k: Kind) {
    setKind(k)
    setCategory(categories[k][0])
  }

  async function readReceipt(file: File) {
    setOcr({ state: 'busy', text: '영수증 읽는 중… 처음엔 몇 초 걸려요' })
    try {
      const body = await shrinkImage(file)
      const r = await api<Receipt>('/ocr/receipt', { method: 'POST', body, headers: { 'Content-Type': 'image/jpeg' } })
      switchKind('robbery')
      const filled: string[] = []
      if (r.amount) { setAmount(String(r.amount)); filled.push('금액') }
      if (r.item) { setItem(r.item.slice(0, 50)); filled.push('항목') }
      if (r.occurred_on) { setDate(r.occurred_on); filled.push('날짜') }
      if (categories.robbery.includes(r.category)) setCategory(r.category)
      setOcr(filled.length ? { state: 'ok', text: `${filled.join('·')}을 채웠어요. 맞는지 확인해주세요.` } : { state: 'err', text: '글자를 찾지 못했어요. 직접 입력해주세요.' })
    } catch (e) {
      setOcr({ state: 'err', text: (e as Error).message })
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!(value > 0)) return setError('금액을 입력해주세요.')
    setBusy(true)
    setError('')
    try {
      await onSubmit(kind, { amount: value, category, item, occurred_on: date || null })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Sheet onClose={onClose} label={`${counter.name} 입출금`}>
      <form onSubmit={submit}>
        <h2>{counter.name}</h2>
        <div className="segment" role="tablist">
          <button type="button" role="tab" aria-selected={!robbing} className={!robbing ? 'on' : ''} onClick={() => switchKind('deposit')}>입금</button>
          <button type="button" role="tab" aria-selected={robbing} className={robbing ? 'on red' : ''} onClick={() => switchKind('robbery')}>털기 · 지출</button>
        </div>

        <label className="eyebrow" htmlFor="amount">{robbing ? '얼마를 털까요?' : '얼마를 넣을까요?'}</label>
        <div className={`amount-input ${robbing ? 'red' : ''}`}>
          <input
            id="amount" inputMode="numeric" autoComplete="off" placeholder="0" autoFocus
            value={value ? value.toLocaleString('ko-KR') : ''}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 13))}
          />
          <span>원</span>
        </div>
        <div className="chips">
          {QUICK.map((q) => (
            <button type="button" key={q} className="chip" onClick={() => setAmount(String(value + q))}>+{q >= 10_000 ? `${q / 10_000}만` : won(q)}</button>
          ))}
          {value > 0 && <button type="button" className="chip" onClick={() => setAmount('')}>지우기</button>}
        </div>

        <div className="ocr-row">
          <label className="ocr-btn">
            <Camera size={16} /> 영수증으로 채우기
            <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void readReceipt(f) }} />
          </label>
          {ocr && <span className={`ocr-msg ${ocr.state === 'busy' ? '' : ocr.state}`}>{ocr.text}</span>}
        </div>

        <div className="field">
          <label htmlFor="item">항목</label>
          <input id="item" className="input" maxLength={50} placeholder={robbing ? '예: 점심 김밥' : '예: 12월 월급'} value={item} onChange={(e) => setItem(e.target.value)} />
        </div>
        <div className="field">
          <label>분류</label>
          <div className="chips" style={{ marginBottom: 0 }}>
            {categories[kind].filter((c) => !robbing || !fixed.includes(c)).map((c) => (
              <button type="button" key={c} className={`chip ${c === category ? 'on' : ''}`} onClick={() => setCategory(c)}>{c}</button>
            ))}
          </div>
          {robbing && fixed.length > 0 && (
            <>
              <label className="chip-group-label" htmlFor="fixed">고정비 · 총격 없이 조용히 빠져나가요</label>
              <select
                id="fixed" className={`input select ${bill ? 'on' : ''}`} value={bill ? category : ''}
                onChange={(e) => setCategory(e.target.value || categories.robbery[0])}
              >
                <option value="">고정비를 골라주세요 (월세·가스비·전기비…)</option>
                {fixed.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </>
          )}
        </div>
        <div className="field">
          <label htmlFor="date">날짜</label>
          <input id="date" className="input" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </div>

        {bill && (
          <p className="warn bill"><span>💧</span><span><b>{category}</b>는 매달 나가는 고정비예요. 총은 넣어 두세요. 은행원봇이 무릎 꿇고 울면서 보내 줄 거예요.</span></p>
        )}
        {robbing && !bill && (
          <p className="warn"><ShieldAlert size={18} style={{ flex: 'none' }} /><span>경찰봇 <b>{droneCount(value)}대</b> 출동 예정{vault ? ' · 금고봇 G-10의 장갑을 10번 맞혀야 열려요' : ''}. 큰돈일수록 경찰봇이 늘어나요. 작전을 취소하면 기록되지 않아요.</span></p>
        )}
        <p className="form-msg err" role="alert">{error}</p>
        <button className={`btn block ${bill ? 'bill' : robbing ? 'red' : ''}`} disabled={busy || !value}>
          {(value ? `${won(value)} ` : '') + (bill ? `${category} 보내기` : robbing ? '털기 작전 개시' : '입금하기')}
        </button>
      </form>
    </Sheet>
  )
}
