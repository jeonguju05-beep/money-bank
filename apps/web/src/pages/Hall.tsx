import { useProgress } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Activity, BarChart3, BookOpen, DoorOpen, LayoutGrid, Lock, LogOut, MapPin, PiggyBank, ReceiptText, TrendingUp } from 'lucide-react'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import * as THREE from 'three'
import { signOut } from '../auth'
import { useBank } from '../bank'
import DialogueBox from '../components/DialogueBox'
import { BankMap, GlassClock, GlassPanel } from '../components/GlassHud'
import PortfolioSheet from '../components/PortfolioSheet'
import TxSheet from '../components/TxSheet'
import { api, post, type CounterKey, type History, type HistoryRow, type Kind, type Kospi, type Portfolio, type TxIn, type TxOut } from '../lib/api'
import { useCountUp, won, worthOf } from '../lib/format'
import { sound } from '../lib/sound'
import { Beam, Burst, Coins, CounterDesk, DataCubeFlight, Drone, Gun, Reticle } from '../three/Props'
import { Robot, type Anim, type Mood, type Skin } from '../three/Robot'
import { Effects, World3D } from '../three/World3D'
import { counterCam, droneCount, droneSlot, HEIGHT, useLayout, v3, type Layout, type V3 } from '../three/layout'

const KEYS: CounterKey[] = ['investment', 'savings', 'installment']
const COLOR: Record<CounterKey, string> = { investment: '#ff4fd8', savings: '#38bdf8', installment: '#ff3b5c' }
const DESK: Record<CounterKey, { no: string; label: string }> = {
  investment: { no: '01', label: '투자' },
  savings: { no: '02', label: '저축' },
  installment: { no: '03', label: '적금' },
}
const SKIN: Record<CounterKey, Skin> = {
  investment: { main: '#f4f1ff', trim: '#b9b2e6', dark: '#1a1033', glow: '#ff4fd8', glowIntensity: 1.4 },
  savings: { main: '#eef8ff', trim: '#a9c4e6', dark: '#0c1a33', glow: '#38bdf8', glowIntensity: 1.4 },
  installment: { main: '#8c88a8', trim: '#d6d2ee', dark: '#1a0f22', glow: '#ff2d55', glowIntensity: 3, metal: 0.85 },
}
const ICON = { investment: TrendingUp, savings: PiggyBank, installment: Lock } satisfies Record<CounterKey, unknown>
const GUARD_HP = 10
const TAUNTS = [
  '…간지럽군.', '그게 다냐?', '장갑 손상 2%. 무의미하다.', '적금은 만기까지 안 열린다.', '기다리는 자가 이긴다.',
  '경고… 장갑 손상 60%.', '그만둬…! 이자가 날아간다…!', '시스템… 과열…', '이렇게까지… 해야 하나…', '금고… 개방…',
]

type Target = { id: string; kind: 'drone' | 'teller' | 'guard'; at: V3; hp: number }
type Phase =
  | { t: 'idle' }
  | { t: 'walk'; key: CounterKey }
  | { t: 'menu'; key: CounterKey }
  | { t: 'form'; key: CounterKey; kind: Kind }
  | { t: 'deposit'; key: CounterKey }
  | { t: 'raid'; key: CounterKey; payload: TxIn }
  | { t: 'loot'; key: CounterKey; out: TxOut }
  | { t: 'talk'; key: CounterKey; out: TxOut }
  | { t: 'escape'; key: CounterKey; out: TxOut; step: 0 | 1 }
  | { t: 'bill'; key: CounterKey; payload: TxIn; out?: TxOut }
const PLEAS = ['가지마…', '흐윽… 가지마…', '제발… 가지 마…', '으아앙… 안 돼…']

type Fx = { id: number; kind: 'beam' | 'enemy' | 'burst' | 'boom'; a: V3; b?: V3 }

let uid = 0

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

/** 투자봇 얼굴 표정 기준: 내 주식이 있으면 내 주식, 없으면 코스피 */
type Mkt = { available: boolean; mine: boolean; down: boolean; pct: number }
function marketOf(kospi: Kospi | null, pf: Portfolio | null): Mkt {
  if (pf && pf.holdings.length && pf.total_value > 0) return { available: true, mine: true, down: pf.direction === 'down', pct: pf.day_change_pct }
  if (kospi?.available) return { available: true, mine: false, down: kospi.direction === 'down', pct: kospi.change_pct ?? 0 }
  return { available: false, mine: false, down: false, pct: 0 }
}

function usePortfolio() {
  const [p, setP] = useState<Portfolio | null>(null)
  useEffect(() => {
    const load = () => api<Portfolio>('/portfolio').then(setP).catch(() => {})
    void load()
    const t = setInterval(load, 60_000)
    return () => clearInterval(t)
  }, [])
  return [p, setP] as const
}

