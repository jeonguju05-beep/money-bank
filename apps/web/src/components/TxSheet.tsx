import { Camera, ListPlus, Plus, ShieldAlert, X } from 'lucide-react'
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

type Row = { id: number; item: string; amount: string; category: string; date: string; account: string }

const BANKS = ['KB국민', '신한', '우리', '하나', 'NH농협', 'IBK기업', '카카오뱅크', '토스뱅크', '케이뱅크', 'SC제일', 'iM뱅크', '부산', '경남', '광주', '전북', '제주', '새마을금고', '신협', '우체국', '수협', '증권사 계좌', '현금', '기타']

function BankSelect({ value, onChange, id, label }: { value: string; onChange: (v: string) => void; id?: string; label?: string }) {
  return (
    <select id={id} aria-label={label} className={`input select ${value ? 'on' : ''}`} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">통장 선택 안 함</option>
      {BANKS.map((b) => <option key={b}>{b}</option>)}
    </select>
  )
}
let rid = 0

/** "점심 김밥 9,000" 같은 줄을 항목·금액으로 */
function parseLine(line: string): { item: string; amount: number } | null {
  const m = line.trim().match(/^(.*?)[\s,:\t-]*([\d][\d,]*)\s*원?$/)
  if (!m) return null
  const amount = Number(m[2].replace(/,/g, ''))
  return amount > 0 ? { item: m[1].trim().slice(0, 50), amount } : null
}

const GUESS: [string, RegExp][] = [
  ['정부지원금', /장려금|지원금|수당|보조금|환급|바우처|민생|재난/],
  ['월급', /월급|급여|상여|보너스/],
  ['이자/배당', /이자|배당/],
  ['카페/간식', /커피|카페|라떼|아메리카노|스타벅스|빵|디저트|편의점|간식/],
  ['식비', /점심|저녁|아침|밥|식당|배달|치킨|피자|김밥|마트|장보기/],
  ['교통', /택시|버스|지하철|기차|주유|주차|교통/],
  ['쇼핑', /쇼핑|옷|신발|쿠팡|다이소|올리브영/],
  ['의료', /병원|약국|치과/],
  ['문화/여가', /영화|책|공연|게임|헬스|넷플릭스/],
]
function guessCategory(item: string, cats: string[], fixed: string[]): string {
  const f = fixed.find((c) => item.includes(c.replace('비', '')) || item.includes(c))
  if (f) return f
  const g = GUESS.find(([c, re]) => cats.includes(c) && re.test(item))
  return g ? g[0] : cats.includes('기타') ? '기타' : cats[0]
}

