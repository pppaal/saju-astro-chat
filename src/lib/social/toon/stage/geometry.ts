// src/lib/social/toon/stage/geometry.ts
//
// Boxes and round heads. The field of a picture is 800 x 1000 units, printed at 1080 x 1350.
import type { Box } from '../types'

export const FIELD = { w: 800, h: 1000 } as const
export const PRINT = { w: 1080, h: 1350 } as const

export interface Oval {
  x: number
  y: number
  rx: number
  ry: number
}

export const right = (b: Box): number => b.x + b.w
export const bottom = (b: Box): number => b.y + b.h
export const middle = (b: Box): [number, number] => [b.x + b.w / 2, b.y + b.h / 2]
export const grow = (b: Box, by: number): Box => ({
  x: b.x - by,
  y: b.y - by,
  w: b.w + 2 * by,
  h: b.h + 2 * by,
})
export const inside = (b: Box, area: Box): boolean =>
  b.x >= area.x - 0.01 &&
  b.y >= area.y - 0.01 &&
  right(b) <= right(area) + 0.01 &&
  bottom(b) <= bottom(area) + 0.01

export const clamp = (v: number, lo: number, hi: number): number =>
  hi < lo ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v))

/** Common area of two boxes, 0 when apart. */
export function common(a: Box, b: Box): number {
  const w = Math.min(right(a), right(b)) - Math.max(a.x, b.x)
  const h = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}
export const touches = (a: Box, b: Box, gap = 0): boolean =>
  a.x < right(b) + gap && b.x < right(a) + gap && a.y < bottom(b) + gap && b.y < bottom(a) + gap

/** Does a box reach into an oval? (nearest point of the box to the middle of the oval) */
export function boxInOval(b: Box, o: Oval, gap = 0): boolean {
  const dx = clamp(o.x, b.x, right(b)) - o.x
  const dy = clamp(o.y, b.y, bottom(b)) - o.y
  return (dx / (o.rx + gap)) ** 2 + (dy / (o.ry + gap)) ** 2 < 1
}
export const pointInOval = (x: number, y: number, o: Oval, k = 1): boolean =>
  ((x - o.x) / (o.rx * k)) ** 2 + ((y - o.y) / (o.ry * k)) ** 2 < 1

/** Small steady random numbers: the same script gives the same picture. */
export function dice(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}
