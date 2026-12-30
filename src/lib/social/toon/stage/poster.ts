// src/lib/social/toon/stage/poster.ts
//
// Huge letters: the hook on the first picture, "3 HOURS LATER". Every line gets the size that fills the width,
// like a hand-set poster.
import { INK, PAPER, RED } from '../art/kit'
import type { Box, ToonGround } from '../types'
import { METRICS, block, breaks, cleanText, letters, textWidth } from './text'

export interface Poster {
  svg: string
  box: Box
  problems: string[]
  /** size of the smallest line */
  smallest: number
}

interface Lines {
  lines: string[]
  sizes: number[]
  h: number
  worth: number
}

const CAP = METRICS.shout.cap
const gapFor = (size: number): number => 12 + size * 0.09

function setLines(lines: string[], w: number, h: number, max: number): Lines {
  const wide = lines.map((l) => Math.min(max, w / Math.max(0.01, textWidth('shout', l, 1))))
  // a very short word does not shout down the rest
  const small = Math.min(...wide)
  const sizes = wide.map((s) => Math.min(s, small * 2.1))
  const tall = (k: number): number =>
    sizes.reduce((sum, s, i) => sum + s * k * CAP + (i ? gapFor(s * k) : 0), 0)
  let k = 1
  while (tall(k) > h && k > 0.1) k -= 0.02
  const real = sizes.map((s) => Math.floor(s * k))
  // the smallest line decides whether the hook can be read in the feed
  const area = lines.reduce((sum, l, i) => sum + textWidth('shout', l, real[i]) * real[i], 0)
  // a line of one or two letters ("2") looks lost
  const lost = lines.length > 1 && lines.some((l) => l.length < 3) ? 40 : 0
  const worth = Math.min(...real) * 1.5 + Math.sqrt(area) * 0.5 - lost
  return { lines, sizes: real, h: tall(k), worth }
}

export interface PosterStyle {
  ground: ToonGround
  /** largest and smallest letters, in field units */
  max?: number
  min?: number
  turn?: number
  /** all letters in one colour */
  plain?: string
}

const DARK: ReadonlySet<ToonGround> = new Set(['night', 'black'])

function colours(ground: ToonGround, accent: boolean): { fill: string; edge: string } {
  if (ground === 'red') return accent ? { fill: PAPER, edge: INK } : { fill: INK, edge: PAPER }
  if (DARK.has(ground)) return accent ? { fill: RED, edge: PAPER } : { fill: PAPER, edge: INK }
  return accent ? { fill: RED, edge: PAPER } : { fill: INK, edge: PAPER }
}

export function poster(raw: string, area: Box, style: PosterStyle): Poster {
  const { text, lost } = cleanText('shout', raw.toUpperCase())
  const problems = lost.length ? [`no letter for ${[...new Set(lost)].join(' ')}`] : []
  const max = style.max ?? 250
  const min = style.min ?? 78
  const turn = style.turn ?? -2.5
  const lean = Math.abs(Math.sin((turn * Math.PI) / 180))
  const w = area.w - 24 - area.h * lean * 0.4
  const h = area.h - area.w * lean * 0.5
  const all = breaks('shout', text, 4).map((l) => setLines(l, w, h, max))
  all.sort((a, b) => b.worth - a.worth)
  const best = all[0]
  if (!best) return { svg: '', box: { ...area, h: 0 }, problems, smallest: 0 }
  const smallest = Math.min(...best.sizes)
  if (smallest < min) problems.push(`letters too small: "${raw}"`)
  const biggest = best.sizes.indexOf(Math.max(...best.sizes))
  const cx = area.x + area.w / 2
  const used = Math.min(area.h, best.h + area.w * lean * 0.5)
  let y = area.y + (used - best.h) / 2
  let svg = ''
  best.lines.forEach((l, i) => {
    const size = best.sizes[i]
    if (i) y += gapFor(size)
    const c = style.plain
      ? { fill: style.plain, edge: style.plain === INK ? PAPER : INK }
      : colours(style.ground, i === biggest)
    svg += letters(block('shout', [l], size), cx, y, {
      fill: c.fill,
      edge: { color: c.edge, width: 7 },
      outer: c.edge === PAPER && c.fill !== INK ? { color: INK, width: 12 } : undefined,
    })
    y += size * CAP
  })
  return {
    svg: `<g transform="rotate(${turn} ${cx} ${area.y + used / 2})">${svg}</g>`,
    box: { x: area.x, y: area.y, w: area.w, h: used },
    problems,
    smallest,
  }
}
