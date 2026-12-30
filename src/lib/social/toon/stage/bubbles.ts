// src/lib/social/toon/stage/bubbles.ts
//
// Speech: the outlines of the bubbles, their tails and the bridge between two bubbles of the same speaker.
// Outlines go into the inked layer (they get the same tremor as the drawing), letters stay sharp above it.
import { INK, PAPER, RED, WHITE, n, roundRect } from '../art/kit'
import type { Box, ToonVoice } from '../types'
import { bottom, clamp, middle, right } from './geometry'
import { letters, type Block } from './text'

export type BubbleKind = ToonVoice | 'box'

export interface Tail {
  /** the point it aims at */
  to: readonly [number, number]
  /** where it leaves the bubble */
  from: readonly [number, number]
  side: 'top' | 'bottom' | 'left' | 'right'
  via: readonly [number, number]
}

export interface Bubble {
  kind: BubbleKind
  block: Block
  box: Box
  tail?: Tail
  /** index of the bubble before it that it hangs on */
  joined?: number
}

export const PAD: Record<BubbleKind, { x: number; y: number }> = {
  say: { x: 30, y: 25 },
  whisper: { x: 28, y: 24 },
  shout: { x: 42, y: 38 },
  think: { x: 40, y: 34 },
  box: { x: 24, y: 20 },
}

const BORDER = 7

const outline = (d: string, fill: string, k: number, more = ''): string =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${k}" stroke-linejoin="round" stroke-linecap="round"${more}/>`

/** Points around a rounded box, about `step` apart, with the direction that leads out. */
function rim(b: Box, r: number, step: number): Array<[number, number, number, number]> {
  const out: Array<[number, number, number, number]> = []
  const straight = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    nx: number,
    ny: number
  ): void => {
    const l = Math.hypot(x2 - x1, y2 - y1)
    const k = Math.max(1, Math.round(l / step))
    for (let i = 0; i < k; i++)
      out.push([x1 + ((x2 - x1) * i) / k, y1 + ((y2 - y1) * i) / k, nx, ny])
  }
  const corner = (cx: number, cy: number, from: number): void => {
    const k = Math.max(1, Math.round((r * Math.PI) / 2 / step))
    for (let i = 0; i < k; i++) {
      const a = from + (i / k) * (Math.PI / 2)
      out.push([cx + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)])
    }
  }
  const [x, y, X, Y] = [b.x, b.y, right(b), bottom(b)]
  straight(x + r, y, X - r, y, 0, -1)
  corner(X - r, y + r, -Math.PI / 2)
  straight(X, y + r, X, Y - r, 1, 0)
  corner(X - r, Y - r, 0)
  straight(X - r, Y, x + r, Y, 0, 1)
  corner(x + r, Y - r, Math.PI / 2)
  straight(x, Y - r, x, y + r, -1, 0)
  corner(x + r, y + r, Math.PI)
  return out
}

/** A loud bubble: short points all around, a long one to the speaker. */
function burst(b: Box, tail?: Tail): string {
  const inner = { x: b.x + 14, y: b.y + 14, w: b.w - 28, h: b.h - 28 }
  const p = rim(inner, Math.min(30, inner.h / 3), 23)
  const even = p.length % 2 === 0 ? p : p.slice(0, -1)
  const far = (i: number): number =>
    tail ? Math.hypot(even[i][0] - tail.from[0], even[i][1] - tail.from[1]) : Infinity
  // the point next to the tail becomes the tail
  let long = -1
  even.forEach((_, i) => {
    if (i % 2 && far(i) < 60 && (long < 0 || far(i) < far(long))) long = i
  })
  return `${even
    .map(([x, y, nx, ny], i) => {
      const start = i ? 'L' : 'M'
      if (tail && i === long) return `${start}${n(tail.to[0])} ${n(tail.to[1])}`
      const out = i % 2 === 0 ? -4 : 15 + ((i * 7) % 5) * 1.4
      return `${start}${n(x + nx * out)} ${n(y + ny * out)}`
    })
    .join('')}Z`
}

/** A thought: a cloud. */
function cloud(b: Box): string {
  const inner = { x: b.x + 13, y: b.y + 13, w: b.w - 26, h: b.h - 26 }
  const p = rim(inner, Math.min(46, inner.h / 2.2), 62)
  let d = `M${n(p[0][0])} ${n(p[0][1])}`
  p.forEach((a, i) => {
    const c = p[(i + 1) % p.length]
    const r = Math.hypot(c[0] - a[0], c[1] - a[1]) * 0.58
    d += `A${n(r)} ${n(r)} 0 0 1 ${n(c[0])} ${n(c[1])}`
  })
  return `${d}Z`
}

