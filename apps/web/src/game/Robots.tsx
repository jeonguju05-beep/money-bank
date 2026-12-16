/* 가상공간의 로봇들. 모두 SVG, 발(또는 호버 받침) 중심이 (0,0). */

export type Face = 'idle' | 'happy' | 'scared' | 'down' | 'angry' | 'smile-mask' | 'cry-mask'

/** 로봇이 쓰는 그라데이션·글로우. 로봇을 그리는 SVG마다 한 번 넣는다. */
export function RobotDefs() {
  return (
    <defs>
      <linearGradient id="chrome" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f4f1ff" />
        <stop offset=".45" stopColor="#bdb6e8" />
        <stop offset="1" stopColor="#6d64a8" />
      </linearGradient>
      <linearGradient id="gunmetal" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#4a4370" />
        <stop offset=".5" stopColor="#272143" />
        <stop offset="1" stopColor="#14102a" />
      </linearGradient>
      <linearGradient id="armor" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#8f86c9" />
        <stop offset=".5" stopColor="#4b3f8f" />
        <stop offset="1" stopColor="#231b4d" />
      </linearGradient>
      <radialGradient id="visor" cx="50%" cy="30%" r="80%">
        <stop offset="0" stopColor="#1d1240" />
        <stop offset="1" stopColor="#05020f" />
      </radialGradient>
      <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="4" result="b" />
        <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
      <filter id="bigglow" x="-100%" y="-100%" width="300%" height="300%">
        <feGaussianBlur stdDeviation="10" />
      </filter>
    </defs>
  )
}

/** 얼굴 화면 (cx, cy 중심, 폭 약 56) */
function FaceScreen({ face, color, cy }: { face: Face; color: string; cy: number }) {
  const s = { stroke: color, strokeWidth: 5, strokeLinecap: 'round' as const, fill: 'none', filter: 'url(#glow)' }
  switch (face) {
    case 'happy':
      return <g {...s}><path d={`M-20 ${cy + 2} q7 -10 14 0`} /><path d={`M6 ${cy + 2} q7 -10 14 0`} /></g>
    case 'scared':
      return (
        <g {...s} strokeWidth={4}>
          <circle cx={-13} cy={cy - 2} r={6} /><circle cx={13} cy={cy - 2} r={6} />
          <ellipse cx={0} cy={cy + 13} rx={5} ry={4} />
        </g>
      )
    case 'down':
      return (
        <g {...s} stroke="#ff4d6d" strokeWidth={4}>
          <path d={`M-19 ${cy - 8} l12 12 m0 -12 l-12 12`} /><path d={`M7 ${cy - 8} l12 12 m0 -12 l-12 12`} />
        </g>
      )
    case 'angry':
      return (
        <g filter="url(#glow)">
          <path d={`M-24 ${cy - 8} L-4 ${cy}  L-4 ${cy + 4} L-24 ${cy - 2}Z`} fill={color} />
          <path d={`M24 ${cy - 8} L4 ${cy} L4 ${cy + 4} L24 ${cy - 2}Z`} fill={color} />
        </g>
      )
    case 'smile-mask':
    case 'cry-mask': {
      const up = face === 'smile-mask'
      const m = up ? '#ff3366' : '#3d8ef0'
      return (
        <g>
          <path d={`M-27 ${cy - 14} Q0 ${cy - 24} 27 ${cy - 14} Q30 ${cy + 8} 0 ${cy + 20} Q-30 ${cy + 8} -27 ${cy - 14}Z`} fill={m} filter="url(#glow)" />
          {up ? (
            <g stroke="#1a0612" strokeWidth={4} strokeLinecap="round" fill="none">
              <path d={`M-18 ${cy - 3} q6 -8 12 0`} /><path d={`M6 ${cy - 3} q6 -8 12 0`} />
              <path d={`M-12 ${cy + 7} q12 11 24 0`} />
            </g>
          ) : (
            <g stroke="#06142a" strokeWidth={4} strokeLinecap="round" fill="none">
              <path d={`M-18 ${cy - 6} q6 7 12 0`} /><path d={`M6 ${cy - 6} q6 7 12 0`} />
              <path d={`M-11 ${cy + 13} q11 -9 22 0`} />
            </g>
          )}
          {!up && <path d={`M-12 ${cy + 1} q-3 6 0 9 q3 -3 0 -9Z`} fill="#9fe8ff" className="tear" />}
        </g>
      )
    }
    default:
      return (
        <g fill={color} filter="url(#glow)" className="blink">
          <rect x={-19} y={cy - 9} width={10} height={17} rx={5} />
          <rect x={9} y={cy - 9} width={10} height={17} rx={5} />
        </g>
      )
  }
}

