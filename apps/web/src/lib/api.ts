import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export type Kind = 'deposit' | 'robbery'
export type Interior = 'high' | 'mid' | 'low'
export type CounterKey = 'investment' | 'savings' | 'installment'

export interface Line { speaker: string; text: string }
export interface Counter { key: CounterKey; name: string; teller_name: string; balance: number }
export interface Totals { deposited: number; robbed: number; net: number }
export interface Bank {
  owner_name: string
  counters: Counter[]
  /** 처음 설정한 창구별 시작 잔액 */
  opening?: Partial<Record<CounterKey, number>>
  month: Totals
  total_balance: number
  interior: Interior
  today: string
  categories: Record<Kind, string[]>
  /** 월세·공과금 같은 고정비 분류: 털기 대신 은행원봇이 무릎 꿇고 운다 */
  fixed_costs?: string[]
}
export interface TxOut {
  id: number; kind: Kind; counter_key: CounterKey; amount: number; category: string; occurred_on: string
  balance: number; month_deposited: number; month_robbed: number; interior: Interior; total_balance: number; lines: Line[]
  count?: number
}
export interface TxIn {
  amount: number; category: string; item: string; occurred_on: string | null
  /** 실제 통장(은행), 선택 안 하면 빈 값 */
  account?: string
  /** 여러 건 한꺼번에: 있으면 /batch 로 보내고, 위 값들은 합계·요약 */
  items?: TxIn[]
}
export interface HistoryRow {
  id: number; occurred_on: string; counter_key: CounterKey; counter_name: string; kind: Kind; category: string; item: string; amount: number; account?: string
}
export interface History {
  month: string; label: string; prev: string; next: string | null; totals: Totals
  robbed_by_cat: [string, number][]; deposited_by_cat: [string, number][]; rows: HistoryRow[]
}
export interface SeriesRow extends Totals { month?: number; year?: number; robbed_change: number | null; robbed_change_pct: number | null }
export interface Report {
  year: number; this_year: number; months: SeriesRow[]; years: SeriesRow[]
  counters: (Totals & { key: CounterKey; name: string })[]
}
export interface Kospi {
  available: boolean; name?: string; price?: number; change?: number; change_pct?: number
  market_status?: string; direction?: 'up' | 'down' | 'flat'
}
export interface StockHit { code: string; symbol: string; name: string; market: string; nation: 'KOR' | 'USA' }
export interface HoldingRow {
  id: number; code: string; name: string; nation: 'KOR' | 'USA'; quantity: number; avg_price: number; currency: 'KRW' | 'USD'
  price: number | null; change_pct: number | null; value_krw: number; cost_krw: number; pl_krw: number | null; pl_pct: number | null
}
export interface Portfolio {
  holdings: HoldingRow[]; total_value: number; total_cost: number; total_pl: number; total_pl_pct: number
  day_change_pct: number; direction: 'up' | 'down' | 'flat'; usdkrw: number | null
}
export interface Receipt { amount: number | null; occurred_on: string | null; item: string; category: string; rows: string[] }

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

let client: Promise<SupabaseClient> | null = null

/** Supabase 공개 설정은 서버(/api/config)에서 받아온다 — 빌드 환경변수 없이 배포 가능. */
export function supabase(): Promise<SupabaseClient> {
  client ??= fetch('/api/config')
    .then((r) => r.json())
    .then((c: { supabase_url: string; supabase_anon_key: string }) => {
      if (!c.supabase_url || !c.supabase_anon_key) throw new Error('서버에 Supabase 설정이 없어요.')
      return createClient(c.supabase_url, c.supabase_anon_key)
    })
  return client
}

function detail(body: unknown): string {
  const d = (body as { detail?: unknown } | null)?.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d)) {
    const field = d[0]?.loc?.at(-1)
    if (field === 'amount') return '금액을 확인해주세요. (1원 이상)'
    if (field === 'item') return '항목은 50자까지 쓸 수 있어요.'
    if (field === 'name') return '이름은 1~20자로 적어주세요.'
    if (field === 'occurred_on') return '날짜를 확인해주세요.'
  }
  return '처리하지 못했어요. 다시 시도해주세요.'
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const sb = await supabase()
  const { data } = await sb.auth.getSession()
  const headers = new Headers(init.headers)
  if (data.session) headers.set('Authorization', `Bearer ${data.session.access_token}`)
  if (init.body && typeof init.body === 'string') headers.set('Content-Type', 'application/json')
  const res = await fetch(`/api${path}`, { ...init, headers })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, detail(body))
  return body as T
}

export const post = <T,>(path: string, data: unknown) => api<T>(path, { method: 'POST', body: JSON.stringify(data) })