/** Softly swollen sides, like a bubble drawn in one go. */
function soft(b: Box): string {
  const r = Math.min(46, b.h / 2 - 2, b.w / 2 - 2)
  const s = 4
  const [x, y, X, Y] = [b.x, b.y, right(b), bottom(b)]
  const [mx, my] = middle(b)
  return (
    `M${n(x + r)} ${n(y)}Q${n(mx)} ${n(y - s)} ${n(X - r)} ${n(y)}` +
    `C${n(X - r * 0.35)} ${n(y)} ${n(X)} ${n(y + r * 0.35)} ${n(X)} ${n(y + r)}` +
    `Q${n(X + s)} ${n(my)} ${n(X)} ${n(Y - r)}` +
    `C${n(X)} ${n(Y - r * 0.35)} ${n(X - r * 0.35)} ${n(Y)} ${n(X - r)} ${n(Y)}` +
    `Q${n(mx)} ${n(Y + s)} ${n(x + r)} ${n(Y)}` +
    `C${n(x + r * 0.35)} ${n(Y)} ${n(x)} ${n(Y - r * 0.35)} ${n(x)} ${n(Y - r)}` +
    `Q${n(x - s)} ${n(my)} ${n(x)} ${n(y + r)}` +
    `C${n(x)} ${n(y + r * 0.35)} ${n(x + r * 0.35)} ${n(y)} ${n(x + r)} ${n(y)}Z`
  )
}

/** The place on the edge of a bubble from which a tail to `to` starts, and how it bends. */
export function tailFrom(b: Box, to: readonly [number, number], bend = 0): Tail {
  const [cx, cy] = middle(b)
  const aside = Math.max(b.x - to[0], to[0] - right(b))
  const apart = Math.max(b.y - to[1], to[1] - bottom(b))
  // to the side only when the point is not clearly above or below
  const flat = aside > 0 && apart < 30 && aside > apart
  const below = !flat && to[1] > cy
  const above = !flat && !below
  let side: Tail['side']
  let from: [number, number]
  if (below || above) {
    side = below ? 'bottom' : 'top'
    const m = Math.min(74, b.w / 2.1)
    from = [clamp(cx + (to[0] - cx) * 0.72, b.x + m, right(b) - m), below ? bottom(b) : b.y]
  } else {
    side = to[0] > cx ? 'right' : 'left'
    from = [
      side === 'right' ? right(b) : b.x,
      clamp(cy + (to[1] - cy) * 0.5, b.y + b.h * 0.35, b.y + b.h * 0.65),
    ]
  }
  const via: [number, number] =
    below || above
      ? [from[0] + (to[0] - from[0]) * 0.28 + bend, from[1] + (to[1] - from[1]) * 0.62]
      : [from[0] + (to[0] - from[0]) * 0.6, from[1] + (to[1] - from[1]) * 0.25]
  return { to, from, side, via }
}

/** Points along the middle of a tail, for checking what it runs over. */
export function tailPoints(t: Tail, many = 9): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let i = 1; i <= many; i++) {
    const k = i / many
    const [a, b, c] = [(1 - k) * (1 - k), 2 * (1 - k) * k, k * k]
    out.push([
      a * t.from[0] + b * t.via[0] + c * t.to[0],
      a * t.from[1] + b * t.via[1] + c * t.to[1],
    ])
  }
  return out
}

