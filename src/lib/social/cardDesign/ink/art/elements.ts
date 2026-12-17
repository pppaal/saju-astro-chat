// Five-element marks (original). One shape per element, always in its own fixed colour, 160x160:
// Wood = sprout, Fire = flame, Earth = mountain on layered ground, Metal = temple bell, Water = waves.
// (Earth was two round hills, which read as a sunrise or a cloud at row size; Metal was a ring, which read
// as a coin or a button, and coins are off-brand.)
import { ELEMENT_INK, type Element } from '../tokens'
import { sm, type P } from './draw'
import { plate, wave, type Inks } from './svg'

/** A sine-like wave as points, so two waves can bound a filled band. */
function wavePts(x0: number, x1: number, y: number, L: number, A: number): P[] {
  const out: P[] = []
  for (let x = x0; x <= x1 + 0.01; x += L / 8)
    out.push([x, y - Math.sin(((x - x0) / L) * Math.PI * 2) * A])
  return out
}
const poly = (pts: P[]) => 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L')

const MOUNTAIN: P[] = [
  [10, 124, 1],
  [34, 88],
  [56, 54],
  [68, 42],
  [80, 50],
  [98, 78],
  [108, 90],
  [120, 78],
  [132, 74],
  [142, 86],
  [150, 124, 1],
]
const BELL: P[] = [
  [60, 36, 1],
  [50, 46],
  [46, 72],
  [44, 102],
  [38, 126, 1],
  [122, 126, 1],
  [116, 102],
  [114, 72],
  [110, 46],
  [100, 36, 1],
]
const WATER_BAND = `${poly(wavePts(26, 134, 98, 36, 9))} L${poly([...wavePts(26, 134, 124, 36, 9)].reverse()).slice(1)} Z`

const MARK: Record<Element, { accent: string; ink: string }> = {
  wood: {
    accent: `<path d="M80 98 C54 98 36 80 34 58 C58 58 76 74 80 98 Z"/><path d="M80 76 C104 76 122 58 126 36 C100 36 84 52 80 76 Z"/>`,
    ink: `<path d="M80 140 L80 48"/><path d="M80 98 C54 98 36 80 34 58 C58 58 76 74 80 98 Z"/><path d="M80 76 C104 76 122 58 126 36 C100 36 84 52 80 76 Z"/><path d="M48 140 L112 140"/>`,
  },
  fire: {
    accent: `<path d="M80 140 C46 140 32 112 42 86 C50 66 66 56 70 30 C88 46 96 62 92 80 C100 74 106 68 108 58 C122 76 128 100 118 120 C110 134 96 140 80 140 Z"/>`,
    ink: `<path d="M80 140 C46 140 32 112 42 86 C50 66 66 56 70 30 C88 46 96 62 92 80 C100 74 106 68 108 58 C122 76 128 100 118 120 C110 134 96 140 80 140 Z"/><path d="M80 132 C66 132 60 120 64 108 C68 98 76 94 80 82 C90 96 98 108 94 120 C90 128 86 132 80 132 Z"/>`,
  },
  earth: {
    // a two-peaked mountain standing on layered ground: land, not a sunrise and not a framed square
    accent: `<path d="${sm(MOUNTAIN, true)}"/>`,
    ink: `<path d="${sm(MOUNTAIN)}"/><path d="M46 70 L58 78 L70 66 M100 82 L110 92" stroke-width="5"/><path d="M4 124 L156 124"/><path d="M24 139 L136 139" stroke-width="6"/><path d="M50 152 L110 152" stroke-width="6"/>`,
  },
  metal: {
    // a temple bell (struck from outside, so no clapper): hanging loop, bands and the round striking boss
    accent: `<path d="${sm(BELL, true)}"/>`,
    ink: `<path d="M70 36 C70 20 90 20 90 36"/><path d="${sm(BELL, true)}"/><path d="M49 52 L111 52 M45 108 L115 108" stroke-width="5"/><circle cx="80" cy="86" r="10" stroke-width="5"/>`,
  },
  water: {
    accent: `<path d="${WATER_BAND}"/>`,
    ink: `<path d="${wave(26, 134, 64, 36, 10)}"/><path d="${wave(26, 134, 96, 36, 10)}"/><path d="${wave(26, 134, 128, 36, 10)}"/>`,
  },
}

export function elementSvg(
  el: Element,
  inks: Pick<Inks, 'ink' | 'paper'>,
  size = 160,
  accent?: string
): string {
  const m = MARK[el]
  return plate({
    w: 160,
    h: 160,
    accent: m.accent,
    ink: m.ink,
    inks: { ...inks, accent: accent ?? ELEMENT_INK[el] },
    stroke: 7,
    seed: 90 + el.length,
    wobble: 2.2,
  }).replace('width="160" height="160"', `width="${size}" height="${size}"`)
}
