import { memo, useMemo } from 'react'
import type { Interior } from '../lib/api'

/** 고정 시드 난수 (화면을 다시 그려도 별 위치가 같게). */
function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

function Island({ x, y, s, gold, broken }: { x: number; y: number; s: number; gold?: boolean; broken?: boolean }) {
  const light = gold ? '#ffd36b' : '#7dd3fc'
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} className="island">
      {/* 폭포 */}
      {!broken && <rect x={34} y={10} width={6} height={260} fill="url(#fall)" opacity={0.8} />}
      {/* 아래 바위 */}
      <path d={broken ? 'M-120 0 L120 0 L70 70 L40 60 L10 150 L-20 70 L-70 90Z' : 'M-120 0 L120 0 L80 60 L40 90 L10 190 L-25 100 L-70 70Z'} fill="url(#rock)" />
      {broken && <path d="M-10 0 L5 40 L-5 70" stroke="#ff4d8d" strokeWidth={2} fill="none" opacity={0.7} />}
      {/* 윗면 */}
      <ellipse cx={0} cy={0} rx={122} ry={18} fill={broken ? '#3a2f5e' : '#2b6b6a'} />
      <ellipse cx={0} cy={-2} rx={116} ry={14} fill={broken ? '#4a3f70' : '#3fa58a'} opacity={0.8} />
      {/* 건물 */}
      {!broken && (
        <g fill="url(#tower)" stroke={light} strokeOpacity={0.5}>
          <rect x={-50} y={-90} width={18} height={90} />
          <rect x={-28} y={-130} width={22} height={130} />
          <path d="M-17 -150 L-6 -130 L-28 -130Z" />
          <rect x={-2} y={-70} width={26} height={70} />
          <circle cx={11} cy={-74} r={13} />
          <rect x={28} y={-104} width={14} height={104} />
        </g>
      )}
      {!broken && [[-41, -70], [-17, -110], [-17, -80], [11, -50], [35, -86], [35, -60]].map(([wx, wy], i) => (
        <rect key={i} x={wx - 3} y={wy} width={6} height={4} fill={light} className="window" style={{ animationDelay: `${i * 0.7}s` }} />
      ))}
      {/* 나무 */}
      <circle cx={70} cy={-22} r={broken ? 0 : 22} fill="#2f9e72" />
      <circle cx={88} cy={-14} r={broken ? 0 : 15} fill="#45b883" />
      <circle cx={-90} cy={-12} r={broken ? 6 : 14} fill={broken ? '#5b4b7a' : '#2f9e72'} />
    </g>
  )
}

function Skyline({ tier }: { tier: Interior }) {
  const r = rng(7)
  const blds = Array.from({ length: 34 }, (_, i) => {
    const w = 30 + r() * 46
    const h = 90 + r() * (i % 5 === 2 ? 330 : 190)
    return { x: i * 48 - 20, w, h }
  })
  const win = tier === 'high' ? '#ffd36b' : tier === 'mid' ? '#a5b4fc' : '#6b5fa0'
  return (
    <g className="skyline">
      {blds.map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={720 - b.h} width={b.w} height={b.h} fill="url(#bld)" stroke="#a78bfa" strokeOpacity={0.25} />
          {i % 5 === 2 && <rect x={b.x + b.w / 2 - 1.5} y={720 - b.h - 40} width={3} height={40} fill="#c4b5fd" opacity={0.6} />}
          <rect x={b.x + 6} y={730 - b.h} width={b.w - 12} height={b.h - 30} fill={`url(#wins-${tier})`} opacity={tier === 'low' ? 0.35 : 0.85} />
          {tier !== 'low' && <rect x={b.x} y={720 - b.h} width={b.w} height={2} fill={win} opacity={0.8} />}
        </g>
      ))}
    </g>
  )
}

function Cube({ x, y, size, delay, red }: { x: string; y: string; size: number; delay: number; red?: boolean }) {
  return (
    <div className={`holo-cube ${red ? 'red' : ''}`} style={{ left: x, top: y, width: size, height: size, animationDelay: `${delay}s`, ['--s' as string]: `${size}px` }}>
      <div className="cube-spin" style={{ animationDelay: `${-delay * 3}s` }}>
        {['f', 'b', 'l', 'r', 't', 'd'].map((f) => <i key={f} className={f} />)}
      </div>
    </div>
  )
}

