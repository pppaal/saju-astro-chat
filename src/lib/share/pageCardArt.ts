// The drawings of the page share pictures (pageCards.tsx), made of the ink parts we already have.
// They show the subject, not a person: no birth date and no result stands behind them.

import { elementSvg } from '@/lib/social/cardDesign/ink/art/elements'
import { sm, type P } from '@/lib/social/cardDesign/ink/art/draw'
import { planetSvg, type Planet } from '@/lib/social/cardDesign/ink/art/sky'
import {
  groupSvg,
  nestSvg,
  plate,
  starPath,
  svgUri,
  type Inks,
} from '@/lib/social/cardDesign/ink/art/svg'
import { tarotSvg } from '@/lib/social/cardDesign/ink/art/tarot'
import {
  ELEMENT_INK,
  INK,
  PAPER,
  PAPER_SHADE,
  type Element,
} from '@/lib/social/cardDesign/ink/tokens'

export interface CardArt {
  /** Ready for <img>. */
  src: string
  width: number
  height: number
  /** The colour it was printed for. Without it: paper. */
  ground?: string
  /** It stands this far above the lower edge. Without it: in the middle. */
  above?: number
}

const inks = (accent: string): Inks => ({ ink: INK, paper: PAPER, accent })
const at = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
}

/** The eight signs of saju (four pillars, two signs each) in the middle of a birth chart wheel. */
export function pillarsInWheel(): CardArt {
  const C = 300
  const spokes = Array.from({ length: 12 }, (_, i) => {
    const [x1, y1] = at(C, C, 212, i * 30 - 15)
    const [x2, y2] = at(C, C, 282, i * 30 - 15)
    return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}"/>`
  }).join('')
  const wheel = plate({
    w: 600,
    h: 600,
    accent: '',
    ink: `<circle cx="${C}" cy="${C}" r="282"/><circle cx="${C}" cy="${C}" r="212"/>${spokes}`,
    inks: inks(ELEMENT_INK.earth),
    stroke: 5,
    seed: 11,
    wobble: 2.4,
  })
  const planets: Array<[Planet, number, Element]> = [
    ['sun', -90, 'earth'],
    ['venus', -30, 'wood'],
    ['mars', 60, 'fire'],
    ['moon', 150, 'metal'],
    ['jupiter', 210, 'water'],
  ]
  const signs: Element[][] = [
    ['wood', 'fire', 'earth', 'metal'],
    ['water', 'earth', 'wood', 'fire'],
  ]
  const CELL = 86
  const parts = [
    nestSvg(wheel, 0, 0, 600, 600),
    ...planets.map(([p, deg, el]) => {
      const [x, y] = at(C, C, 247, deg)
      return nestSvg(planetSvg(p, inks(ELEMENT_INK[el])), x - 25, y - 25, 50, 50)
    }),
    ...signs.flatMap((row, r) =>
      row.map((el, c) => {
        const x = C - 2 * CELL + c * CELL
        const y = C - CELL - 6 + r * (CELL + 12)
        return nestSvg(elementSvg(el, { ink: INK, paper: PAPER }), x + 5, y + 5, 76, 76)
      })
    ),
  ]
  return { src: svgUri(groupSvg(600, 600, parts)), width: 430, height: 430 }
}

/** A life as one line: a tick every ten years, a dot for today and a star for the next turn. */
export function lifeCurve(): CardArt {
  const BASE = 380
  const pts: P[] = [
    [24, 196],
    [98, 132],
    [178, 178],
    [256, 262],
    [334, 220],
    [410, 118],
    [490, 156],
    [586, 226],
  ]
  const line = sm(pts)
  const ticks = Array.from(
    { length: 8 },
    (_, i) => `<path d="M${40 + i * 76} ${BASE - 10} L${40 + i * 76} ${BASE + 10}"/>`
  ).join('')
  const svg = plate({
    w: 610,
    h: 420,
    // Only the stretch from today to the next turn is coloured.
    accent: `<path d="${sm(pts.slice(3, 6))} L410 ${BASE} L256 ${BASE} Z"/>`,
    ink: [
      `<path d="${line}"/>`,
      `<path d="M14 ${BASE} L598 ${BASE}" stroke-width="5"/>`,
      `<g stroke-width="5">${ticks}</g>`,
      `<circle cx="256" cy="262" r="16" fill="${INK}"/>`,
      `<path d="${starPath(410, 58, 4, 32, 9)}" fill="${INK}" stroke="none"/>`,
    ].join(''),
    inks: inks(ELEMENT_INK.earth),
    stroke: 8,
    seed: 21,
    wobble: 2.4,
    register: 'translate(4 3)',
  })
  return { src: svgUri(svg), width: 450, height: 310 }
}

const LENS = 'M300 96 A150 150 0 0 1 300 350 A150 150 0 0 1 300 96 Z'

/** Two people as two rings that cross: a sun in one, a moon in the other. */
function rings(seed: number): string {
  const base = plate({
    w: 600,
    h: 446,
    accent: `<path d="${LENS}"/>`,
    ink: `<circle cx="220" cy="223" r="150"/><circle cx="380" cy="223" r="150"/>`,
    inks: inks(ELEMENT_INK.fire),
    stroke: 8,
    seed,
    wobble: 3,
    register: 'translate(5 4)',
  })
  return groupSvg(600, 446, [
    nestSvg(base, 0, 0, 600, 446),
    nestSvg(planetSvg('sun', inks(ELEMENT_INK.earth)), 112, 173, 100, 100),
    nestSvg(planetSvg('moon', inks(ELEMENT_INK.water)), 392, 173, 100, 100),
  ])
}

export function twoRings(): CardArt {
  return { src: svgUri(rings(31)), width: 470, height: 349 }
}

/** The same two rings inside a speech bubble: a question about two people. */
export function askAboutTwo(): CardArt {
  const bubble = plate({
    w: 600,
    h: 520,
    accent: '',
    ink: '<path d="M60 30 L540 30 C566 30 576 44 576 66 L576 372 C576 396 564 408 540 408 L232 408 L150 490 L158 408 L60 408 C34 408 24 396 24 372 L24 66 C24 44 34 30 60 30 Z"/>',
    inks: inks(ELEMENT_INK.fire),
    stroke: 8,
    seed: 41,
    wobble: 3,
  })
  const svg = groupSvg(600, 520, [
    nestSvg(bubble, 0, 0, 600, 520),
    nestSvg(rings(32), 92, 66, 416, 309),
  ])
  return { src: svgUri(svg), width: 450, height: 390 }
}

const card = (id: number) => svgUri(tarotSvg(id, inks(ELEMENT_INK.earth), PAPER_SHADE))

/** One card, The Star, drawn by us. */
export function oneCard(): CardArt {
  return { src: card(17), width: 306, height: 490 }
}

/** Any card of the deck, by its id. */
export const cardFace = card
