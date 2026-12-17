// Small helpers shared by the hand-authored art. Everything returns plain SVG strings so the art can be
// stored as code, embedded as data URIs in satori, and rasterised by resvg with no network and no fonts.

export interface Inks {
  ink: string // line work
  accent: string // the second "ink": flat fills, printed slightly off-register
  paper: string // knock-out colour (highlights, seal erosion)
  /** small solid features (pupils, nostrils, stripes). Default: the darker of ink and paper, so on the
   * night page and the deep colour fields they read as dark marks on the second-ink fill, not as pale dots. */
  dark?: string
}

/** base64 data URI. satori passes it to resvg as an <image>. */
export const svgUri = (svg: string): string =>
  `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

import { jitterCached } from './jitter'

/** Colour tokens an art module may use inside its markup; filled in per page tone AFTER the jitter bake,
 * so one baked drawing serves every tone (the bake is keyed by geometry, not by colour). */
export const C_INK = 'currentColor'
export const C_DARK = '#DA4C00' // placeholder, never rendered as-is
export const C_PAPER = '#FA9E00' // placeholder: the page colour (knock-out fills such as pale horns)

const lum = (hex: string): number => {
  const m = hex.replace('#', '')
  const v =
    m.length === 3
      ? m
          .split('')
          .map((c) => c + c)
          .join('')
      : m
  const ch = [0, 2, 4]
    .map((i) => parseInt(v.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)))
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}
export const darkOf = (inks: Inks): string =>
  inks.dark ?? (lum(inks.ink) <= lum(inks.paper) ? inks.ink : inks.paper)

/** Off-register offset for the second ink, like a two-colour riso print. */
export const REGISTER = 'translate(9 7)'

/**
 * Wrap art: flat accent layer (printed off-register), then the ink layer with a hand-drawn tremor.
 * The tremor is baked into the path coordinates (art/jitter.ts, memoised per drawing), not a runtime
 * feTurbulence/feDisplacementMap filter: same look, ~150-330ms less resvg time per drawing.
 */
export function plate(opts: {
  w: number
  h: number
  accent: string // inner markup for the accent layer (filled shapes)
  ink: string // inner markup for the ink layer (strokes + small fills); may use C_INK / C_DARK
  inks: Inks
  stroke?: number
  seed?: number
  wobble?: number
  register?: string
  /** override the frame (default `0 0 w h`), e.g. a square fitted to the drawing */
  viewBox?: string
}): string {
  const { w, h, inks } = opts
  const sw = opts.stroke ?? 8
  const seed = opts.seed ?? 3
  const wob = opts.wobble ?? 4
  const size = Math.max(w, h)
  const baked = jitterCached(opts.ink, {
    seed,
    amp: Math.min(wob * 0.55, size / 130),
    wl: Math.max(size / 9, 34),
    step: Math.max(1.2, size / 200),
  })
  const ink = baked
    .split(C_INK)
    .join(inks.ink)
    .split(C_DARK)
    .join(darkOf(inks))
    .split(C_PAPER)
    .join(inks.paper)
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${opts.viewBox ?? `0 0 ${w} ${h}`}">` +
    // accent fill is flat and crisp-edged (like a second ink plate); only the pen line gets the tremor
    (opts.accent
      ? `<g transform="${opts.register ?? REGISTER}" fill="${inks.accent}" stroke="none">${opts.accent}</g>`
      : '') +
    `<g fill="none" stroke="${inks.ink}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${ink}</g>` +
    `</svg>`
  )
}

/** n-pointed star path (alternating radii), centred at cx,cy. */
export function starPath(
  cx: number,
  cy: number,
  points: number,
  rOuter: number,
  rInner: number,
  rMid?: number
): string {
  const steps = points * 2
  let d = ''
  for (let i = 0; i < steps; i++) {
    const a = (Math.PI * 2 * i) / steps - Math.PI / 2
    let r = i % 2 === 0 ? rOuter : rInner
    if (rMid !== undefined && i % 4 === 2) r = rMid
    const x = cx + Math.cos(a) * r
    const y = cy + Math.sin(a) * r
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)} `
  }
  return d + 'Z'
}

/** Seeded PRNG so speckles and grain marks are identical on every render (deterministic output). */
export function rng(seed: number): () => number {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

/** Horizontal wave line from x0 to x1 at y, wavelength L, amplitude A. */
export function wave(x0: number, x1: number, y: number, L = 40, A = 9): string {
  let d = `M${x0} ${y}`
  for (let x = x0; x < x1 - 1; x += L) {
    d += ` q${L / 4} ${-A} ${L / 2} 0 q${L / 4} ${A} ${L / 2} 0`
  }
  return d
}

/** Re-place a complete art SVG inside a bigger one (several drawings as ONE image = one resvg decode). */
export function nestSvg(svg: string, x: number, y: number, w: number, h: number): string {
  return svg.replace(
    /^<svg[^>]*?viewBox="([^"]+)"[^>]*>/,
    (_m, vb: string) => `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${vb}">`
  )
}
export function groupSvg(w: number, h: number, parts: string[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${parts.join('')}</svg>`
}