/** 배경: 미래 가상공간. 은행 인테리어 등급에 따라 화려함이 바뀐다. */
function World({ tier = 'mid', dim }: { tier?: Interior; dim?: boolean }) {
  const stars = useMemo(() => {
    const r = rng(42)
    return Array.from({ length: 140 }, () => ({ x: r() * 1600, y: r() * 560, r: r() * 1.6 + 0.3, o: r() * 0.7 + 0.3 }))
  }, [])
  const high = tier === 'high'
  const low = tier === 'low'
  return (
    <div className={`world tier-${tier} ${dim ? 'dim' : ''}`} aria-hidden>
      <svg className="far" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
        <defs>
          <radialGradient id="planet" cx="35%" cy="35%" r="75%">
            <stop offset="0" stopColor="#c7b8ff" /><stop offset=".45" stopColor="#6d4fd8" /><stop offset="1" stopColor="#1c0f4a" />
          </radialGradient>
          <linearGradient id="rock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4b3a86" /><stop offset="1" stopColor="#140b33" stopOpacity="0" /></linearGradient>
          <linearGradient id="fall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#9be7ff" /><stop offset="1" stopColor="#9be7ff" stopOpacity="0" /></linearGradient>
          <linearGradient id="tower" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c9c2f5" /><stop offset="1" stopColor="#5a4ba6" /></linearGradient>
          <linearGradient id="bld" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a1b66" /><stop offset="1" stopColor="#0b0627" /></linearGradient>
          {(['high', 'mid', 'low'] as const).map((t) => (
            <pattern key={t} id={`wins-${t}`} width="10" height="14" patternUnits="userSpaceOnUse">
              <rect width="5" height="6" fill={t === 'high' ? '#ffd36b' : t === 'mid' ? '#8ab4ff' : '#5b4b8a'} opacity=".55" />
            </pattern>
          ))}
          <filter id="soft"><feGaussianBlur stdDeviation="30" /></filter>
        </defs>
        {/* 성운 */}
        <ellipse cx={420} cy={260} rx={520} ry={220} fill="#7c3aed" opacity={0.28} filter="url(#soft)" />
        <ellipse cx={1150} cy={420} rx={560} ry={200} fill="#2563eb" opacity={0.25} filter="url(#soft)" />
        {high && <ellipse cx={800} cy={160} rx={700} ry={120} fill="#f0abfc" opacity={0.18} filter="url(#soft)" className="aurora" />}
        {stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} className={i % 9 === 0 ? 'twinkle' : undefined} />)}
        {/* 행성 */}
        <g className="planet">
          <circle cx={1330} cy={170} r={low ? 90 : 125} fill="url(#planet)" />
          <circle cx={1330} cy={170} r={low ? 90 : 125} fill="none" stroke="#e9d5ff" strokeOpacity={0.5} strokeWidth={2} />
          {high && <ellipse cx={1330} cy={175} rx={210} ry={30} fill="none" stroke="#ffd36b" strokeOpacity={0.6} strokeWidth={4} transform="rotate(-14 1330 175)" />}
        </g>
        {/* 떠 있는 섬 */}
        <Island x={low ? 360 : 300} y={210} s={low ? 0.8 : 1} gold={high} broken={low} />
        {!low && <Island x={1020} y={300} s={0.8} gold={high} />}
        {high && <Island x={700} y={120} s={0.6} gold />}
        {/* 돔 */}
        {!low && <path d="M520 720 Q800 330 1080 720" fill="#7c3aed" fillOpacity={0.06} stroke="#c4b5fd" strokeOpacity={0.35} strokeDasharray="4 8" />}
        <Skyline tier={tier} />
      </svg>
      <div className="floor"><div className="grid" /></div>
      <div className="cubes">
        <Cube x="6%" y="20%" size={46} delay={0} red={low} />
        <Cube x="86%" y="44%" size={58} delay={1.4} red={low} />
        {!low && <Cube x="14%" y="58%" size={34} delay={2.1} />}
        {!low && <Cube x="74%" y="16%" size={30} delay={0.8} />}
        {high && <Cube x="46%" y="8%" size={26} delay={1.7} />}
        {high && <Cube x="93%" y="70%" size={40} delay={2.6} />}
      </div>
      {low && <div className="glitch" />}
      <div className="vignette" />
    </div>
  )
}

export default memo(World)
