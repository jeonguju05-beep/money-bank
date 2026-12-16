// 임시 효과음: 파일 없이 WebAudio로 합성. 나중에 static/sounds/ 파일로 교체.
const Sound = (() => {
  let ctx;
  const ac = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());

  function tone(freq, start, dur, type = "sine", gain = 0.2) {
    const c = ac();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, c.currentTime + start);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + start + dur);
    o.connect(g).connect(c.destination);
    o.start(c.currentTime + start);
    o.stop(c.currentTime + start + dur);
  }

  return {
    ding() { tone(880, 0, 0.35); tone(1318, 0.12, 0.5); },
    coin() { tone(1567, 0, 0.08, "square", 0.08); tone(2093, 0.07, 0.15, "square", 0.08); },
    bang() {
      tone(1400, 0, 0.12, "sawtooth", 0.06); tone(700, 0.02, 0.14, "square", 0.05); // 레이저 '퓨웅'

      const c = ac();
      const len = c.sampleRate * 0.25;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
      const src = c.createBufferSource();
      const g = c.createGain();
      g.gain.value = 0.6;
      src.buffer = buf;
      src.connect(g).connect(c.destination);
      src.start();
    },
    siren() { [0, 0.3, 0.6].forEach((t) => { tone(740, t, 0.15, "sawtooth", 0.05); tone(587, t + 0.15, 0.15, "sawtooth", 0.05); }); },
  };
})();