/** 은행원봇: 다리 없이 떠 있는 안드로이드. 높이 약 205. */
export function TellerBot({ color, face, down }: { color: string; face: Face; down?: boolean }) {
  return (
    <g className={`bot teller ${down ? 'is-down' : ''}`}>
      <ellipse cx={0} cy={0} rx={50} ry={13} fill={color} opacity={0.45} filter="url(#bigglow)" />
      <g className="hover">
        <path d="M-16 -36 L16 -36 L9 -14 L-9 -14Z" fill="url(#gunmetal)" />
        <ellipse cx={0} cy={-12} rx={9} ry={4} fill={color} filter="url(#glow)" className="thrust" />
        {/* 팔 */}
        <g className="arm-l"><rect x={-62} y={-122} width={17} height={64} rx={8.5} fill="url(#chrome)" transform="rotate(14 -53 -122)" />
          <circle cx={-46} cy={-60} r={10} fill="url(#gunmetal)" stroke={color} strokeWidth={1.5} /></g>
        <g className="arm-r"><rect x={45} y={-122} width={17} height={64} rx={8.5} fill="url(#chrome)" transform="rotate(-14 53 -122)" />
          <circle cx={46} cy={-60} r={10} fill="url(#gunmetal)" stroke={color} strokeWidth={1.5} /></g>
        {/* 몸통 */}
        <path d="M-42 -124 Q-46 -66 -22 -38 L22 -38 Q46 -66 42 -124 Q0 -136 -42 -124Z" fill="url(#chrome)" stroke={color} strokeOpacity={0.7} strokeWidth={1.5} />
        <path d="M-30 -118 Q0 -126 30 -118" stroke="#fff" strokeOpacity={0.7} strokeWidth={2} fill="none" />
        <rect x={-22} y={-108} width={44} height={42} rx={11} fill="url(#visor)" stroke={color} strokeOpacity={0.8} />
        <circle cx={0} cy={-87} r={10} fill={color} filter="url(#glow)" className="core" />
        <path d="M-14 -55 h28" stroke={color} strokeWidth={3} strokeLinecap="round" opacity={0.7} />
        {/* 목·머리 */}
        <rect x={-10} y={-142} width={20} height={14} rx={4} fill="url(#gunmetal)" />
        <rect x={-40} y={-202} width={80} height={64} rx={24} fill="url(#chrome)" stroke={color} strokeOpacity={0.7} strokeWidth={1.5} />
        <rect x={-46} y={-182} width={8} height={22} rx={3} fill={color} filter="url(#glow)" />
        <rect x={38} y={-182} width={8} height={22} rx={3} fill={color} filter="url(#glow)" />
        <rect x={-31} y={-192} width={62} height={44} rx={16} fill="url(#visor)" />
        <path d="M-24 -188 Q0 -194 24 -188" stroke="#fff" strokeOpacity={0.25} strokeWidth={3} fill="none" />
        <FaceScreen face={face} color={color} cy={-170} />
        <line x1={0} y1={-202} x2={0} y2={-220} stroke="url(#chrome)" strokeWidth={3} />
        <circle cx={0} cy={-223} r={5} fill={color} filter="url(#glow)" className="beacon" />
      </g>
    </g>
  )
}