function drawTail(t: Tail, kind: BubbleKind): string {
  if (kind === 'think') {
    return [0.3, 0.66, 0.98]
      .map((k, i) => {
        const u = 1 - k
        const [x, y] = [0, 1].map((m) => u * u * t.from[m] + 2 * u * k * t.via[m] + k * k * t.to[m])
        const r = [15, 11, 7.5][i]
        return `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${r}" ry="${r}" fill="${WHITE}" stroke="${INK}" stroke-width="6"/>`
      })
      .join('')
  }
  const q = 23
  const flat = t.side === 'top' || t.side === 'bottom'
  // starts a little inside the bubble so that its border disappears under the tail
  const inTo = { top: [0, 1], bottom: [0, -1], left: [1, 0], right: [-1, 0] }[t.side]
  const depth = 3.5
  const a = [t.from[0] + (flat ? -q : inTo[0] * depth), t.from[1] + (flat ? inTo[1] * depth : -q)]
  const b = [t.from[0] + (flat ? q : inTo[0] * depth), t.from[1] + (flat ? inTo[1] * depth : q)]
  const dx = t.to[0] - t.from[0]
  const dy = t.to[1] - t.from[1]
  const l = Math.hypot(dx, dy) || 1
  let nx = (-dy / l) * q * 0.56
  let ny = (dx / l) * q * 0.56
  if ((a[0] - t.from[0]) * nx + (a[1] - t.from[1]) * ny < 0) {
    nx = -nx
    ny = -ny
  }
  const p = (x: number, y: number): string => `${n(x)} ${n(y)}`
  const edge =
    `M${p(a[0], a[1])}Q${p(t.via[0] + nx, t.via[1] + ny)} ${p(t.to[0], t.to[1])}` +
    `Q${p(t.via[0] - nx, t.via[1] - ny)} ${p(b[0], b[1])}`
  const lid = 8
  const body = `${edge}L${p(b[0] + inTo[0] * lid, b[1] + inTo[1] * lid)}L${p(
    a[0] + inTo[0] * lid,
    a[1] + inTo[1] * lid
  )}Z`
  return `<path d="${body}" fill="${WHITE}"/><path d="${edge}" fill="none" stroke="${INK}" stroke-width="${BORDER}" stroke-linejoin="round" stroke-linecap="round"/>`
}

/** Bridge between two bubbles of one speaker, the lower one hangs on the upper one. */
function bridge(a: Box, b: Box): string {
  const lo = Math.max(a.x, b.x) + 44
  const hi = Math.min(right(a), right(b)) - 44
  const x = clamp((lo + hi) / 2, lo, hi)
  const y1 = bottom(a) - 3.5
  const y2 = b.y + 3.5
  const m = (y1 + y2) / 2
  const l = `M${n(x - 27)} ${n(y1)}Q${n(x - 15)} ${n(m)} ${n(x - 27)} ${n(y2)}`
  const r = `M${n(x + 27)} ${n(y1)}Q${n(x + 15)} ${n(m)} ${n(x + 27)} ${n(y2)}`
  return (
    `<path d="M${n(x - 27)} ${n(y1 - 7)}L${n(x - 27)} ${n(y1)}Q${n(x - 15)} ${n(m)} ${n(x - 27)} ${n(y2)}L${n(x - 27)} ${n(y2 + 7)}L${n(x + 27)} ${n(y2 + 7)}L${n(x + 27)} ${n(y2)}Q${n(x + 15)} ${n(m)} ${n(x + 27)} ${n(y1)}L${n(x + 27)} ${n(y1 - 7)}Z" fill="${WHITE}"/>` +
    `<path d="${l}${r}" fill="none" stroke="${INK}" stroke-width="${BORDER}" stroke-linecap="round"/>`
  )
}

function drawShape(b: Bubble, dark: boolean, k: number): string {
  if (b.kind === 'shout') return outline(burst(b.box, b.tail), WHITE, 9)
  if (b.kind === 'think') return outline(cloud(b.box), WHITE, BORDER)
  if (b.kind === 'whisper')
    return `<path d="${soft(b.box)}" fill="${WHITE}"/>${outline(soft(b.box), 'none', 6, ' stroke-dasharray="20 15"')}`
  if (b.kind === 'box') {
    const d = roundRect(b.box.x, b.box.y, b.box.w, b.box.h, 3)
    return dark
      ? `<path d="${d}" fill="${PAPER}" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`
      : `<path d="${d}" fill="${INK}"/>`
  }
  return outline(soft(b.box), WHITE, BORDER * k)
}

/** All bubbles of a panel: shapes for the inked layer, letters for the sharp layer. */
export function drawBubbles(
  list: readonly Bubble[],
  dark: boolean,
  /** thinner lines for small pictures */
  weight = 1
): { shapes: string; text: string } {
  const shapes =
    list.map((b) => drawShape(b, dark, weight)).join('') +
    list.map((b) => (b.joined === undefined ? '' : bridge(list[b.joined].box, b.box))).join('') +
    list.map((b) => (b.tail && b.kind !== 'shout' ? drawTail(b.tail, b.kind) : '')).join('')
  const text = list
    .map((b) => {
      const [cx] = middle(b.box)
      const y = b.box.y + (b.box.h - b.block.h) / 2
      const color = b.kind === 'box' && !dark ? PAPER : b.kind === 'shout' ? RED : INK
      return b.kind === 'box'
        ? letters(b.block, b.box.x + PAD.box.x, y, { align: 'left', fill: color })
        : letters(b.block, cx, y, { fill: color })
    })
    .join('')
  return { shapes, text }
}