/** 이번 달 최근 기록 세 줄 (홀 왼쪽 RECENT 패널) */
function useRecent() {
  const [rows, setRows] = useState<HistoryRow[]>([])
  const load = useCallback(() => {
    api<History>('/history')
      .then((h) => setRows([...h.rows].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.id - a.id).slice(0, 3)))
      .catch(() => {})
  }, [])
  useEffect(load, [load])
  return [rows, load] as const
}

function greeting(key: CounterKey, kospi: Kospi | null, m?: Mkt): string {
  if (key === 'investment' && m?.mine) {
    return m.down
      ? `내 주식 오늘 ${m.pct}%… 얼굴이 파랗게 울고 있어요. 흑.`
      : `내 주식 오늘 +${m.pct}%! 얼굴 화면 빨간 웃음 ON!`
  }
  if (key === 'investment') {
    if (!kospi?.available) return '시세 신호가 끊겼어요. 일단 웃고 있을게요.'
    return kospi.direction === 'down'
      ? `코스피 ${kospi.change_pct}%… 오늘은 얼굴이 파랗게 울고 있어요.`
      : `코스피 +${kospi.change_pct}%. 얼굴 화면 빨간 웃음 ON! 투자하실래요?`
  }
  if (key === 'savings') return '어서 오세요. 데이터 큐브를 맡기시면 안전하게 보관해 드려요.'
  return '…적금 금고다. 만기 전엔 아무도 못 지나간다.'
}

// ---------------- 3D 구성요소 ----------------

/** 카메라가 목표 위치로 부드럽게 이동. shake 값이 바뀌면 흔들림. */
function CameraRig({ pos, look, fov, shake }: { pos: V3; look: V3; fov: number; shake: number }) {
  const { camera } = useThree()
  const cur = useRef(new THREE.Vector3(...look))
  const kick = useRef(0)
  useEffect(() => { if (shake) kick.current = 0.18 }, [shake])
  useFrame((_, dt) => {
    const k = 1 - Math.exp(-3 * dt)
    camera.position.lerp(new THREE.Vector3(...pos), k)
    cur.current.lerp(new THREE.Vector3(...look), k)
    if (kick.current > 0) {
      kick.current = Math.max(0, kick.current - dt)
      const a = kick.current * 0.16
      camera.position.add(new THREE.Vector3((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, 0))
    }
    camera.lookAt(cur.current)
    const p = camera as THREE.PerspectiveCamera
    if (Math.abs(p.fov - fov) > 0.01) { p.fov = THREE.MathUtils.lerp(p.fov, fov, k); p.updateProjectionMatrix() }
  })
  return null
}

/** 3D 좌표를 화면 좌표로 바꿔 DOM 명패를 따라 붙인다 (매 프레임, 리렌더 없음) */
function Projector({ points, els }: { points: Record<string, V3>; els: RefObject<Record<string, HTMLElement | null>> }) {
  const { camera, size } = useThree()
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    for (const [k, p] of Object.entries(points)) {
      const el = els.current[k]
      if (!el) continue
      v.set(...p).project(camera)
      el.style.visibility = v.z > 1 ? 'hidden' : 'visible'
      el.style.transform = `translate3d(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px, 0) translate(-50%, ${el.dataset.center ? -50 : -100}%)`
    }
  })
  return null
}

/** 캔버스 밖(DOM)에서 3D 좌표를 화면 좌표로 바꿀 수 있게 카메라와 크기를 넘겨준다 */
function CamGrab({ out }: { out: RefObject<{ cam: THREE.Camera | null; w: number; h: number }> }) {
  const { camera, size } = useThree()
  useFrame(() => { out.current.cam = camera; out.current.w = size.width; out.current.h = size.height })
  return null
}

/** 금액을 n번의 타격으로 나눈 몫들 (합이 정확히 금액) */
function splitDamage(amount: number, n: number): number[] {
  const base = Math.floor(amount / n)
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? amount - base * (n - 1) : base))
}

type Dmg = { id: number; x: number; y: number; v: number; big: boolean }

