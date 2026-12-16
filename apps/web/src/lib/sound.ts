// 효과음: 파일 없이 WebAudio로 합성.
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new AudioContext())

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.15) {
  const c = ac()
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(gain, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur)
}

function noise(dur: number, gain: number) {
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
  src.start()
}

export const sound = {
  ding() { tone(880, 0, 0.3); tone(1318, 0.1, 0.45) },
  alarm() { [0, 0.28].forEach((t) => { tone(740, t, 0.14, 'triangle', 0.08); tone(554, t + 0.14, 0.14, 'triangle', 0.08) }) },
  hit() { noise(0.18, 0.5); tone(90, 0, 0.18, 'sine', 0.3) },
  open() { tone(220, 0, 0.5, 'sawtooth', 0.05); tone(330, 0.15, 0.5, 'sine', 0.1) },
}
