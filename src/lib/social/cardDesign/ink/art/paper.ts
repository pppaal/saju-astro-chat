// Paper texture, drawn by code: a pre-rasterised fine tooth tile + a few vector fibres and ink specks.
// Deterministic (seeded) so the same post renders byte-identical every time.
import { rng } from './svg'
import { GRAIN_DAY, GRAIN_NIGHT, GRAIN_TILE } from './grainTile'

export type PaperTone = 'day' | 'night' | 'field'

/**
 * Paper for the whole canvas, in two cheap layers (no runtime filters):
 *  1. `paperStyle()` - the paper colour plus a pre-rasterised seamless "tooth" tile (art/grainTile.ts),
 *     painted with background-repeat. ~80ms in resvg vs ~1.1s for live feTurbulence at 1080x1350.
 *  2. `paperMarksSvg()` - a few faint fibres and press specks as plain vector marks (seeded, deterministic).
 * Kept light: Instagram re-encodes JPEGs and heavy noise turns into blocky mush.
 */
export function paperStyle(tone: PaperTone, bg: string): Record<string, string> {
  return {
    backgroundColor: bg,
    backgroundImage: `url(${tone === 'night' ? GRAIN_NIGHT : GRAIN_DAY})`,
    backgroundSize: `${GRAIN_TILE}px ${GRAIN_TILE}px`,
    backgroundRepeat: 'repeat',
  }
}

export function paperMarksSvg(w: number, h: number, tone: PaperTone, seed = 7): string {
  const r = rng(seed)
  let fibres = ''
  // fibres only on cream paper: on the navy page and the colour plates they read as scratches
  for (let i = 0; i < (tone === 'day' ? 7 : 0); i++) {
    const x = r() * w
    const y = r() * h
    const len = 24 + r() * 46
    const a = r() * Math.PI
    const x2 = x + Math.cos(a) * len
    const y2 = y + Math.sin(a) * len
    const cx = (x + x2) / 2 + (r() - 0.5) * 24
    const cy = (y + y2) / 2 + (r() - 0.5) * 24
    fibres += `<path d="M${x.toFixed(0)} ${y.toFixed(0)} Q${cx.toFixed(0)} ${cy.toFixed(0)} ${x2.toFixed(0)} ${y2.toFixed(0)}"/>`
  }
  let specks = ''
  for (let i = 0; i < (tone === 'day' ? 18 : 10); i++) {
    specks += `<circle cx="${(r() * w).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="${(0.8 + r() * 1.4).toFixed(1)}"/>`
  }
  const fibreCol = '#b9ab92'
  const speckCol = tone === 'day' ? '#4a4036' : tone === 'night' ? '#8c8473' : '#000000'
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<g fill="none" stroke="${fibreCol}" stroke-width="1.1" stroke-opacity="0.35" stroke-linecap="round">${fibres}</g>` +
    `<g fill="${speckCol}" fill-opacity="${tone === 'field' ? 0.18 : 0.4}">${specks}</g>` +
    `</svg>`
  )
}

/** Uneven stamp ink: paper-coloured speckles, denser at the worn edge, laid over a seal block (no filters). */
export function sealWearSvg(size: number, paper: string, seed = 3): string {
  const r = rng(seed)
  let dots = ''
  for (let i = 0; i < 140; i++) {
    const x = r() * size
    const y = r() * size
    // more wear near the edges, like a real hand-pressed stamp
    const edge = Math.min(x, y, size - x, size - y) < size * 0.12
    if (!edge && r() < 0.55) continue
    dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.6 + r() * (edge ? 2.6 : 1.4)).toFixed(1)}"/>`
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<g fill="${paper}">${dots}</g>` +
    `</svg>`
  )
}
