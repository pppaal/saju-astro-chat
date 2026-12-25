// The drawings of the website, cut from the ink art the social cards already use
// (src/lib/social/cardDesign/ink/art). Each one becomes a small static file, so a page or an error
// screen shows it with a plain <img> and no drawing code reaches the browser.
//
//   npx tsx scripts/site/ink-art.ts
//
// writes public/ink/<version>/<name>.svg, src/components/site/inkArtFiles.ts and
// src/lib/pwa/offlineArt.ts.
// To add a drawing: add one line to DRAWINGS, run the command, commit the result.
// Files under /public are cached for a year: when a drawing CHANGES, raise INK_ART_VERSION.
// tests/components/site/look.test.ts fails when the files and this recipe differ.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { elementSvg } from '@/lib/social/cardDesign/ink/art/elements'
import { moonPhasesSvg, solsticeSvg, wavesSvg } from '@/lib/social/cardDesign/ink/art/sky'
import type { Inks } from '@/lib/social/cardDesign/ink/art/svg'
import { tarotSvg } from '@/lib/social/cardDesign/ink/art/tarot'
import { animalSvg, type Animal } from '@/lib/social/cardDesign/ink/art/zodiac'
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
const animal = (name: Animal, ...crop: Crop): Drawing => ({
  sheet: () => animalSvg(name, INKS),
  crop,
})

export const DRAWINGS = {
  bell: element('metal', 31, 18, 103, 118),
  book: card(2, 88, 132, 237, 386),
  chariot: card(7, 61, 229, 265, 254),
  cliff: card(0, 58, 110, 297, 427),
  coin: card(64, 83, 201, 240, 237),
  cup: card(36, 118, 205, 169, 239),
  cups: card(14, 83, 179, 236, 313),
  dog: animal('dog', 46, 127, 460, 373),
  dragon: animal('dragon', 42, 45, 553, 435),
  drops: card(12, 64, 127, 272, 364),
  flame: element('fire', 32, 24, 103, 126),
  goat: animal('goat', 91, 89, 361, 458),
  horn: card(20, 57, 181, 325, 328),
  horse: animal('horse', 89, 85, 376, 425),
  key: card(5, 98, 135, 203, 361),
  lantern: card(9, 66, 132, 271, 363),
  leaf: card(13, 50, 133, 296, 400),
  lock: card(15, 93, 131, 210, 367),
  monkey: animal('monkey', 113, 138, 435, 359),
  moon: card(18, 63, 121, 277, 412),
  moons: { sheet: () => moonPhasesSvg(INKS), crop: [22, 31, 956, 177] },
  mountain: element('earth', 0, 36, 160, 123),
  ox: animal('ox', 54, 124, 475, 376),
  pig: animal('pig', 43, 164, 513, 337),
  rabbit: animal('rabbit', 51, 84, 476, 412),
  rat: animal('rat', 63, 193, 508, 357),
  rings: card(6, 71, 108, 260, 296),
  rooster: animal('rooster', 82, 86, 486, 410),
  rose: card(8, 74, 154, 251, 353),
  scales: card(11, 79, 152, 248, 359),
  snake: animal('snake', 32, 171, 485, 334),
  sprout: element('wood', 28, 29, 110, 119),
  staff: card(1, 83, 149, 233, 361),
  star: card(17, 59, 124, 296, 393),
  sun: card(19, 52, 140, 298, 387),
  sunrise: { sheet: () => solsticeSvg(INKS), crop: [30, 47, 739, 420] },
  sword: card(50, 120, 180, 163, 274),
  throne: card(4, 73, 167, 255, 328),
  tiger: animal('tiger', 13, 169, 581, 325),
  tower: card(16, 91, 123, 219, 399),
  wand: card(22, 89, 188, 231, 261),
  water: element('water', 19, 52, 127, 91),
  waves: { sheet: () => wavesSvg(INKS, 800, 3), crop: [21, 25, 760, 98] },
  wheat: card(3, 70, 178, 265, 334),
  wheel: card(10, 80, 158, 245, 283),
  wreath: card(21, 73, 154, 260, 353),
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

/** The offline page can't load a file, so its drawing travels inside the page. */
export function offlineArtModule(): string {
  return [
    '// Written by scripts/site/ink-art.ts. Do not edit by hand.',
    'export const OFFLINE_ART =',
    `  '${bakeDrawing('cliff')}'`,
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
  writeFileSync(path.join(root, 'src/lib/pwa/offlineArt.ts'), offlineArtModule())
}