/** 금고봇 G-10: 적금 창구를 지키는 중장갑 로봇. 높이 약 260. */
export function GuardBot({ hp, max, down, hit }: { hp: number; max: number; down?: boolean; hit?: number }) {
  const rage = hp > 0 && hp <= 3
  const eye = down ? '#5b5480' : rage ? '#ff2d55' : '#ff4fd8'
  return (
    <g className={`bot guard ${down ? 'is-down' : ''} ${rage ? 'rage' : ''}`}>
      <ellipse cx={0} cy={0} rx={86} ry={16} fill="#a78bfa" opacity={0.4} filter="url(#bigglow)" />
      <g className="guard-body" key={hit}>
        {/* 다리 */}
        <path d="M-50 -78 h34 l4 66 h-44Z" fill="url(#armor)" stroke="#a78bfa" strokeOpacity={0.5} />
        <path d="M16 -78 h34 l6 66 h-44Z" fill="url(#armor)" stroke="#a78bfa" strokeOpacity={0.5} />
        <rect x={-62} y={-14} width={56} height={16} rx={6} fill="url(#gunmetal)" />
        <rect x={8} y={-14} width={56} height={16} rx={6} fill="url(#gunmetal)" />
        <rect x={-46} y={-52} width={26} height={8} rx={3} fill="#a78bfa" opacity={0.7} />
        <rect x={20} y={-52} width={26} height={8} rx={3} fill="#a78bfa" opacity={0.7} />
        {/* 팔 */}
        <rect x={-112} y={-198} width={38} height={104} rx={18} fill="url(#armor)" transform="rotate(8 -93 -198)" />
        <rect x={74} y={-198} width={38} height={104} rx={18} fill="url(#armor)" transform="rotate(-8 93 -198)" />
        <rect x={-122} y={-104} width={48} height={42} rx={14} fill="url(#gunmetal)" stroke="#a78bfa" strokeOpacity={0.6} />
        <rect x={74} y={-104} width={48} height={42} rx={14} fill="url(#gunmetal)" stroke="#a78bfa" strokeOpacity={0.6} />
        {/* 몸통 */}
        <path d="M-78 -214 L78 -214 L60 -120 L36 -80 L-36 -80 L-60 -120Z" fill="url(#armor)" stroke="#c4b5fd" strokeOpacity={0.6} strokeWidth={1.5} />
        <path d="M-66 -206 L66 -206" stroke="#fff" strokeOpacity={0.4} strokeWidth={2} />
        {/* 가슴 금고 문장 */}
        <circle cx={0} cy={-150} r={30} fill="url(#visor)" stroke="#a78bfa" strokeWidth={2} />
        <circle cx={0} cy={-150} r={20} fill="none" stroke={eye} strokeWidth={3} strokeDasharray="6 5" filter="url(#glow)" className="dial" />
        <rect x={-7} y={-156} width={14} height={12} rx={2} fill={eye} filter="url(#glow)" />
        <text x={0} y={-94} textAnchor="middle" fontSize={13} fontWeight={800} fill="#c4b5fd" fontFamily="Orbitron, sans-serif" letterSpacing={2}>G-10</text>
        {/* 어깨 */}
        <path d="M-118 -186 Q-118 -232 -72 -228 L-60 -196 Q-90 -186 -118 -186Z" fill="url(#chrome)" stroke="#a78bfa" />
        <path d="M118 -186 Q118 -232 72 -228 L60 -196 Q90 -186 118 -186Z" fill="url(#chrome)" stroke="#a78bfa" />
        {/* 머리 (어깨 사이에 파묻힘) */}
        <rect x={-30} y={-258} width={60} height={48} rx={14} fill="url(#armor)" stroke="#c4b5fd" strokeOpacity={0.6} />
        <rect x={-24} y={-242} width={48} height={12} rx={6} fill={eye} filter="url(#glow)" className="guard-eye" />
      </g>
      {/* 체력 막대 */}
      {!down && (
        <g transform="translate(0 -282)">
          {Array.from({ length: max }, (_, i) => (
            <rect key={i} x={-max * 7 + i * 14} y={0} width={11} height={6} rx={2} fill={i < hp ? (rage ? '#ff2d55' : '#a78bfa') : '#2a2350'} />
          ))}
        </g>
      )}
    </g>
  )
}

/** 경찰봇 드론. 중심이 (0,0). */
export function PoliceDrone({ down }: { down?: boolean }) {
  return (
    <g className={`bot drone ${down ? 'is-down' : ''}`}>
      <g className="drone-body">
        <ellipse cx={-44} cy={-6} rx={22} ry={5} fill="#c4b5fd" opacity={0.35} className="rotor" />
        <ellipse cx={44} cy={-6} rx={22} ry={5} fill="#c4b5fd" opacity={0.35} className="rotor" />
        <rect x={-44} y={-4} width={88} height={6} rx={3} fill="url(#gunmetal)" />
        <circle cx={0} cy={0} r={27} fill="url(#chrome)" stroke="#8ab4ff" strokeOpacity={0.7} />
        <path d="M-27 0 h54" stroke="#1d4ed8" strokeWidth={6} />
        <circle cx={0} cy={4} r={12} fill="url(#visor)" />
        <circle cx={0} cy={4} r={5} fill={down ? '#5b5480' : '#ff2d55'} filter="url(#glow)" />
        <rect x={-13} y={-36} width={11} height={9} rx={3} fill="#ff2d55" className="siren-r" />
        <rect x={2} y={-36} width={11} height={9} rx={3} fill="#3d8ef0" className="siren-b" />
        <rect x={-4} y={24} width={8} height={16} rx={3} fill="url(#gunmetal)" />
        <text x={0} y={-12} textAnchor="middle" fontSize={8} fontWeight={800} fill="#1d4ed8" fontFamily="Orbitron, sans-serif">POLICE</text>
      </g>
    </g>
  )
}

