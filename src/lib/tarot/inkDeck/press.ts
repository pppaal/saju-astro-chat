// src/lib/tarot/inkDeck/press.ts
//
// 인쇄기 — 카드 자료를 어떤 크기로든 두 판(검은 잉크 + 색 하나)으로 찍는다. 브라우저 전용(캔버스).
// 색 판은 살짝 어긋나게 얹어야(INK_REGISTER) 목판 인쇄처럼 보인다.

import { bakeSteps, runThrough, type InkText, type Steps } from './ops'
import { seededRandom, type SubPath } from './path'
import { INK_CARD_HEIGHT, INK_CARD_WIDTH, type InkDrawing, type InkTint } from './types'

export const INK_COLORS = {
  paper: '#f3ede1',
  stock: '#f8f3e8',
  ink: '#1e1a16',
  seal: '#b8382a',
} as const

export const INK_TINTS: Record<InkTint, string> = {
  earth: '#cf9f3c',
  water: '#4f78a8',
  fire: '#d0573a',
  wood: '#5f8f62',
  metal: '#9fa4a8',
}

/** 색 판이 검은 판에서 어긋난 만큼(카드 좌표). */
export const INK_REGISTER = [7, 6] as const

/** 인쇄 글꼴 이름. 화면에서는 components/tarot/table/fonts.ts 의 이름을 넘긴다. */
export const INK_PRESS_FONT = 'InkSerif'

export interface InkPlates {
  /** 두 판 모두 (600 × scale) × (1000 × scale) 픽셀. 배경은 투명. */
  readonly ink: HTMLCanvasElement
  readonly tint: HTMLCanvasElement
}

export interface PressOptions {
  /** 카드 좌표 1 이 몇 픽셀인가. 320px 카드를 2배 화면에 그리면 320 * 2 / 600. */
  readonly scale: number
  readonly font?: string
  /** true = 마른 잉크 자국 없이 깨끗하게(아주 작은 카드용). */
  readonly clean?: boolean
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.round(w)
  c.height = Math.round(h)
  return c
}

function context(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const x = c.getContext('2d')
  if (!x) throw new Error('2D canvas is not available')
  return x
}

export function toPath2D(subs: readonly SubPath[]): Path2D {
  const path = new Path2D()
  for (const s of subs) {
    s.pts.forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1])))
    if (s.closed) path.closePath()
  }
  return path
}

/** 펜의 압력 — 선이 조금씩 굵어졌다 가늘어지고, 열린 끝에서는 들린다. */
export function penStroke(
  ctx: CanvasRenderingContext2D,
  subs: readonly SubPath[],
  w: number
): void {
  const chunk = 3
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const { pts, closed } of subs) {
    const n = pts.length
    for (let i = 0; i < n - 1; i += chunk) {
      const j = Math.min(n - 1, i + chunk)
      const t = i / 9 + pts[0][0] * 0.13 + pts[0][1] * 0.07
      let ww = w * (1 + 0.11 * Math.sin(t) + 0.07 * Math.sin(t * 2.3 + 1.7))
      if (!closed && n > 14) {
        const edge = Math.min(i, n - 1 - j) / 6
        if (edge < 1) ww *= 0.68 + 0.32 * Math.max(0, edge)
      }
      ctx.lineWidth = ww
      ctx.beginPath()
      ctx.moveTo(pts[i][0], pts[i][1])
      for (let k = i + 1; k <= j; k++) ctx.lineTo(pts[k][0], pts[k][1])
      ctx.stroke()
    }
  }
}

let wearTile: HTMLCanvasElement | null = null
/** 마른 잉크의 얼룩. 한 번만 만든다. */
function wear(): HTMLCanvasElement {
  if (wearTile) return wearTile
  const S = 256
  const c = makeCanvas(S, S)
  const x = context(c)
  const im = x.createImageData(S, S)
  const r = seededRandom(77)
  const g = Array.from({ length: S * S }, () => r())
  const near = [
    [0, 0, 0.4],
    [1, 0, 0.15],
    [0, 1, 0.15],
    [S - 1, 0, 0.15],
    [0, S - 1, 0.15],
  ]
  for (let y = 0; y < S; y++) {
    for (let X = 0; X < S; X++) {
      let v = 0
      for (const [dx, dy, k] of near) v += g[((y + dy) % S) * S + ((X + dx) % S)] * k
      im.data[(y * S + X) * 4 + 3] = v > 0.72 ? 210 : v > 0.62 ? 70 : v > 0.5 ? 14 : 0
    }
  }
  x.putImageData(im, 0, 0)
  wearTile = c
  return c
}

