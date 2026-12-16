import { BarChart3, BookOpen, Crown, Gem, LogOut, Zap } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { signOut } from '../auth'
import { useBank } from '../bank'
import TxSheet from '../components/TxSheet'
import DialogueBox from '../game/DialogueBox'
import { approach, dronePos, droneCount, useStageLayout, type Pt } from '../game/layout'
import { Coin, DataCube, GuardBot, PlayerBot, PoliceDrone, RobotDefs, TellerBot, type Face } from '../game/Robots'
import { api, post, type CounterKey, type Kind, type Kospi, type TxIn, type TxOut } from '../lib/api'
import { useCountUp, won } from '../lib/format'
import { sound } from '../lib/sound'

const COLOR: Record<CounterKey, string> = { investment: '#ff4fd8', savings: '#38bdf8', installment: '#a78bfa' }
const GUARD_HP = 10
const TAUNTS = [
  '…간지럽군.', '그게 다냐?', '장갑 손상 2%. 무의미하다.', '적금은 만기까지 안 열린다.', '기다리는 자가 이긴다.',
  '경고… 장갑 손상 60%.', '그만둬…! 이자가 날아간다…!', '시스템… 과열…', '이렇게까지… 해야 하나…', '금고… 개방…',
]

type Target = { id: string; kind: 'drone' | 'teller' | 'guard'; x: number; y: number; hp: number; max: number }
type Phase =
  | { t: 'idle' }
  | { t: 'walk'; key: CounterKey }
  | { t: 'menu'; key: CounterKey }
  | { t: 'form'; key: CounterKey; kind: Kind }
  | { t: 'deposit'; key: CounterKey }
  | { t: 'raid'; key: CounterKey; payload: TxIn }
  | { t: 'loot'; key: CounterKey; out: TxOut }
  | { t: 'talk'; key: CounterKey; out: TxOut }
type Beam = { id: number; a: Pt; b: Pt; enemy?: boolean }
type Spark = { id: number; p: Pt; big?: boolean }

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

function greeting(key: CounterKey, kospi: Kospi | null): string {
  if (key === 'investment') {
    if (!kospi?.available) return '시세 신호가 끊겼어요… 일단 웃는 가면을 쓸게요.'
    return kospi.direction === 'down'
      ? `코스피 ${kospi.change_pct}%… 오늘은 파란 우는 가면이에요. 흑.`
      : `코스피 +${kospi.change_pct}%! 빨간 웃는 가면 장착 완료. 투자하실래요?`
  }
  if (key === 'savings') return '어서 오세요. 데이터 큐브를 맡기시면 안전하게 보관해 드려요.'
  return '…적금 금고다. 만기 전엔 아무도 못 지나간다.'
}