/** 플레이어(강도봇). 뒷모습. 발 중심 (0,0), 높이 약 250. aim: 오른팔 각도(도). 90 = 아래로 늘어뜨림. */
export function PlayerBot({ aim, firing, walking, flinch }: { aim: number; firing?: boolean; walking?: boolean; flinch?: number }) {
  return (
    <g className={`bot player ${walking ? 'walking' : ''}`}>
      <ellipse cx={0} cy={0} rx={60} ry={12} fill="#000" opacity={0.4} />
      <g className="player-body" key={flinch}>
        {/* 다리 */}
        <g className="leg-l"><path d="M-34 -70 h26 l-2 64 h-24Z" fill="url(#gunmetal)" /><rect x={-38} y={-10} width={34} height={10} rx={4} fill="#14102a" /></g>
        <g className="leg-r"><path d="M8 -70 h26 l2 64 h-26Z" fill="url(#gunmetal)" /><rect x={4} y={-10} width={34} height={10} rx={4} fill="#14102a" /></g>
        {/* 왼팔 (늘어뜨림) */}
        <rect x={-80} y={-162} width={22} height={90} rx={11} fill="url(#gunmetal)" transform="rotate(10 -69 -162)" />
        {/* 몸통 (등) */}
        <path d="M-66 -168 Q-70 -110 -40 -70 L40 -70 Q70 -110 66 -168 Q0 -184 -66 -168Z" fill="url(#gunmetal)" stroke="#ff4fd8" strokeOpacity={0.35} />
        <path d="M0 -170 V-78" stroke="#ff4fd8" strokeWidth={3} filter="url(#glow)" opacity={0.9} />
        {[-150, -134, -118].map((y) => <path key={y} d={`M-40 ${y} h22 M18 ${y} h22`} stroke="#ff4fd8" strokeOpacity={0.5} strokeWidth={2} />)}
        <rect x={-30} y={-108} width={60} height={26} rx={8} fill="#14102a" stroke="#ff4fd8" strokeOpacity={0.4} />
        <text x={0} y={-90} textAnchor="middle" fontSize={11} fontWeight={800} fill="#ff4fd8" fontFamily="Orbitron, sans-serif" letterSpacing={1}>R-00</text>
        {/* 머리 + 바이저 밴드 */}
        <rect x={-10} y={-188} width={20} height={16} rx={4} fill="#14102a" />
        <rect x={-36} y={-246} width={72} height={64} rx={26} fill="url(#gunmetal)" stroke="#8f86c9" strokeOpacity={0.4} />
        <rect x={-40} y={-226} width={80} height={14} rx={7} fill="#ff4fd8" filter="url(#glow)" opacity={0.95} />
        <path d="M-24 -240 Q0 -248 24 -240" stroke="#fff" strokeOpacity={0.25} strokeWidth={3} fill="none" />
        {/* 오른팔 + 블래스터 (어깨 기준 회전) */}
        <g transform={`translate(58 -158) rotate(${aim})`} className="aim-arm">
          <rect x={-10} y={-11} width={84} height={22} rx={11} fill="url(#gunmetal)" />
          <rect x={64} y={-14} width={34} height={20} rx={5} fill="#1b1535" stroke="#ff4fd8" strokeWidth={1.5} />
          <rect x={96} y={-9} width={22} height={9} rx={3} fill="#2a2350" />
          <circle cx={120} cy={-4.5} r={firing ? 10 : 3} fill="#ff4fd8" filter="url(#glow)" />
        </g>
      </g>
    </g>
  )
}

/** 홀로그램 동전 (₩). */
export function Coin() {
  return (
    <g>
      <polygon points="0,-16 14,-8 14,8 0,16 -14,8 -14,-8" fill="#ffd36b" stroke="#fff3c4" strokeWidth={2} filter="url(#glow)" />
      <text x={0} y={5} textAnchor="middle" fontSize={14} fontWeight={900} fill="#7a4a00">₩</text>
    </g>
  )
}

/** 데이터 큐브 (입금 때 건네는 돈). */
export function DataCube() {
  return (
    <g filter="url(#glow)">
      <polygon points="0,-18 18,-9 0,0 -18,-9" fill="#9be7ff" opacity={0.9} />
      <polygon points="-18,-9 0,0 0,20 -18,11" fill="#22a8e8" opacity={0.85} />
      <polygon points="18,-9 0,0 0,20 18,11" fill="#1677c7" opacity={0.85} />
    </g>
  )
}