function dryInk(ctx: CanvasRenderingContext2D, seed: number, strength: number): void {
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  ctx.globalAlpha = strength
  const pattern = ctx.createPattern(wear(), 'repeat')
  if (pattern) {
    ctx.scale(1.05, 1.05)
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, INK_CARD_WIDTH, INK_CARD_HEIGHT)
  }
  ctx.restore()

  const r = seededRandom(seed * 31 + 5)
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 420; i++) {
    ctx.globalAlpha = 0.5 + r() * 0.5
    ctx.beginPath()
    ctx.arc(r() * INK_CARD_WIDTH, r() * INK_CARD_HEIGHT, 0.5 + Math.pow(r(), 3) * 2.1, 0, 7)
    ctx.fill()
  }
  ctx.restore()
}

function printWords(ctx: CanvasRenderingContext2D, op: InkText, font: string): void {
  ctx.save()
  if (op.tone === 'paper') ctx.globalCompositeOperation = 'destination-out'
  ctx.font = `500 ${op.size}px ${font}`
  if (op.spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${op.spacing}px`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(op.words, op.x, op.y)
  ctx.restore()
}

export const pressInk = (drawing: InkDrawing, options: PressOptions): InkPlates =>
  runThrough(pressSteps(drawing, options))

/** pressInk 와 같은 일을, 선 하나를 찍을 때마다 멈출 수 있게. */
export function* pressSteps(drawing: InkDrawing, options: PressOptions): Steps<InkPlates> {
  const { scale, font = INK_PRESS_FONT } = options
  const ops = yield* bakeSteps(drawing)
  const inkCanvas = makeCanvas(INK_CARD_WIDTH * scale, INK_CARD_HEIGHT * scale)
  const tintCanvas = makeCanvas(INK_CARD_WIDTH * scale, INK_CARD_HEIGHT * scale)
  const a = context(inkCanvas)
  const b = context(tintCanvas)
  for (const x of [a, b]) x.setTransform(scale, 0, 0, scale, 0, 0)
  a.fillStyle = a.strokeStyle = INK_COLORS.ink
  b.fillStyle = b.strokeStyle = INK_TINTS[drawing.tint]

  const remove = (x: CanvasRenderingContext2D, draw: () => void) => {
    x.globalCompositeOperation = 'destination-out'
    draw()
    x.globalCompositeOperation = 'source-over'
  }
  for (const op of ops) {
    if (op.kind === 'text') {
      printWords(a, op, font)
    } else if (op.kind === 'line') {
      penStroke(a, op.subs, op.width)
    } else if (op.kind === 'white') {
      remove(a, () => penStroke(a, op.subs, op.width))
    } else {
      const path = toPath2D(op.subs)
      if (op.kind === 'solid') {
        a.fill(path)
        if (op.width) penStroke(a, op.subs, op.width)
      }
      if (op.kind === 'tint') b.fill(path)
      if (op.kind === 'knock' || op.kind === 'clear') remove(a, () => a.fill(path))
      if (op.kind === 'knock' || op.kind === 'untint') remove(b, () => b.fill(path))
    }
    yield
  }
  if (!options.clean) {
    dryInk(a, drawing.seed, 0.3)
    yield
    dryInk(b, drawing.seed + 9, 0.62)
    yield
  }
  // 카드 이름과 숫자는 얼룩 없이 한 번 더 — 작은 글자에 구멍이 나면 읽기 어렵다.
  for (const op of ops) if (op.kind === 'text' && op.tone === 'ink') printWords(a, op, font)
  return { ink: inkCanvas, tint: tintCanvas }
}

/**
 * 종이 위에 두 판을 얹는다. w = 그릴 너비(픽셀).
 * stampTint 를 주면 색 판은 그 함수가 얹는다 — 판이 움직이며 내려앉는 장면에서 쓴다.
 */
export function drawPlates(
  ctx: CanvasRenderingContext2D,
  { ink, tint }: InkPlates,
  x: number,
  y: number,
  w: number,
  stampTint?: (tint: HTMLCanvasElement, x: number, y: number) => void
): void {
  const h = (w * ink.height) / ink.width
  const [right, down] = INK_REGISTER.map((off) => (off * w) / INK_CARD_WIDTH)
  ctx.fillStyle = INK_COLORS.stock
  ctx.fillRect(x, y, w, h)
  if (stampTint) stampTint(tint, x + right, y + down)
  else ctx.drawImage(tint, x + right, y + down, w, h)
  ctx.drawImage(ink, x, y, w, h)
}

/** 종이 위에 두 판을 얹은 완성 그림을 그린다. w = 그릴 너비(픽셀). */
export function drawInk(
  ctx: CanvasRenderingContext2D,
  drawing: InkDrawing,
  x: number,
  y: number,
  w: number,
  options: Omit<PressOptions, 'scale'> = {}
): void {
  drawPlates(ctx, pressInk(drawing, { ...options, scale: w / INK_CARD_WIDTH }), x, y, w)
}