export default function Hall() {
  const { bank, setBank } = useBank()
  const L = useStageLayout()
  const kospi = useKospi()
  const [phase, setPhase] = useState<Phase>({ t: 'idle' })
  const [targets, setTargets] = useState<Target[]>([])
  const [beams, setBeams] = useState<Beam[]>([])
  const [sparks, setSparks] = useState<Spark[]>([])
  const [aim, setAim] = useState(90)
  const [firing, setFiring] = useState(false)
  const [flinch, setFlinch] = useState(0)
  const [guardHit, setGuardHit] = useState(0)
  const [shake, setShake] = useState(false)
  const [error, setError] = useState('')
  const total = useCountUp(bank?.total_balance ?? 0, 1200)
  const sending = useRef(false)

  const key = phase.t === 'idle' ? null : phase.key
  const pad = key ? L.pads[key] : null
  const me = pad ? approach(L, pad) : { ...L.home, s: 1 }
  const ps = L.player * me.s
  const shoulder = { x: me.x + 58 * ps, y: me.y - 158 * ps }

  // ---------- 이펙트 ----------
  const addBeam = useCallback((a: Pt, b: Pt, enemy?: boolean) => {
    const id = ++uid
    setBeams((v) => [...v, { id, a, b, enemy }])
    setTimeout(() => setBeams((v) => v.filter((x) => x.id !== id)), 180)
  }, [])
  const addSpark = useCallback((p: Pt, big?: boolean) => {
    const id = ++uid
    setSparks((v) => [...v, { id, p, big }])
    setTimeout(() => setSparks((v) => v.filter((x) => x.id !== id)), big ? 900 : 450)
  }, [])

  // ---------- 이동 ----------
  function goTo(k: CounterKey) {
    if (!(phase.t === 'idle' || phase.t === 'menu') || (phase.t === 'menu' && phase.key === k)) return
    setError('')
    setPhase({ t: 'walk', key: k })
    sound.step()
    setTimeout(() => setPhase({ t: 'menu', key: k }), 750)
  }

  // ---------- 서버 기록 ----------
  const record = useCallback(async (k: CounterKey, kind: Kind, payload: TxIn): Promise<TxOut> => {
    const out = await post<TxOut>(`/counters/${k}/${kind}`, payload)
    setBank({
      ...bank!,
      counters: bank!.counters.map((c) => (c.key === k ? { ...c, balance: out.balance } : c)),
      month: { deposited: out.month_deposited, robbed: out.month_robbed, net: out.month_deposited - out.month_robbed },
      total_balance: out.total_balance,
      interior: out.interior,
    })
    return out
  }, [bank, setBank])

  async function submitForm(k: CounterKey, kind: Kind, payload: TxIn) {
    if (kind === 'deposit') {
      const out = await record(k, kind, payload)
      setPhase({ t: 'deposit', key: k })
      setTimeout(() => { sound.ding(); setPhase({ t: 'talk', key: k, out }) }, 1100)
      return
    }
    // 털기: 작전 시작. 다 쓰러뜨려야 기록된다.
    const p = L.pads[k]
    const n = droneCount(payload.amount)
    const list: Target[] = Array.from({ length: n }, (_, i) => ({ id: `d${i}`, kind: 'drone', ...dronePos(L, p, i), hp: 1, max: 1 }))
    list.push(k === 'installment'
      ? { id: 'g', kind: 'guard', x: p.x, y: p.y - 150 * L.scale, hp: GUARD_HP, max: GUARD_HP }
      : { id: 't', kind: 'teller', x: p.x, y: p.y - 100 * L.scale, hp: 1, max: 1 })
    setTargets(list)
    setPhase({ t: 'raid', key: k, payload })
    sound.alarm()
  }

  function shoot(t: Target) {
    if (phase.t !== 'raid' || t.hp <= 0) return
    const ang = (Math.atan2(t.y - shoulder.y, t.x - shoulder.x) * 180) / Math.PI
    const muzzle = { x: shoulder.x + Math.cos((ang * Math.PI) / 180) * 120 * ps, y: shoulder.y + Math.sin((ang * Math.PI) / 180) * 120 * ps }
    setAim(ang)
    setFiring(true)
    setTimeout(() => setFiring(false), 90)
    sound.laser()
    addBeam(muzzle, t)
    const left = t.hp - 1
    setTargets((v) => v.map((x) => (x.id === t.id ? { ...x, hp: left } : x)))
    if (t.kind === 'guard') {
      setGuardHit((h) => h + 1)
      if (left > 0) sound.clang()
    }
    addSpark({ x: t.x + (Math.random() - 0.5) * 30, y: t.y + (Math.random() - 0.5) * 30 }, left <= 0)
    if (left <= 0) { sound.boom(); setShake(true); setTimeout(() => setShake(false), 450) } else if (t.kind !== 'guard') sound.hit()
  }

  // 모두 쓰러지면 금고 개방 → 기록
  useEffect(() => {
    if (phase.t !== 'raid' || targets.length === 0 || targets.some((t) => t.hp > 0) || sending.current) return
    sending.current = true
    const { key: k, payload } = phase
    const timer = setTimeout(() => {
      record(k, 'robbery', payload)
        .then((out) => {
          sound.coins()
          setPhase({ t: 'loot', key: k, out })
          setTimeout(() => setPhase({ t: 'talk', key: k, out }), 2000)
        })
        .catch((e: Error) => { setError(e.message); setTargets([]); setPhase({ t: 'menu', key: k }) })
        .finally(() => { sending.current = false })
    }, 700)
    return () => clearTimeout(timer)
  }, [phase, targets, record])

  // 경찰봇 반격 (연출)
  const latest = useRef({ targets, me, ps })
  latest.current = { targets, me, ps }
  useEffect(() => {
    if (phase.t !== 'raid') return
    const t = setInterval(() => {
      const alive = latest.current.targets.filter((x) => x.kind === 'drone' && x.hp > 0)
      if (!alive.length) return
      const d = alive[Math.floor(Math.random() * alive.length)]
      const m = latest.current
      addBeam({ x: d.x, y: d.y + 30 }, { x: m.me.x + (Math.random() - 0.5) * 60, y: m.me.y - 150 * m.ps }, true)
      sound.zap()
      setFlinch(Date.now())
    }, 1250)
    return () => clearInterval(t)
  }, [phase.t, addBeam])

  function cancelRaid() {
    if (phase.t !== 'raid' || sending.current) return
    setTargets([])
    setAim(90)
    setPhase({ t: 'menu', key: phase.key })
  }

  function endTalk() {
    setTargets([])
    setAim(90)
    setPhase({ t: 'idle' })
  }

  if (!bank) return null

  // ---------- 화면 상태 계산 ----------
  const raiding = phase.t === 'raid'
  const robbedKey = (phase.t === 'loot' || (phase.t === 'talk' && phase.out.kind === 'robbery')) ? phase.key : null
  const happyKey = phase.t === 'deposit' || (phase.t === 'talk' && phase.out.kind === 'deposit') ? phase.key : null
  const tellerTarget = targets.find((t) => t.kind !== 'drone')

  function faceFor(k: CounterKey): Face {
    if (robbedKey === k || (raiding && phase.key === k && tellerTarget && tellerTarget.hp <= 0)) return 'down'
    if (raiding && phase.key === k) return 'scared'
    if (happyKey === k) return 'happy'
    if (k === 'investment') return kospi?.available && kospi.direction === 'down' ? 'cry-mask' : 'smile-mask'
    return 'idle'
  }
  const guardState = targets.find((t) => t.kind === 'guard')
  const guardHp = guardState ? guardState.hp : robbedKey === 'installment' ? 0 : GUARD_HP
  const tier = bank.interior
  const TierIcon = tier === 'high' ? Crown : tier === 'mid' ? Gem : Zap
  const tierName = { high: '프리미엄 섹터', mid: '스탠다드 섹터', low: '절전 모드' }[tier]
  const counters = Object.fromEntries(bank.counters.map((c) => [c.key, c]))
  const drones = targets.filter((t) => t.kind === 'drone')

  return (
    <div className={`hall ${raiding ? 'raiding' : ''}`}>
      {/* ---------- 상단 HUD ---------- */}
      <header className="hud-top">
        <div className="hud-bank">
          <div className="hud-name">{bank.owner_name} 은행</div>
          <div className={`hud-tier t-${tier}`}><TierIcon size={12} />{tierName}</div>
        </div>
        <div className="hud-credits">
          <span className="hud-label">TOTAL CREDITS</span>
          <b className={`num ${bank.total_balance < 0 ? 'neg' : ''}`}>{won(total)}</b>
          <span className="hud-month">이번 달 <i className="in">+{bank.month.deposited.toLocaleString()}</i> <i className="out">−{bank.month.robbed.toLocaleString()}</i></span>
        </div>
        <nav className="hud-nav">
          <Link to="/history" className="hud-btn" title="가계부"><BookOpen size={18} /><span>가계부</span></Link>
          <Link to="/report" className="hud-btn" title="비교"><BarChart3 size={18} /><span>비교</span></Link>
          <button className="hud-btn" title="로그아웃" onClick={() => void signOut()}><LogOut size={18} /></button>
        </nav>
      </header>

      {/* ---------- 무대 ---------- */}
      <svg
        className={`stage ${shake ? 'shake' : ''}`} viewBox={`0 0 ${L.w} ${L.h}`} preserveAspectRatio="xMidYMid meet"
        role="application" aria-label="은행 홀. 창구 발판을 눌러 이동하세요."
      >
        <RobotDefs />
        {(Object.keys(L.pads) as CounterKey[]).map((k) => {
          const p = L.pads[k]
          const c = counters[k]
          const color = COLOR[k]
          const isGuard = k === 'installment'
          const active = key === k
          const plateY = p.y - (isGuard ? 315 : 262) * L.scale
          return (
            <g key={k}>
              {/* 발판 */}
              <g className={`pad ${active ? 'active' : ''}`} onClick={() => goTo(k)} transform={`translate(${p.x} ${p.y})`}>
                <ellipse rx={120 * L.scale} ry={30 * L.scale} fill={color} opacity={0.12} />
                <ellipse rx={120 * L.scale} ry={30 * L.scale} fill="none" stroke={color} strokeWidth={2.5} filter="url(#glow)" />
                <ellipse rx={92 * L.scale} ry={22 * L.scale} fill="none" stroke={color} strokeWidth={1.5} strokeDasharray="10 8" className="pad-ring" opacity={0.8} />
                <ellipse rx={150 * L.scale} ry={38 * L.scale} fill="transparent" />
              </g>
              <g transform={`translate(${p.x} ${p.y}) scale(${L.scale})`} onClick={() => goTo(k)} className="pad-bot">
                {isGuard
                  ? <GuardBot hp={guardHp} max={GUARD_HP} down={guardHp <= 0} hit={guardHit} />
                  : <TellerBot color={color} face={faceFor(k)} down={faceFor(k) === 'down'} />}
              </g>
              {/* 홀로그램 명패 */}
              <g transform={`translate(${p.x} ${plateY}) scale(${L.tall ? 1.35 : 1})`} className="plate" onClick={() => goTo(k)}>
                <rect x={-104} y={-30} width={208} height={k === 'investment' && kospi?.available ? 74 : 56} rx={12} fill="#120a2e" fillOpacity={0.72} stroke={color} strokeOpacity={0.7} />
                <text y={-8} textAnchor="middle" className="plate-name">{c?.name}</text>
                <text y={15} textAnchor="middle" className="plate-bal num" fill={(c?.balance ?? 0) < 0 ? '#ff4d8d' : color}>{won(c?.balance ?? 0)}</text>
                {k === 'investment' && kospi?.available && (
                  <text y={36} textAnchor="middle" className="plate-kospi" fill={kospi.direction === 'down' ? '#60a5fa' : '#ff4d6d'}>
                    KOSPI {kospi.price?.toLocaleString('ko-KR', { maximumFractionDigits: 0 })} {kospi.direction === 'down' ? '▼' : '▲'}{Math.abs(kospi.change_pct ?? 0)}%
                  </text>
                )}
              </g>
              {/* 금고봇 도발 */}
              {isGuard && raiding && phase.key === k && guardState && guardHit > 0 && (
                <g transform={`translate(${p.x} ${plateY - 54})`} key={guardHit}><g className="taunt">
                  <rect x={-130} y={-22} width={260} height={36} rx={18} fill="#2a0b3d" stroke="#ff4fd8" />
                  <text y={2} textAnchor="middle">{TAUNTS[Math.min(guardHit, GUARD_HP) - 1]}</text>
                </g></g>
              )}
            </g>
          )
        })}

        {/* 경찰봇 */}
        {drones.map((d, i) => (
          <g key={d.id} className="drone-wrap" style={{ animationDelay: `${i * 0.15}s` }}>
            <g transform={`translate(${d.x} ${d.y}) scale(${L.scale * 1.1})`}>
              <PoliceDrone down={d.hp <= 0} />
            </g>
          </g>
        ))}

        {/* 입금: 데이터 큐브 전달 */}
        {phase.t === 'deposit' && pad && (
          <g className="fly" style={{ ['--dx' as string]: `${pad.x - me.x}px`, ['--dy' as string]: `${pad.y - 120 * L.scale - (me.y - 150 * ps)}px` }}>
            <g transform={`translate(${me.x} ${me.y - 150 * ps}) scale(1.6)`}><DataCube /></g>
          </g>
        )}

        {/* 플레이어 강도봇 */}
        <g className="player-move" style={{ transform: `translate(${me.x}px, ${me.y}px) scale(${ps})` }}>
          <PlayerBot aim={aim} firing={firing} walking={phase.t === 'walk'} flinch={flinch} />
        </g>

        {/* 털린 돈: 동전이 쏟아져 플레이어에게 */}
        {phase.t === 'loot' && pad && Array.from({ length: 14 }, (_, i) => {
          const from = { x: pad.x + ((i * 37) % 80) - 40, y: pad.y - 110 * L.scale - ((i * 23) % 40) }
          return (
            <g key={i} className="fly coin" style={{ animationDelay: `${i * 0.07}s`, ['--dx' as string]: `${me.x - from.x}px`, ['--dy' as string]: `${me.y - 140 * ps - from.y}px` }}>
              <g transform={`translate(${from.x} ${from.y})`}><Coin /></g>
            </g>
          )
        })}

        {/* 레이저·불꽃 */}
        {beams.map((b) => (
          <g key={b.id} className="beam">
            <line x1={b.a.x} y1={b.a.y} x2={b.b.x} y2={b.b.y} stroke={b.enemy ? '#ff2d55' : '#ff4fd8'} strokeWidth={b.enemy ? 4 : 9} strokeLinecap="round" opacity={0.5} filter="url(#glow)" />
            <line x1={b.a.x} y1={b.a.y} x2={b.b.x} y2={b.b.y} stroke="#fff" strokeWidth={b.enemy ? 1.5 : 3} strokeLinecap="round" />
          </g>
        ))}
        {sparks.map((s) => (
          <g key={s.id} transform={`translate(${s.p.x} ${s.p.y})`} className={`spark ${s.big ? 'big' : ''}`}>
            <circle r={s.big ? 46 : 20} fill="#ffd36b" opacity={0.85} filter="url(#glow)" />
            {Array.from({ length: 8 }, (_, i) => (
              <line key={i} x1={0} y1={0} x2={Math.cos((i * Math.PI) / 4) * (s.big ? 70 : 34)} y2={Math.sin((i * Math.PI) / 4) * (s.big ? 70 : 34)} stroke="#fff" strokeWidth={3} strokeLinecap="round" />
            ))}
          </g>
        ))}

        {/* 사격 판정 (보이지 않는 큰 원) */}
        {raiding && targets.filter((t) => t.hp > 0).map((t) => (
          <g key={t.id} className="hitbox" onClick={() => shoot(t)}>
            <circle cx={t.x} cy={t.y} r={(t.kind === 'guard' ? 120 : t.kind === 'teller' ? 85 : 60) * L.scale} fill="transparent" />
            <g transform={`translate(${t.x} ${t.y})`} pointerEvents="none"><g className="reticle">
              <circle r={26} fill="none" stroke="#ff2d55" strokeWidth={2} strokeDasharray="6 6" />
              <path d="M-36 0h14M22 0h14M0 -36v14M0 22v14" stroke="#ff2d55" strokeWidth={2} />
            </g></g>
          </g>
        ))}
      </svg>

      {raiding && <div className="alarm" />}

      {/* ---------- 하단 패널 ---------- */}
      <div className="hud-bottom">
        {phase.t === 'idle' && <p className="hint">빛나는 발판을 눌러 강도봇 <b>R-00</b>을 창구로 이동하세요</p>}
        {phase.t === 'menu' && (
          <div className="panel menu">
            <span className="speaker" style={{ color: COLOR[phase.key] }}>{counters[phase.key]?.teller_name}</span>
            <p>{greeting(phase.key, kospi)}</p>
            {error && <p className="err">{error}</p>}
            <div className="menu-actions">
              <button className="g-btn cyan" onClick={() => setPhase({ t: 'form', key: phase.key, kind: 'deposit' })}>큐브 입금</button>
              <button className="g-btn red" onClick={() => setPhase({ t: 'form', key: phase.key, kind: 'robbery' })}>털기 (지출)</button>
              <button className="g-btn ghost" onClick={() => setPhase({ t: 'idle' })}>물러나기</button>
            </div>
          </div>
        )}
        {raiding && (
          <div className="panel raid">
            <div className="objective">
              <b>⚠ 강도 작전</b>
              <span>경찰봇 {drones.filter((d) => d.hp <= 0).length}/{drones.length}</span>
              <span>{tellerTarget?.kind === 'guard' ? `금고봇 장갑 ${tellerTarget.hp}/${GUARD_HP}` : `은행원봇 ${tellerTarget && tellerTarget.hp <= 0 ? '제압' : '대기'}`}</span>
              <span className="amt num">{won(phase.payload.amount)}</span>
            </div>
            <div className="menu-actions">
              <span className="hint">조준선을 눌러 사격하세요</span>
              <button className="g-btn ghost" onClick={cancelRaid}>작전 취소 (기록 안 함)</button>
            </div>
          </div>
        )}
        {phase.t === 'talk' && <DialogueBox lines={phase.out.lines} onDone={endTalk} />}
      </div>

      {phase.t === 'loot' && (
        <div className="loot-banner"><span>탈취 성공</span><b className="num">{won(phase.out.amount)}</b></div>
      )}

      {phase.t === 'form' && (
        <TxSheet
          counter={counters[phase.key]} initialKind={phase.kind} categories={bank.categories} today={bank.today}
          onClose={() => setPhase({ t: 'menu', key: phase.key })}
          onSubmit={(kind, p) => submitForm(phase.key, kind, p)}
        />
      )}
    </div>
  )
}
