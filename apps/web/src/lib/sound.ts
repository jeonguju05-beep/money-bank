// 효과음: 파일 없이 WebAudio로 합성.
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new AudioContext())

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.15, slideTo?: number) {
  const c = ac()
  const o = c.createOscillator()
  const g = c.createGain()
  const t = c.currentTime + start
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g).connect(c.destination)
  o.start(t)
  o.stop(t + dur)
}

function noise(dur: number, gain: number, start = 0) {
  const c = ac()
  const len = Math.floor(c.sampleRate * dur)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
  const src = c.createBufferSource()
  const g = c.createGain()
  g.gain.value = gain
  src.buffer = buf
  src.connect(g).connect(c.destination)
  src.start(c.currentTime + start)
}

export const sound = {
  ding() { tone(880, 0, 0.3); tone(1318, 0.1, 0.45) },
  alarm() { [0, 0.3, 0.6].forEach((t) => { tone(740, t, 0.15, 'square', 0.05); tone(554, t + 0.15, 0.15, 'square', 0.05) }) },
  laser() { tone(1400, 0, 0.16, 'sawtooth', 0.07, 180) },
  zap() { tone(500, 0, 0.12, 'square', 0.03, 120) },
  hit() { noise(0.15, 0.35); tone(120, 0, 0.15, 'sine', 0.25, 50) },
  clang() { tone(320, 0, 0.25, 'triangle', 0.12, 260); noise(0.08, 0.25) },
  boom() { noise(0.6, 0.6); tone(80, 0, 0.6, 'sine', 0.35, 30) },
  coins() { for (let i = 0; i < 8; i++) tone(1500 + (i % 3) * 300, i * 0.06, 0.12, 'triangle', 0.06) },
  step() { tone(140, 0, 0.06, 'sine', 0.06) },
  open() { tone(220, 0, 0.6, 'sawtooth', 0.04, 880); tone(330, 0.15, 0.5, 'sine', 0.1, 1320) },
  blip() { tone(1200, 0, 0.05, 'square', 0.025) },
}