/** 자식을 목표 위치로 폴짝 옮긴다 (창구 뒤 → 창구 앞) */
function Mover({ to, children }: { to: V3; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  const from = useRef(new THREE.Vector3(...to))
  const t = useRef(1)
  const goal = useRef(new THREE.Vector3(...to))
  useEffect(() => {
    if (!g.current) return
    if (goal.current.equals(new THREE.Vector3(...to))) return
    from.current.copy(g.current.position)
    goal.current.set(...to)
    t.current = 0
  }, [to])
  useFrame((_, dt) => {
    if (!g.current || t.current >= 1) return
    t.current = Math.min(1, t.current + dt / 0.7)
    const e = t.current < 0.5 ? 2 * t.current * t.current : 1 - (-2 * t.current + 2) ** 2 / 2
    g.current.position.lerpVectors(from.current, goal.current, e)
    g.current.position.y += Math.sin(Math.PI * t.current) * 0.9
  })
  return <group ref={g} position={to}>{children}</group>
}

function Loader() {
  const { progress, active } = useProgress()
  if (!active) return null
  return <div className="scene-loading"><div className="spinner" /><span>디지털 은행 접속 중 {Math.round(progress)}%</span></div>
}

// ---------------- 페이지 ----------------

export default function Hall() {
  const { bank, setBank } = useBank()
  const L: Layout = useLayout()
  const kospi = useKospi()
  const [pf, setPf] = usePortfolio()
  const [pfOpen, setPfOpen] = useState(false)
  const [recent, loadRecent] = useRecent()
  const location = useLocation()
  const mkt = marketOf(kospi, pf)
  const [phase, setPhase] = useState<Phase>({ t: 'idle' })
  const [targets, setTargets] = useState<Target[]>([])
  const [fx, setFx] = useState<Fx[]>([])
  const [shot, setShot] = useState(0)
  const [hurt, setHurt] = useState(0)
  const [guardHit, setGuardHit] = useState(0)
  const [shake, setShake] = useState(0)
  const [aimAt, setAimAt] = useState<V3 | null>(null)
  const [error, setError] = useState('')
  const total = useCountUp(bank?.total_balance ?? 0, 1200)
  const sending = useRef(false)
  const muzzle = useRef<THREE.Object3D>(null)
  const anchors = useRef<Record<string, HTMLElement | null>>({})
  const navigate = useNavigate()
  const camInfo = useRef<{ cam: THREE.Camera | null; w: number; h: number }>({ cam: null, w: 0, h: 0 })
  const [dmgs, setDmgs] = useState<Dmg[]>([])
  const dmgQueue = useRef<number[]>([])
  const [fade, setFade] = useState(false)
  const [plea, setPlea] = useState(0)
  const fixed = bank?.fixed_costs ?? []
  const isBill = (category: string) => fixed.includes(category)

  const key = phase.t === 'idle' ? null : phase.key
  const pad = key ? L.pads[key] : null
  const raiding = phase.t === 'raid'
  const atCounter = (k: CounterKey) => L.pads[k]
  const robotAt = (k: CounterKey): V3 => v3.add(atCounter(k), [0, 0.12, -0.3])
  /** 고정비: 창구 앞으로 나와 무릎 꿇는 자리 */
  const kneelAt = (k: CounterKey): V3 => v3.add(atCounter(k), [0, 0, 1.3])
  const billKey = phase.t === 'bill' || (phase.t === 'talk' && phase.out.kind === 'robbery' && isBill(phase.out.category)) ? phase.key : null

  const cam = useMemo(() => {
    // 탈출: 출구 쪽으로 돌아선 뒤 문을 지나 달려 나간다
    if (phase.t === 'escape') {
      const h = L.cam.pos[1] - 0.4
      return phase.step === 0
        ? { pos: [0, h, 3.4] as V3, look: [0, h, 13] as V3 }
        : { pos: [0, h, 13.6] as V3, look: [0, h, 24] as V3 }
    }
    if (!pad) return { pos: L.cam.pos, look: L.cam.look }
    if (billKey) return { pos: v3.add(pad, [0, 1.75, 5.8 * L.zoom]), look: v3.add(pad, [0, 0.85, 1.1]) }
    return counterCam(L, pad, raiding || phase.t === 'loot')
  }, [L, pad, raiding, phase, billKey])

  const tagPoints = useMemo(() => {
    const out: Record<string, V3> = {}
    for (const k of KEYS) { out[k] = v3.add(L.pads[k], [0, 3.45, 0.3]); out['plea_' + k] = v3.add(L.pads[k], [0, 1.95, 1.3]) }
    out.taunt = v3.add(robotAt('installment'), [0, HEIGHT.guard + 0.35, 0])
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L])

  const addFx = useCallback((f: Omit<Fx, 'id'>, life: number) => {
    const id = ++uid
    setFx((v) => [...v, { ...f, id }])
    setTimeout(() => setFx((v) => v.filter((x) => x.id !== id)), life)
  }, [])

  function goTo(k: CounterKey) {
    if (!(phase.t === 'idle' || phase.t === 'menu') || (phase.t === 'menu' && phase.key === k)) return
    setError('')
    setAimAt(null)
    setPhase({ t: 'walk', key: k })
    sound.step()
    setTimeout(() => setPhase({ t: 'menu', key: k }), 750)
  }

  // 입구의 MY COUNTERS 에서 창구를 골라 들어왔으면 그 창구로 바로 걸어간다 (한 번만)
  useEffect(() => {
    const k = (location.state as { counter?: CounterKey } | null)?.counter
    if (!k) return
    navigate('/hall', { replace: true, state: null })
    const t = setTimeout(() => goTo(k), 700)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const record = useCallback(async (k: CounterKey, kind: Kind, payload: TxIn): Promise<TxOut> => {
    const out = payload.items
      ? await post<TxOut>(`/counters/${k}/${kind}/batch`, { items: payload.items })
      : await post<TxOut>(`/counters/${k}/${kind}`, payload)
    setBank({
      ...bank!,
      counters: bank!.counters.map((c) => (c.key === k ? { ...c, balance: out.balance } : c)),
      month: { deposited: out.month_deposited, robbed: out.month_robbed, net: out.month_deposited - out.month_robbed },
      total_balance: out.total_balance,
      interior: out.interior,
    })
    loadRecent()
    return out
  }, [bank, setBank, loadRecent])

  async function submitForm(k: CounterKey, kind: Kind, payload: TxIn) {
    if (kind === 'deposit') {
      const out = await record(k, kind, payload)
      setPhase({ t: 'deposit', key: k })
      setTimeout(() => { sound.ding(); setPhase({ t: 'talk', key: k, out }) }, 1150)
      return
    }
    if (isBill(payload.category)) return payBill(k, payload)
    const p = L.pads[k]
    const list: Target[] = Array.from({ length: droneCount(payload.amount) }, (_, i) => ({ id: `d${i}`, kind: 'drone' as const, at: droneSlot(L, p, i), hp: 1 }))
    const big = k === 'installment'
    list.push({ id: big ? 'g' : 't', kind: big ? 'guard' : 'teller', at: v3.add(robotAt(k), [0, big ? 1.25 : 1.15, 0.1]), hp: big ? GUARD_HP : 1 })
    setTargets(list)
    dmgQueue.current = splitDamage(payload.amount, list.reduce((n, t) => n + t.hp, 0))
    setPhase({ t: 'raid', key: k, payload })
    sound.alarm()
  }

  /** 고정비: 총 대신, 은행원봇이 창구 앞으로 나와 무릎 꿇고 울며 보내 준다 */
  function payBill(k: CounterKey, payload: TxIn) {
    setPhase({ t: 'bill', key: k, payload })
    sound.step()
    setPlea(0)
    const cry = setInterval(() => setPlea((n) => n + 1), 1100)
    setTimeout(() => {
      record(k, 'robbery', payload)
        .then((out) => {
          sound.coins()
          setPhase({ t: 'bill', key: k, payload, out })
          setTimeout(() => { clearInterval(cry); setPhase({ t: 'talk', key: k, out }) }, 2300)
        })
        .catch((e: Error) => { clearInterval(cry); setError(e.message); setPhase({ t: 'menu', key: k }) })
    }, 2600)
  }

  function shoot(t: Target) {
    if (phase.t !== 'raid' || t.hp <= 0) return
    setAimAt(t.at)
    setShot((s) => s + 1)
    sound.laser()
    const left = t.hp - 1
    setTargets((v) => v.map((x) => (x.id === t.id ? { ...x, hp: left } : x)))
    setTimeout(() => {
      const m = muzzle.current?.getWorldPosition(new THREE.Vector3())
      addFx({ kind: 'beam', a: m ? (m.toArray() as V3) : v3.add(cam.pos, [0.3, -0.3, -0.8]), b: t.at }, 120)
    }, 40)
    setTimeout(() => {
      addFx({ kind: left <= 0 ? 'boom' : 'burst', a: t.at }, left <= 0 ? 800 : 400)
      const v = dmgQueue.current.shift()
      const { cam, w, h } = camInfo.current
      if (v && cam) {
        const p = new THREE.Vector3(...t.at).project(cam)
        const id = ++uid
        const jitter = (Math.random() - 0.5) * 40
        setDmgs((d) => [...d, { id, x: ((p.x + 1) / 2) * w + jitter, y: ((1 - p.y) / 2) * h - 30, v, big: left <= 0 }])
        setTimeout(() => setDmgs((d) => d.filter((x) => x.id !== id)), 1300)
      }
      if (t.kind === 'guard') { setGuardHit((h) => h + 1); if (left > 0) sound.clang() }
      if (left <= 0) { sound.boom(); setShake(Date.now()) } else if (t.kind !== 'guard') sound.hit()
    }, 120)
  }

  // 모두 쓰러지면 기록
  useEffect(() => {
    if (phase.t !== 'raid' || targets.length === 0 || targets.some((t) => t.hp > 0) || sending.current) return
    sending.current = true
    const { key: k, payload } = phase
    const timer = setTimeout(() => {
      record(k, 'robbery', payload)
        .then((out) => {
          sound.coins()
          setAimAt(null)
          setPhase({ t: 'loot', key: k, out })
          setTimeout(() => setPhase({ t: 'talk', key: k, out }), 2200)
        })
        .catch((e: Error) => { setError(e.message); setTargets([]); setPhase({ t: 'menu', key: k }) })
        .finally(() => { sending.current = false })
    }, 900)
    return () => clearTimeout(timer)
  }, [phase, targets, record])

  // 경찰봇 반격: 화면 쪽으로 레이저 + 붉은 피격 섬광
  const latest = useRef({ targets, cam })
  latest.current = { targets, cam }
  useEffect(() => {
    if (phase.t !== 'raid') return
    const t = setInterval(() => {
      const alive = latest.current.targets.filter((x) => x.kind === 'drone' && x.hp > 0)
      if (!alive.length) return
      const d = alive[Math.floor(Math.random() * alive.length)]
      const c = latest.current.cam.pos
      addFx({ kind: 'enemy', a: d.at, b: [c[0] + (Math.random() - 0.5) * 0.8, c[1] - 0.25 + (Math.random() - 0.5) * 0.4, c[2] - 1.1] }, 130)
      sound.zap()
      setTimeout(() => setHurt(Date.now()), 90)
    }, 1400)
    return () => clearInterval(t)
  }, [phase.t, addFx])

  function cancelRaid() {
    if (phase.t !== 'raid' || sending.current) return
    dmgQueue.current = []
    setTargets([])
    setAimAt(null)
    setPhase({ t: 'menu', key: phase.key })
  }
  function endTalk() {
    if (phase.t === 'talk' && phase.out.kind === 'robbery' && !isBill(phase.out.category)) return escape(phase.key, phase.out)
    setTargets([])
    setAimAt(null)
    setGuardHit(0)
    setPhase({ t: 'idle' })
  }

  function escape(k: CounterKey, out: TxOut) {
    setAimAt(null)
    setPhase({ t: 'escape', key: k, out, step: 0 })
    sound.alarm()
    setTimeout(() => {
      setPhase((p) => (p.t === 'escape' ? { ...p, step: 1 } : p))
      sound.open()
    }, 1100)
    ;[1300, 1600, 1900, 2200].forEach((ms) => setTimeout(() => sound.step(), ms))
    setTimeout(() => setFade(true), 2350)
    setTimeout(() => {
      const c = bank?.counters.find((x) => x.key === k)
      navigate('/', { state: { escaped: { amount: out.amount, counter: c?.name ?? '', item: out.category, total: out.total_balance, month: out.month_robbed } } })
    }, 3000)
  }

  if (!bank) return null

  // ---------- 상태별 로봇 연기 ----------
  const robbedKey = phase.t === 'loot' || phase.t === 'escape' || (phase.t === 'talk' && phase.out.kind === 'robbery' && !billKey) ? phase.key : null
  const happyKey = phase.t === 'deposit' || (phase.t === 'talk' && phase.out.kind === 'deposit') ? phase.key : null
  const tellerTarget = targets.find((t) => t.kind !== 'drone')
  const isDown = (k: CounterKey) => robbedKey === k || (raiding && phase.key === k && !!tellerTarget && tellerTarget.hp <= 0)

  function act(k: CounterKey): { anim: Anim; mood: Mood } {
    if (billKey === k) return { anim: 'Idle', mood: 'sad' }
    if (isDown(k)) return { anim: 'Death', mood: 'dead' }
    if (raiding && phase.key === k) return k === 'installment' ? { anim: guardHit ? 'Punch' : 'Idle', mood: 'angry' } : { anim: 'No', mood: 'surprised' }
    // 투자 창구는 가면 대신 얼굴 화면으로 시장을 보여준다: 오르면 빨간 웃음, 내리면 파란 울상
    const market: Mood = k === 'investment' && mkt.available ? (mkt.down ? 'sad' : 'happy') : 'none'
    if (happyKey === k) return { anim: 'ThumbsUp', mood: 'happy' }
    if (phase.t === 'menu' && phase.key === k) return { anim: k === 'installment' ? 'No' : 'Wave', mood: k === 'installment' ? 'angry' : market }
    if (k === 'installment') return { anim: 'Idle', mood: 'angry' }
    return { anim: 'Idle', mood: market }
  }
  const counters = Object.fromEntries(bank.counters.map((c) => [c.key, c]))
  const guardTarget = targets.find((t) => t.kind === 'guard')
  const guardHp = guardTarget ? guardTarget.hp : robbedKey === 'installment' ? 0 : GUARD_HP
  const tierName = { high: '고급 인테리어', mid: '중급 인테리어', low: '하급 인테리어 · 절전 모드' }[bank.interior]
  const drones = targets.filter((t) => t.kind === 'drone')
  const lobby = phase.t === 'idle' || phase.t === 'walk'
  const camAhead = (d: V3): V3 => v3.add(cam.pos, d)

  return (
    <div className={`hall ${raiding ? 'raiding' : ''}`}>
      <Canvas shadows dpr={[1, 1.75]} camera={{ position: L.cam.pos, fov: L.cam.fov, near: 0.05 }} gl={{ antialias: false, powerPreference: 'high-performance' }} className="scene">
        <Suspense fallback={null}>
          <CameraRig pos={cam.pos} look={cam.look} fov={L.cam.fov} shake={shake} />
          <World3D tier={bank.interior} name={bank.owner_name} exitOpen={phase.t === 'escape' && phase.step === 1} />

          {KEYS.map((k) => {
            const big = k === 'installment'
            const a = act(k)
            return (
              <group key={k}>
                <CounterDesk position={L.pads[k]} width={L.desk} color={COLOR[k]} label={DESK[k].label} active={key === k} balance={counters[k]?.balance ?? 0} onClick={() => goTo(k)} />
                <Mover to={billKey === k ? kneelAt(k) : robotAt(k)}>
                <Robot
                  skin={SKIN[k]} height={big ? HEIGHT.guard : HEIGHT.teller} armor={big} upright
                  kneel={billKey === k} tears={billKey === k}
                  anim={a.anim} animKey={big ? guardHit : 0} mood={a.mood} hit={big ? guardHit : 0}
                  onClick={(e) => {
                    e.stopPropagation()
                    const t = targets.find((x) => x.kind !== 'drone')
                    if (raiding && phase.key === k && t) shoot(t)
                    else goTo(k)
                  }}
                />
                </Mover>
              </group>
            )
          })}

          {drones.map((d, i) => (
            <Drone key={d.id} slot={d.at} down={d.hp <= 0} delay={i * 0.15} onClick={(e) => { e.stopPropagation(); shoot(d) }} />
          ))}
          {raiding && targets.filter((t) => t.hp > 0).map((t) => (
            <Reticle key={t.id} at={t.at} size={t.kind === 'guard' ? 0.7 : t.kind === 'teller' ? 0.55 : 0.5} />
          ))}

          <Gun visible={raiding || phase.t === 'loot' || phase.t === 'escape'} shot={shot} aim={aimAt} muzzle={muzzle} />

          {phase.t === 'deposit' && pad && <DataCubeFlight from={camAhead([0.25, -0.45, -1.4])} to={v3.add(robotAt(phase.key), [0, 1.1, 0.4])} />}
          {phase.t === 'bill' && phase.out && (
            <Coins from={v3.add(kneelAt(phase.key), [0, 0.9, 0.2])} to={camAhead([0, -1.0, -2.6])} count={14} />
          )}
          {phase.t === 'loot' && pad && (
            <Coins from={v3.add(robotAt(phase.key), [0, 0.9, 0.6])} to={camAhead([0, -1.15, -3.2])} count={18} />
          )}
          {fx.map((f) =>
            f.kind === 'beam' || f.kind === 'enemy'
              ? <Beam key={f.id} from={f.a} to={f.b!} enemy={f.kind === 'enemy'} />
              : <Burst key={f.id} at={f.a} big={f.kind === 'boom'} />,
          )}
          {raiding && <pointLight position={[cam.pos[0], 5, cam.pos[2] - 3]} color="#ff1d48" intensity={7} distance={12} />}
          <Projector points={tagPoints} els={anchors} />
          <CamGrab out={camInfo} />
          <Effects tier={bank.interior} alarm={raiding} />
        </Suspense>
      </Canvas>
      <Loader />

      <div className={`tags ${lobby ? '' : 'hide'}`} aria-hidden={!lobby}>
        {KEYS.map((k) => {
          const c = counters[k]
          return (
            <div key={k} className="tag-anchor" data-center="1" ref={(el) => { anchors.current[k] = el }}>
              <button className={`tag ${key === k ? 'on' : ''}`} style={{ ['--c' as string]: COLOR[k] }} onClick={() => goTo(k)} tabIndex={lobby ? 0 : -1}>
                <span className="tag-name">{c?.name}</span>
                <b className={`tag-bal num ${(c?.balance ?? 0) < 0 ? 'neg' : ''}`}>{won(c?.balance ?? 0)}</b>
                {k === 'investment' && mkt.available && (
                  <span className={`tag-kospi ${mkt.down ? 'down' : 'up'}`}>
                    {mkt.mine ? '내 주식' : '코스피'} {mkt.down ? '▼' : '▲'} {Math.abs(mkt.pct)}%
                  </span>
                )}
                {k === 'investment' && mkt.mine && pf && <span className="tag-pf num">평가 {won(pf.total_value)}</span>}
                {k === 'installment' && (
                  <span className="tag-hp" aria-label={`장갑 ${guardHp}/${GUARD_HP}`}>
                    {Array.from({ length: GUARD_HP }, (_, i) => <i key={i} className={i < guardHp ? 'on' : ''} />)}
                  </span>
                )}
              </button>
            </div>
          )
        })}
      </div>
      <div className="tags">
        {KEYS.map((k) => (
          <div key={k} className="tag-anchor" ref={(el) => { anchors.current['plea_' + k] = el }}>
            {phase.t === 'bill' && phase.key === k && <div className="plea" key={plea}>{PLEAS[plea % PLEAS.length]}</div>}
          </div>
        ))}
        <div className="tag-anchor" ref={(el) => { anchors.current.taunt = el }}>
          {raiding && phase.key === 'installment' && guardHit > 0 && guardHp > 0 && (
            <div className="taunt" key={guardHit}>{TAUNTS[Math.min(guardHit, GUARD_HP) - 1]}</div>
          )}
        </div>
      </div>

      {(raiding || phase.t === 'escape') && <div className="alarm" />}
      {fade && <div className="escape-fade" />}
      <div className="dmg-layer" aria-hidden>
        {dmgs.map((d) => (
          <span key={d.id} className={`dmg num ${d.big ? 'big' : ''}`} style={{ left: d.x, top: d.y }}>-{d.v.toLocaleString('ko-KR')}</span>
        ))}
      </div>
      {hurt > 0 && raiding && <div className="hurt" key={hurt} />}

      {/* 로비에서만: 레퍼런스처럼 양옆에 떠 있는 유리 패널 */}
      <div className={`gh-hall ${lobby ? '' : 'hide'}`} aria-hidden={!lobby}>
        <div className="gh-locate">
          <span className="gh-eyebrow">현재 위치 · 창구 홀</span>
          <h1>어느 창구로 가볼까요?</h1>
        </div>
        <aside className="gh-left">
          <GlassPanel title="THIS MONTH" icon={<Activity size={18} />}>
            <ul className="gm-rows">
              <li><span>들어온 돈</span><b className="num plus">+{won(bank.month.deposited)}</b></li>
              <li><span>털린 돈</span><b className="num minus">−{won(bank.month.robbed)}</b></li>
              <li className="gm-worth">
                {bank.month.robbed > 0
                  ? (() => { const [n, c, u] = worthOf(bank.month.robbed); return <>{n} <b>{c}{u}</b> 값이 빠져나갔어요</> })()
                  : '이번 달은 아직 금고가 무사해요'}
              </li>
            </ul>
          </GlassPanel>
          <GlassPanel title="RECENT" icon={<ReceiptText size={18} />}>
            {recent.length ? (
              <ul className="gr-list">
                {recent.map((r) => (
                  <li key={r.id}>
                    <span className="gr-date num">{r.occurred_on.slice(5).replace('-', '.')}</span>
                    <span className="gr-what">{r.item || r.category}<small>{r.counter_name}</small></span>
                    <b className={`num ${r.kind === 'deposit' ? 'plus' : 'minus'}`}>{r.kind === 'deposit' ? '+' : '−'}{r.amount.toLocaleString('ko-KR')}</b>
                  </li>
                ))}
              </ul>
            ) : <p className="gr-empty">이번 달 기록이 아직 없어요</p>}
            <Link to="/history" className="gn-more" tabIndex={lobby ? 0 : -1}>가계부에서 보기 ›</Link>
          </GlassPanel>
        </aside>
        <aside className="gh-right">
          <GlassClock />
          <GlassPanel title="COUNTERS" icon={<LayoutGrid size={18} />}>
            <div className="gc-grid">
              {KEYS.map((k) => {
                const Icon = ICON[k]
                return (
                  <button key={k} className="gc-item" style={{ ['--c' as string]: COLOR[k] }} onClick={() => goTo(k)} tabIndex={lobby ? 0 : -1}>
                    <Icon size={20} /><span>{DESK[k].label}</span>
                  </button>
                )
              })}
              <Link className="gc-item" to="/history" tabIndex={lobby ? 0 : -1}><BookOpen size={20} /><span>가계부</span></Link>
              <Link className="gc-item" to="/report" tabIndex={lobby ? 0 : -1}><BarChart3 size={20} /><span>통계</span></Link>
              <Link className="gc-item" to="/" tabIndex={lobby ? 0 : -1}><DoorOpen size={20} /><span>정문</span></Link>
            </div>
          </GlassPanel>
          <GlassPanel title="BANK MAP" icon={<MapPin size={18} />}>
            <BankMap here={key ?? 'hall'} color={COLOR} />
          </GlassPanel>
        </aside>
      </div>

      <header className="hud-top">
        <div className="hud-bank">
          <div className="hud-name">{bank.owner_name} 은행</div>
          <div className={`hud-tier t-${bank.interior}`}>{tierName}</div>
        </div>
        <div className="hud-credits">
          <span className="hud-label">총 자산</span>
          <b className={`num ${bank.total_balance < 0 ? 'neg' : ''}`}>{won(total)}</b>
          <span className="hud-month">이번 달 <i className="in">+{bank.month.deposited.toLocaleString()}</i><i className="out">−{bank.month.robbed.toLocaleString()}</i></span>
        </div>
        <nav className="hud-nav">
          <Link to="/history" className="hud-btn" title="가계부"><BookOpen size={17} /><span>가계부</span></Link>
          <Link to="/report" className="hud-btn" title="비교"><BarChart3 size={17} /><span>비교</span></Link>
          <button className="hud-btn" title="로그아웃" aria-label="로그아웃" onClick={() => void signOut()}><LogOut size={17} /></button>
        </nav>
      </header>

      <div className="hud-bottom">
        {phase.t === 'idle' && <p className="hint">창구를 눌러 다가가세요</p>}
        {phase.t === 'menu' && (
          <div className="panel">
            <div className="panel-head">
              <span className="speaker" style={{ color: COLOR[phase.key] }}>{counters[phase.key]?.teller_name}</span>
              <span className="panel-bal">{counters[phase.key]?.name} 잔액 <b className="num">{won(counters[phase.key]?.balance ?? 0)}</b></span>
            </div>
            <p>{greeting(phase.key, kospi, mkt)}</p>
            {phase.key === 'investment' && (
              <button className="pf-strip" onClick={() => setPfOpen(true)}>
                <span>내 주식</span>
                {pf?.holdings.length
                  ? <><b className="num">{won(pf.total_value)}</b><i className={pf.total_pl >= 0 ? 'up' : 'down'}>{pf.total_pl >= 0 ? '+' : ''}{won(pf.total_pl)}</i></>
                  : <em>보유 종목을 등록하면 실시간 시세와 연결돼요 →</em>}
              </button>
            )}
            {error && <p className="err">{error}</p>}
            <div className="menu-actions">
              <button className="g-btn primary" onClick={() => setPhase({ t: 'form', key: phase.key, kind: 'deposit' })}>입금</button>
              <button className="g-btn danger" onClick={() => setPhase({ t: 'form', key: phase.key, kind: 'robbery' })}>털기 · 지출</button>
              <button className="g-btn ghost" onClick={() => setPhase({ t: 'idle' })}>물러나기</button>
            </div>
          </div>
        )}
        {raiding && (
          <div className="panel raid">
            <div className="objective">
              <b>강도 작전</b>
              <span>경찰봇 {drones.filter((d) => d.hp <= 0).length}/{drones.length}</span>
              <span>{tellerTarget?.kind === 'guard' ? `금고봇 장갑 ${tellerTarget.hp}/${GUARD_HP}` : `은행원봇 ${tellerTarget && tellerTarget.hp <= 0 ? '제압' : '저항 중'}`}</span>
              <span className="amt num">{won(phase.payload.amount)}</span>
            </div>
            <div className="menu-actions">
              <span className="hint-inline">조준선이 뜬 로봇을 눌러 사격</span>
              <button className="g-btn ghost" onClick={cancelRaid}>작전 취소</button>
            </div>
          </div>
        )}
        {phase.t === 'escape' && <p className="hint escape-hint">털린 돈이 은행 밖으로 빠져나가고 있어요…</p>}
        {phase.t === 'bill' && <p className="hint bill-hint">{phase.payload.item || phase.payload.category} {won(phase.payload.amount)} · {phase.out ? '떠나보내는 중…' : '은행원봇이 매달리고 있어요…'}</p>}
        {phase.t === 'talk' && <DialogueBox lines={phase.out.lines} onDone={endTalk} />}
      </div>

      {phase.t === 'loot' && (
        <div className="loot-banner lost"><span>금고가 털렸어요</span><b className="num">−{won(phase.out.amount)}</b></div>
      )}

      {pfOpen && <PortfolioSheet initial={pf} onClose={() => setPfOpen(false)} onChange={setPf} />}

      {phase.t === 'form' && (
        <TxSheet
          counter={counters[phase.key]} initialKind={phase.kind} categories={bank.categories} fixed={fixed} today={bank.today}
          onClose={() => setPhase({ t: 'menu', key: phase.key })}
          onSubmit={(kind, p) => submitForm(phase.key, kind, p)}
        />
      )}
    </div>
  )
}
