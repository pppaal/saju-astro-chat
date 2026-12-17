// Sun, moon and planet glyphs + two small scenes (solstice horizon, moon phases). Original drawings.
import { C_INK, plate, starPath, wave, type Inks } from './svg'

export type Planet = 'sun' | 'moon' | 'mercury' | 'venus' | 'mars' | 'jupiter' | 'saturn'

/** Planet glyphs on a 100x100 grid, stroke-only (they read as astronomical symbols, not icons). */
const GLYPH: Record<Planet, string> = {
  sun: `<circle cx="50" cy="50" r="32"/><circle cx="50" cy="50" r="6" fill="currentColor" stroke="none"/>`,
  moon: `<path d="M62 16 C38 20 24 36 24 54 C24 72 40 86 62 86 C46 78 38 66 38 51 C38 36 46 24 62 16 Z"/>`,
  mercury: `<path d="M34 10 C37 26 63 26 66 10"/><circle cx="50" cy="42" r="17"/><path d="M50 59 L50 92 M37 78 L63 78"/>`,
  venus: `<circle cx="50" cy="36" r="22"/><path d="M50 58 L50 92 M35 77 L65 77"/>`,
  mars: `<circle cx="42" cy="60" r="23"/><path d="M58 44 L84 18 M64 18 L84 18 L84 38"/>`,
  jupiter: `<path d="M26 32 C28 14 56 14 54 34 C52 50 34 60 26 68 L80 68 M66 40 L66 92"/>`,
  saturn: `<path d="M38 12 L38 72 M24 28 L54 28 M38 52 C48 38 72 40 70 58 C68 72 56 78 62 92"/>`,
}

export function planetSvg(
  p: Planet,
  inks: Inks,
  opts: { disc?: boolean; size?: number } = {}
): string {
  const size = opts.size ?? 200
  const accent = opts.disc ? `<circle cx="50" cy="50" r="40"/>` : ''
  // drawn at 100 then scaled, so stroke width is in glyph units
  return plate({
    w: 100,
    h: 100,
    accent,
    ink: GLYPH[p],
    inks,
    stroke: 5,
    seed: 30 + p.length,
    wobble: 1.6,
  }).replace('width="100" height="100"', `width="${size}" height="${size}"`)
}

/** Winter solstice: a low sun on the horizon, its short day-path dotted overhead. 800x500. */
export function solsticeSvg(inks: Inks): string {
  const rays = Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI + (Math.PI * (i + 1)) / 10
    const x1 = 400 + Math.cos(a) * 122
    const y1 = 380 + Math.sin(a) * 122
    const x2 = 400 + Math.cos(a) * (i % 2 ? 168 : 190)
    const y2 = 380 + Math.sin(a) * (i % 2 ? 168 : 190)
    return `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`
  }).join(' ')
  const stars = [
    [96, 88],
    [180, 150],
    [640, 70],
    [720, 160],
    [560, 128],
  ]
    .map(
      ([x, y], i) =>
        `<path d="${starPath(x, y, 4, i % 2 ? 14 : 18, 4)}" fill="${C_INK}" stroke="none"/>`
    )
    .join('')
  return plate({
    w: 800,
    h: 500,
    accent: `<path d="M302 380 A98 98 0 0 1 498 380 Z"/>`,
    ink: [
      `<path d="M400 282 A98 98 0 0 1 498 380 M302 380 A98 98 0 0 1 400 282"/>`,
      `<path d="${rays}"/>`,
      // the sun's short arc across the sky, dotted
      `<path d="M120 380 Q400 30 680 380" stroke-width="7" stroke-dasharray="0.1 22"/>`,
      `<path d="M40 380 L760 380"/>`,
      `<path d="M80 420 L330 420 M470 420 L720 420 M170 456 L630 456" stroke-width="6"/>`,
      stars,
    ].join(''),
    inks,
    stroke: 8,
    seed: 41,
  })
}

/** Moon phases, waxing to full, 1000x240. The lit side is the accent ink. */
export function moonPhasesSvg(inks: Inks): string {
  const r = 78
  const ys = 120
  const xs = [110, 305, 500, 695, 890]
  const lit = (cx: number, k: number): string => {
    const top = `${cx} ${ys - r}`
    const bot = `${cx} ${ys + r}`
    if (k === 0) return ''
    if (k === 4) return `<circle cx="${cx}" cy="${ys}" r="${r}"/>`
    if (k === 2) return `<path d="M${top} A${r} ${r} 0 0 1 ${bot} Z"/>`
    const rx = (r * 0.55).toFixed(1)
    // crescent: terminator bulges right (sweep 0); gibbous: bulges left (sweep 1)
    return `<path d="M${top} A${r} ${r} 0 0 1 ${bot} A${rx} ${r} 0 0 ${k === 1 ? 0 : 1} ${top} Z"/>`
  }
  const accent = xs.map((x, k) => lit(x, k)).join('')
  const ink = xs.map((x) => `<circle cx="${x}" cy="${ys}" r="${r}"/>`).join('')
  // phases need exact registration to read correctly, so no off-register offset here
  return plate({
    w: 1000,
    h: 240,
    accent,
    ink,
    inks,
    stroke: 7,
    seed: 52,
    wobble: 3,
    register: 'translate(0 0)',
  })
}

/** Ripple of water lines (used under the moon / for Water season). */
export function wavesSvg(inks: Inks, w = 800, rows = 3): string {
  const ink = Array.from(
    { length: rows },
    (_, i) => `<path d="${wave(30 + (i % 2) * 20, w - 30, 40 + i * 34, 56, 10)}"/>`
  ).join('')
  return plate({ w, h: 40 + rows * 34, accent: '', ink, inks, stroke: 6, seed: 61, wobble: 2 })
}
