import * as THREE from 'three'

/**
 * 로봇 얼굴 LED 화면: 검은 판에 LED 점을 깔고, 눈·코·입만 색깔 점으로 켠다.
 * 작은 캔버스(COLS×ROWS)에 얼굴을 그린 뒤, 켜진 칸마다 큰 캔버스에 동그란 LED 를 찍는다.
 */
export type Face = 'none' | 'happy' | 'sad' | 'angry' | 'surprised' | 'dead'

const COLS = 40
const ROWS = 44
const CELL = 12

interface Palette { eye: string; nose: string; mouth: string; cheek?: string; tear?: string }
const PALETTE: Record<Face, Palette> = {
  none: { eye: '#5fe7ff', nose: '#ffd25f', mouth: '#ff7ab8' },
  happy: { eye: '#ff4d6d', nose: '#ffd25f', mouth: '#ff4d6d', cheek: '#ff9ec0' }, // 주식 오름 = 빨강
  sad: { eye: '#4da3ff', nose: '#8fb8ff', mouth: '#4da3ff', tear: '#9fe8ff' }, // 주식 내림 = 파랑
  angry: { eye: '#ff2d55', nose: '#ff8a3d', mouth: '#ff8a3d' },
  surprised: { eye: '#ffffff', nose: '#ffd25f', mouth: '#ffd25f' },
  dead: { eye: '#ff3355', nose: '#666e80', mouth: '#9aa3b8' },
}

const EX = [12.5, 27.5] // 눈 x
const EY = 16 // 눈 y

function draw(g: CanvasRenderingContext2D, face: Face, blink: boolean) {
  const p = PALETTE[face]
  g.clearRect(0, 0, COLS, ROWS)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.lineWidth = 2.2
  const line = (c: string, ...pts: [number, number][]) => {
    g.strokeStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke()
  }
  const arc = (c: string, x: number, y: number, r: number, a0: number, a1: number) => {
    g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, a0 * Math.PI, a1 * Math.PI); g.stroke()
  }
  const oval = (c: string, x: number, y: number, rx: number, ry: number) => {
    g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill()
  }

  // ---- 눈 ----
  for (const [i, x] of EX.entries()) {
    const s = i === 0 ? -1 : 1 // 바깥쪽 방향
    if (face === 'dead') {
      line(p.eye, [x - 3, EY - 3], [x + 3, EY + 3]); line(p.eye, [x + 3, EY - 3], [x - 3, EY + 3])
    } else if (blink && face !== 'surprised') {
      line(p.eye, [x - 3.5, EY], [x + 3.5, EY])
    } else if (face === 'happy') {
      arc(p.eye, x, EY + 2, 4, 1.1, 1.9) // ^ ^
    } else if (face === 'sad') {
      oval(p.eye, x, EY + 1, 3, 3.6)
      line(p.eye, [x - s * 3.5, EY - 6], [x + s * 3, EY - 3.5]) // 안쪽이 올라간 눈썹
    } else if (face === 'angry') {
      oval(p.eye, x, EY + 1, 3.2, 3)
      g.lineWidth = 2.6
      line(p.eye, [x + s * 4, EY - 6], [x - s * 4, EY - 2.5]) // 안쪽이 내려간 눈썹
      g.lineWidth = 2.2
    } else if (face === 'surprised') {
      g.lineWidth = 1.8
      arc(p.eye, x, EY, 4.6, 0, 2)
      oval(p.eye, x, EY, 1.6, 1.6)
      g.lineWidth = 2.2
    } else {
      oval(p.eye, x, EY, 3.2, 4.2)
    }
  }

  // ---- 볼·눈물 ----
  if (p.cheek) for (const x of [7, 33]) oval(p.cheek, x, 25, 2.4, 1.4)
  if (p.tear) for (const x of EX) { oval(p.tear, x + (x < 20 ? -1 : 1), 23.5, 1.2, 1.8) }

  // ---- 코 ----
  if (face === 'dead') line(p.nose, [20, 23], [20, 24])
  else { g.fillStyle = p.nose; g.beginPath(); g.moveTo(18.2, 22); g.lineTo(21.8, 22); g.lineTo(20, 25); g.closePath(); g.fill() }

  // ---- 입 ----
  if (face === 'happy') {
    g.fillStyle = p.mouth; g.beginPath(); g.moveTo(12, 29); g.lineTo(28, 29); g.arc(20, 29, 8, 0, Math.PI); g.closePath(); g.fill()
  } else if (face === 'sad') {
    arc(p.mouth, 20, 37, 6, 1.15, 1.85)
  } else if (face === 'angry') {
    g.lineWidth = 1.6
    line(p.mouth, [12, 31], [15, 33], [18, 31], [21, 33], [24, 31], [27, 33]) // 이 악문 지그재그
    g.lineWidth = 2.2
  } else if (face === 'surprised') {
    g.lineWidth = 2
    g.strokeStyle = p.mouth; g.beginPath(); g.ellipse(20, 32, 3.4, 4.2, 0, 0, Math.PI * 2); g.stroke()
  } else if (face === 'dead') {
    line(p.mouth, [15, 32], [25, 32])
  } else {
    arc(p.mouth, 20, 26, 6.5, 0.2, 0.8)
  }
}

export class LedFace {
  readonly texture: THREE.CanvasTexture
  private small = document.createElement('canvas')
  private big = document.createElement('canvas')
  private key = ''

  constructor() {
    this.small.width = COLS; this.small.height = ROWS
    this.big.width = COLS * CELL; this.big.height = ROWS * CELL
    this.texture = new THREE.CanvasTexture(this.big)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.texture.anisotropy = 4
    this.render('none', false)
  }

  render(face: Face, blink: boolean) {
    const key = face + blink
    if (key === this.key) return
    this.key = key
    const sg = this.small.getContext('2d', { willReadFrequently: true })!
    draw(sg, face, blink)
    const px = sg.getImageData(0, 0, COLS, ROWS).data
    const g = this.big.getContext('2d')!
    g.fillStyle = '#020306'
    g.fillRect(0, 0, this.big.width, this.big.height)
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const i = (y * COLS + x) * 4
        const a = px[i + 3]
        const cx = x * CELL + CELL / 2, cy = y * CELL + CELL / 2
        if (a > 70) {
          // 켜진 LED: 번진 빛 + 밝은 심
          const c = `rgb(${px[i]},${px[i + 1]},${px[i + 2]})`
          g.globalAlpha = 0.35; g.fillStyle = c; g.beginPath(); g.arc(cx, cy, CELL * 0.62, 0, Math.PI * 2); g.fill()
          g.globalAlpha = 1; g.beginPath(); g.arc(cx, cy, CELL * 0.4, 0, Math.PI * 2); g.fill()
        } else {
          g.fillStyle = '#0e131c'; g.beginPath(); g.arc(cx, cy, CELL * 0.32, 0, Math.PI * 2); g.fill()
        }
      }
    }
    g.globalAlpha = 1
    this.texture.needsUpdate = true
  }

  dispose() { this.texture.dispose() }
}