export default function TxSheet({ counter, initialKind, categories, fixed = [], today, onClose, onSubmit }: Props) {
  const [kind, setKind] = useState<Kind>(initialKind)
  const [amount, setAmount] = useState('')
  const [item, setItem] = useState('')
  const [category, setCategory] = useState(categories[initialKind][0])
  const [date, setDate] = useState(today)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [ocr, setOcr] = useState<{ state: 'busy' | 'ok' | 'err'; text: string } | null>(null)
  const acctKey = `money:account:${counter.key}`
  const [account, setAccountState] = useState(() => localStorage.getItem(acctKey) ?? '')
  const setAccount = (v: string) => { setAccountState(v); localStorage.setItem(acctKey, v) }
  const [multi, setMulti] = useState(false)
  const newRow = (k: Kind = kind): Row => ({ id: ++rid, item: '', amount: '', category: categories[k][0], date: today, account })
  const [rows, setRows] = useState<Row[]>(() => [newRow(initialKind), newRow(initialKind), newRow(initialKind)])
  const [paste, setPaste] = useState('')
  const filled = rows.filter((r) => Number(r.amount) > 0)
  const value = multi ? filled.reduce((n, r) => n + Number(r.amount), 0) : Number(amount || 0)
  const allCats = kind === 'robbery' ? [...categories.robbery] : categories.deposit
  const setRow = (id: number, patch: Partial<Row>) => setRows((v) => v.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  function applyPaste() {
    const parsed = paste.split(/\n+/).map(parseLine).filter((x): x is { item: string; amount: number } => !!x)
    if (!parsed.length) return setError('"항목 금액" 형식으로 한 줄에 하나씩 적어주세요. 예: 점심 김밥 9000')
    setError('')
    const add = parsed.map((p) => ({ ...newRow(), item: p.item, amount: String(p.amount), category: guessCategory(p.item, allCats, kind === 'robbery' ? fixed : []) }))
    setRows((v) => [...v.filter((r) => Number(r.amount) > 0), ...add])
    setPaste('')
  }
  const robbing = kind === 'robbery'
  const bill = robbing && (multi ? filled.length > 0 && filled.every((r) => fixed.includes(r.category)) : fixed.includes(category))
  const vault = robbing && !bill && counter.key === 'installment'

  function switchKind(k: Kind) {
    setKind(k)
    setCategory(categories[k][0])
    setRows((v) => v.map((r) => (categories[k].includes(r.category) ? r : { ...r, category: categories[k][0] })))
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
      if (multi) {
        const items = filled.map((r) => ({ amount: Number(r.amount), category: r.category, item: r.item.trim(), occurred_on: r.date || null, account: r.account }))
        const first = items[0]
        await onSubmit(kind, {
          amount: value,
          category: bill ? first.category : items.every((x) => x.category === first.category) ? first.category : '기타',
          item: items.length > 1 ? `${first.item || first.category} 외 ${items.length - 1}건` : first.item,
          occurred_on: first.occurred_on,
          items,
        })
      } else await onSubmit(kind, { amount: value, category, item, occurred_on: date || null, account })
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

        <div className="mode-toggle">
          <button type="button" className={!multi ? 'on' : ''} onClick={() => setMulti(false)}>한 건</button>
          <button type="button" className={multi ? 'on' : ''} onClick={() => setMulti(true)}><ListPlus size={15} /> 여러 건 한꺼번에</button>
        </div>

        {multi ? (
          <div className="batch">
            <div className="batch-head"><span>항목</span><span>금액</span><span>분류</span><span>통장</span><span>날짜</span><span /></div>
            {rows.map((r, i) => (
              <div className="batch-row" key={r.id}>
                <input className="input" placeholder={robbing ? ['점심 김밥', '커피', '택시'][i % 3] : '월급'} maxLength={50} value={r.item} aria-label={`${i + 1}번 항목`}
                  onChange={(e) => setRow(r.id, { item: e.target.value, category: r.amount || r.item ? r.category : guessCategory(e.target.value, allCats, robbing ? fixed : []) })}
                  onBlur={(e) => { if (!r.category || r.category === categories[kind][0]) setRow(r.id, { category: guessCategory(e.target.value, allCats, robbing ? fixed : []) }) }} />
                <input className="input num" inputMode="numeric" placeholder="0" aria-label={`${i + 1}번 금액`}
                  value={r.amount ? Number(r.amount).toLocaleString('ko-KR') : ''}
                  onChange={(e) => setRow(r.id, { amount: e.target.value.replace(/[^\d]/g, '').slice(0, 13) })} />
                <select className={`input select ${fixed.includes(r.category) && robbing ? 'on' : ''}`} value={r.category} aria-label={`${i + 1}번 분류`} onChange={(e) => setRow(r.id, { category: e.target.value })}>
                  {robbing ? (
                    <>
                      <optgroup label="생활비">{categories.robbery.filter((c) => !fixed.includes(c)).map((c) => <option key={c}>{c}</option>)}</optgroup>
                      {fixed.length > 0 && <optgroup label="고정비">{fixed.map((c) => <option key={c}>{c}</option>)}</optgroup>}
                    </>
                  ) : categories.deposit.map((c) => <option key={c}>{c}</option>)}
                </select>
                <BankSelect value={r.account} label={`${i + 1}번 통장`} onChange={(v) => { setRow(r.id, { account: v }); if (v) setAccount(v) }} />
                <input className="input" type="date" value={r.date} aria-label={`${i + 1}번 날짜`} onChange={(e) => setRow(r.id, { date: e.target.value })} />
                <button type="button" className="icon-btn" aria-label={`${i + 1}번 줄 지우기`} onClick={() => setRows((v) => (v.length > 1 ? v.filter((x) => x.id !== r.id) : [newRow()]))}><X size={16} /></button>
              </div>
            ))}
            <button type="button" className="chip add-row" onClick={() => setRows((v) => [...v, newRow()])} disabled={rows.length >= 30}><Plus size={14} /> 줄 추가</button>
            <details className="paste">
              <summary>메모장·문자에서 붙여넣기</summary>
              <textarea className="input" rows={4} placeholder={'한 줄에 하나씩 "항목 금액"\n점심 김밥 9000\n커피 4,500\n전기비 38000'} value={paste} onChange={(e) => setPaste(e.target.value)} />
              <button type="button" className="chip" onClick={applyPaste}>줄로 나누기</button>
            </details>
            <p className="batch-total">{filled.length}건 · 합계 <b className="num">{won(value)}</b></p>
          </div>
        ) : (
        <>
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
          <label htmlFor="account">{robbing ? '빠져나간 통장' : '들어온 통장'} <span className="opt">은행 · 선택</span></label>
          <BankSelect id="account" value={account} onChange={setAccount} />
        </div>
        <div className="field">
          <label htmlFor="date">날짜</label>
          <input id="date" className="input" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        </>
        )}

        {bill && (
          <p className="warn bill"><span>💧</span><span><b>{multi ? '모두' : category}</b>{multi ? ' 매달 나가는 고정비예요.' : '는 매달 나가는 고정비예요.'} 총은 넣어 두세요. 은행원봇이 무릎 꿇고 울면서 보내 줄 거예요.</span></p>
        )}
        {robbing && !bill && (
          <p className="warn"><ShieldAlert size={18} style={{ flex: 'none' }} /><span>경찰봇 <b>{droneCount(value)}대</b> 출동 예정{vault ? ' · 금고봇 G-10의 장갑을 10번 맞혀야 열려요' : ''}. 큰돈일수록 경찰봇이 늘어나요. 작전을 취소하면 기록되지 않아요.</span></p>
        )}
        <p className="form-msg err" role="alert">{error}</p>
        <button className={`btn block ${bill ? 'bill' : robbing ? 'red' : ''}`} disabled={busy || !value}>
          {(multi && filled.length > 1 ? `${filled.length}건 ` : '') + (value ? `${won(value)} ` : '') + (bill ? `${multi ? '고정비' : category} 보내기` : robbing ? '털기 작전 개시' : '입금하기')}
        </button>
      </form>
    </Sheet>
  )
}
