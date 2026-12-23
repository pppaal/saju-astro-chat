// The drawings of the website, cut from the ink art the social cards already use
// (src/lib/social/cardDesign/ink/art). Each one becomes a small static file, so a page or an error
// screen shows it with a plain <img> and no drawing code reaches the browser.
//
//   npx tsx scripts/site/ink-art.ts
//
// writes public/ink/<version>/<name>.svg and src/components/site/inkArtFiles.ts.
// To add a drawing: add one line to DRAWINGS, run the command, commit the result.
// Files under /public are cached for a year: when a drawing CHANGES, raise INK_ART_VERSION.
// tests/components/site/look.test.ts fails when the files and this recipe differ.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { elementSvg } from '@/lib/social/cardDesign/ink/art/elements'
import { moonPhasesSvg, solsticeSvg, wavesSvg } from '@/lib/social/cardDesign/ink/art/sky'
import type { Inks } from '@/lib/social/cardDesign/ink/art/svg'
import { tarotSvg } from '@/lib/social/cardDesign/ink/art/tarot'
import { INK, PAPER, SEAL, type Element } from '@/lib/social/cardDesign/ink/tokens'

export const INK_ART_VERSION = 'v1'

/** x, y, width, height of the drawing inside its original sheet. */
type Crop = readonly [number, number, number, number]
type Drawing = { sheet: () => string; crop: Crop }

const INKS: Inks = { ink: INK, accent: SEAL, paper: PAPER }

/** The motif of one tarot card, without its frame, numeral and name. */
const card = (id: number, ...crop: Crop): Drawing => ({
  sheet: () => tarotSvg(id, INKS, 'none'),
  crop,
})
const element = (name: Element, ...crop: Crop): Drawing => ({
  sheet: () => elementSvg(name, INKS, 160, SEAL),
  crop,
})

export const DRAWINGS = {
  bell: element('metal', 31, 18, 103, 118),
  book: card(2, 88, 132, 237, 386),
  cliff: card(0, 58, 110, 297, 427),
  cups: card(14, 83, 179, 236, 313),
  flame: element('fire', 32, 24, 103, 126),
  horn: card(20, 57, 181, 325, 328),
  key: card(5, 98, 135, 203, 361),
  lantern: card(9, 66, 132, 271, 363),
  leaf: card(13, 50, 133, 296, 400),
  lock: card(15, 93, 131, 210, 367),
  moon: card(18, 63, 121, 277, 412),
  moons: { sheet: () => moonPhasesSvg(INKS), crop: [22, 31, 956, 177] },
  mountain: element('earth', 0, 36, 160, 123),
  rings: card(6, 71, 108, 260, 296),
  scales: card(11, 79, 152, 248, 359),
  sprout: element('wood', 28, 29, 110, 119),
  star: card(17, 59, 124, 296, 393),
  sun: card(19, 52, 140, 298, 387),
  sunrise: { sheet: () => solsticeSvg(INKS), crop: [30, 47, 739, 420] },
  tower: card(16, 91, 123, 219, 399),
  water: element('water', 19, 52, 127, 91),
  waves: { sheet: () => wavesSvg(INKS, 800, 3), crop: [21, 25, 760, 98] },
  wheel: card(10, 80, 158, 245, 283),
} satisfies Record<string, Drawing>

export type DrawingName = keyof typeof DRAWINGS

/** True when a pen line has at least one point inside the crop. Arcs and relative paths are always kept. */
function touches(d: string, [x, y, w, h]: Crop): boolean {
  if (/[^MLCQZ\d\s.,-]/.test(d)) return true
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
  for (let i = 0; i + 1 < n.length; i += 2) {
    if (n[i] >= x && n[i] <= x + w && n[i + 1] >= y && n[i + 1] <= y + h) return true
  }
  return false
}

/** One finished file: the cropped sheet, without the lines outside it, numbers rounded to what the eye can see. */
export function bakeDrawing(name: DrawingName): string {
  const { sheet, crop } = DRAWINGS[name]
  const [x, y, w, h] = crop
  const digits = w > 180 ? 0 : 1
  const round = (n: string) => String(Number(Number(n).toFixed(digits)))
  return sheet()
    .replace(
      /^<svg[^>]*>/,
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">`
    )
    .replace(/<rect[^>]*fill="none"\/>/g, '')
    .replace(/<rect x="(16|40)" y="\1"[^>]*\/>/g, '') // the two frames of a card
    .replace(/<path [^>]*?d="([^"]*)"[^>]*\/>/g, (path, d: string) =>
      touches(d, crop) ? path : ''
    )
    .replace(/ d="([^"]*)"/g, (_m, d: string) => ` d="${d.replace(/-?\d+\.\d+/g, round)}"`)
}

/** The table InkArt reads: every name with its size, so the page keeps the space free before the file is there. */
export function sizesModule(): string {
  const rows = Object.entries(DRAWINGS).map(
    ([name, { crop }]) => `  ${name}: [${crop[2]}, ${crop[3]}],`
  )
  return [
    '// Written by scripts/site/ink-art.ts. Do not edit by hand.',
    `export const INK_ART_FOLDER = '/ink/${INK_ART_VERSION}'`,
    '',
    '/** name: [width, height] */',
    'export const INK_ART_SIZES = {',
    ...rows,
    '} as const',
    '',
  ].join('\n')
}

if (process.argv[1] && path.basename(process.argv[1]) === 'ink-art.ts') {
  const root = path.resolve(process.argv[1], '../../..')
  const folder = path.join(root, 'public/ink', INK_ART_VERSION)
  mkdirSync(folder, { recursive: true })
  for (const name of Object.keys(DRAWINGS) as DrawingName[]) {
    writeFileSync(path.join(folder, `${name}.svg`), bakeDrawing(name))
  }
  writeFileSync(path.join(root, 'src/components/site/inkArtFiles.ts'), sizesModule())
}
