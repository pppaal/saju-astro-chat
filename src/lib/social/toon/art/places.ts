// src/lib/social/toon/art/places.ts
//
// Where a panel happens. Few large shapes in a slightly darker tone of the ground, so the faces stay the
// strongest thing in the picture. Field: 800 x 1000. `back` lies behind the people, `front` before their bodies.
import type { Box, ToonGround, ToonPlace } from '../types'
import {
  GREEN,
  INK,
  NIGHT,
  PAPER,
  PINK,
  RED,
  SAND,
  at,
  dot,
  fill,
  line,
  n,
  oval,
  roundRect,
  shape,
  withWeight,
} from './kit'

export const GROUND: Record<ToonGround, string> = {
  cream: PAPER,
  sand: SAND,
  green: GREEN,
  pink: PINK,
  red: RED,
  night: NIGHT,
  black: INK,
}
/** A second tone of the same ground: rays, walls, dots. */
export const TONE: Record<ToonGround, string> = {
  cream: '#ece2cb',
  sand: '#dfca97',
  green: '#b9c6a4',
  pink: '#deb5a7',
  red: '#cb4a3b',
  night: '#31424e',
  black: '#322c26',
}
export const isDarkGround = (g: ToonGround): boolean =>
  g === 'red' || g === 'night' || g === 'black'

export interface PlaceArt {
  back: string
  front: string
  /** upper edge of what stands in front */
  frontTop: number
}

export interface PlaceInput {
  ground: ToonGround
  /** the middle of the rays: the most important face */
  focus: readonly [number, number]
  roll: () => number
  /** bubbles and big letters: a small thing half hidden behind them is left out */
  covered?: readonly Box[]
}

/** A small thing on the wall, or nothing when words lie on it. */
const seen = (p: PlaceInput, b: Box, draw: () => string): string =>
  p.covered?.some((c) => c.x < b.x + b.w && b.x < c.x + c.w && c.y < b.y + b.h && b.y < c.y + c.h)
    ? ''
    : draw()

const star4 = (x: number, y: number, r: number, f: string): string =>
  fill(
    `M${n(x)} ${n(y - r)}Q${n(x + r * 0.14)} ${n(y - r * 0.14)} ${n(x + r)} ${n(y)}Q${n(x + r * 0.14)} ${n(y + r * 0.14)} ${n(x)} ${n(y + r)}Q${n(x - r * 0.14)} ${n(y + r * 0.14)} ${n(x - r)} ${n(y)}Q${n(x - r * 0.14)} ${n(y - r * 0.14)} ${n(x)} ${n(y - r)}Z`,
    f
  )

export function rays(x: number, y: number, color: string, many = 14): string {
  let d = ''
  for (let i = 0; i < many; i++) {
    const a = (i * 2 * Math.PI) / many - 0.1
    const b = a + Math.PI / many
    d += `M${n(x)} ${n(y)}L${n(x + 1500 * Math.cos(a))} ${n(y + 1500 * Math.sin(a))}L${n(x + 1500 * Math.cos(b))} ${n(y + 1500 * Math.sin(b))}Z`
  }
  return fill(d, color)
}

function dots(p: PlaceInput): string {
  const c = TONE[p.ground]
  let s = ''
  for (let r = 0; r < 17; r++)
    for (let i = 0; i < 13; i++) {
      const y = 1000 - r * 62
      const size = 21 * (1 - r / 18)
      if (size > 3) s += dot(28 + i * 64 + (r % 2) * 32, y, n(size), c)
    }
  return s
}

function stars(p: PlaceInput): string {
  const light = isDarkGround(p.ground)
  const c = light ? PAPER : TONE[p.ground]
  let s = ''
  // a loose grid, so that two stars never stick together
  for (let r = 0; r < 6; r++)
    for (let i = 0; i < 5; i++) {
      const x = 70 + i * 165 + (p.roll() - 0.5) * 100
      const y = 70 + r * 150 + (p.roll() - 0.5) * 90
      const kind = p.roll()
      s += kind < 0.42 ? star4(x, y, 13 + p.roll() * 16, c) : dot(x, y, 3 + p.roll() * 4, c)
    }
  return s
}

function bed(p: PlaceInput): PlaceArt {
  const wood = TONE[p.ground]
  const cover = p.ground === 'pink' || p.ground === 'red' ? SAND : PINK
  let marks = ''
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 86
    const y = 938 + (i % 2) * 30
    marks += `M${x - 9} ${y}L${x + 9} ${y}M${x} ${y - 9}L${x} ${y + 9}`
  }
  return {
    back:
      shape('M40 1000L40 560C40 470 130 440 400 440C670 440 760 470 760 560L760 1000Z', wood, 8) +
      line(
        'M150 1000L150 500M275 1000L275 478M400 1000L400 472M525 1000L525 478M650 1000L650 500',
        INK,
        5
      ) +
      shape(
        'M120 640C200 610 600 610 680 640C716 720 712 800 690 900L110 900C88 800 84 720 120 640Z',
        PAPER,
        7
      ) +
      line('M150 670C176 690 196 700 214 704M650 670C624 690 604 700 586 704', INK, 5),
    front:
      shape(
        'M-40 880C80 846 180 896 310 882C450 866 570 896 690 868C750 856 810 866 860 860L860 1040L-40 1040Z',
        cover,
        8
      ) + line(marks, RED, 6),
    frontTop: 868,
  }
}

function couch(p: PlaceInput): PlaceArt {
  const c = p.ground === 'red' || p.ground === 'pink' ? GREEN : RED
  const l = c === RED ? PAPER : INK
  return {
    back:
      // a picture on the wall and a lamp
      seen(
        p,
        { x: 84, y: 96, w: 150, h: 116 },
        () =>
          shape(roundRect(84, 96, 150, 116, 4), PAPER, 7) +
          line('M96 190L140 140L168 170L190 150L222 190', INK, 5) +
          dot(196, 128, 10, RED)
      ) +
      seen(
        p,
        { x: 650, y: 158, w: 100, h: 92 },
        () =>
          line('M700 1000L700 250', INK, 9) + shape('M650 250L750 250L724 158L676 158Z', SAND, 7)
      ) +
      shape(
        'M-30 1000L-30 690C-30 610 30 590 120 590L680 590C770 590 830 610 830 690L830 1000Z',
        c,
        9
      ) +
      line('M400 600L400 1000M60 640C40 660 34 690 34 720M740 640C760 660 766 690 766 720', l, 5),
    front:
      shape('M-60 1040L-60 850C-60 790 70 790 84 850L96 1040Z', c, 9) +
      shape('M860 1040L860 850C860 790 730 790 716 850L704 1040Z', c, 9) +
      line('M-10 850C6 838 28 838 40 852M810 850C794 838 772 838 760 852', l, 5),
    frontTop: 1000,
  }
}

function kitchen(p: PlaceInput): PlaceArt {
  const t = TONE[p.ground]
  let tiles = ''
  for (let x = 0; x <= 800; x += 100) tiles += `M${x} 560L${x} 1000`
  for (let y = 560; y <= 1000; y += 80) tiles += `M0 ${y}L800 ${y}`
  const jar = (x: number, h: number, f: string): string =>
    shape(roundRect(x, 262 - h, 62, h, 10), f, 6) +
    shape(roundRect(x + 6, 246 - h, 50, 20, 5), INK, 5)
  return {
    back:
      line(tiles, t, 6) +
      fill('M0 548L800 548L800 562L0 562Z', t) +
      seen(
        p,
        { x: 30, y: 140, w: 300, h: 140 },
        () =>
          shape('M30 262L330 262L330 280L30 280Z', INK, 5) +
          jar(48, 92, SAND) +
          jar(128, 70, RED) +
          jar(206, 104, PAPER)
      ) +
      // the fridge with its note
      shape(roundRect(560, 150, 260, 900, 22), PAPER, 9) +
      line('M562 430L820 430M592 330L592 396M592 466L592 560', INK, 8) +
      seen(
        p,
        { x: 640, y: 206, w: 100, h: 104 },
        () =>
          at(
            690,
            260,
            1,
            () =>
              shape('M-46 -40L44 -44L48 40L-42 46Z', SAND, 5) +
              line('M-26 -14L24 -16M-24 8L12 6', INK, 5),
            5
          ) + dot(690, 214, 9, RED)
      ),
    front: '',
    frontTop: 1000,
  }
}

function office(p: PlaceInput): PlaceArt {
  const t = TONE[p.ground]
  let blinds = ''
  for (let i = 1; i < 7; i++) blinds += `M452 ${100 + i * 46}L752 ${100 + i * 46}`
  return {
    back:
      shape(roundRect(444, 92, 316, 330, 4), t, 8) +
      line(blinds, isDarkGround(p.ground) ? PAPER : INK, 5) +
      seen(
        p,
        { x: 84, y: 114, w: 132, h: 132 },
        () =>
          oval(150, 180, 66, PAPER, 9) +
          line('M150 180L150 138M150 180L180 196', RED, 8) +
          line('M150 126L150 132M150 228L150 234M96 180L102 180M198 180L204 180', INK, 6)
      ) +
      // a plant that gets no light
      shape('M34 1000L48 760L172 760L186 1000Z', RED, 8) +
      shape('M108 764C60 700 40 620 52 560C96 600 116 680 112 764Z', GREEN, 7) +
      shape('M108 764C110 690 140 610 196 580C200 660 160 730 116 768Z', GREEN, 7) +
      shape('M106 764C90 690 100 590 124 530C150 600 140 690 116 764Z', GREEN, 7),
    front:
      shape('M-40 916L840 916L840 1040L-40 1040Z', SAND, 9) +
      line('M60 958L240 958M600 966L720 966', INK, 5),
    frontTop: 916,
  }
}

function street(p: PlaceInput): PlaceArt {
  const t = TONE[p.ground]
  const lit = isDarkGround(p.ground)
  const house = (x: number, y: number, w: number): string => {
    let win = ''
    for (let r = 0; r < 6; r++)
      for (let i = 0; i < Math.floor(w / 52); i++)
        if ((r * 3 + i * 5 + x) % 4 !== 1)
          win += roundRect(x + 18 + i * 50, y + 34 + r * 74, 24, 36, 2)
    return (
      shape(`M${x} 1020L${x} ${y}L${x + w} ${y}L${x + w} 1020Z`, t, 7) +
      fill(win, lit ? SAND : PAPER)
    )
  }
  return {
    back:
      house(-20, 330, 200) +
      house(620, 290, 220) +
      house(170, 470, 160) +
      house(470, 440, 160) +
      line('M726 1000L726 250C726 200 640 196 634 236', INK, 13) +
      shape('M600 246L668 246L654 214L614 214Z', INK, 6) +
      fill('M610 252L658 252L700 420L568 420Z', lit ? '#4c5b60' : PAPER),
    front: '',
    frontTop: 1000,
  }
}

function party(p: PlaceInput): PlaceArt {
  let flags = line('M-10 70C200 190 600 190 810 70', INK, 6)
  const colors = [RED, PAPER, INK, SAND]
  for (let i = 0; i < 8; i++) {
    const u = (i + 0.5) / 8
    const v = 1 - u
    const x = v * v * -10 + 2 * u * v * 400 + u * u * 810
    const y = v * v * 70 + 2 * u * v * 190 + u * u * 70
    flags += shape(
      `M${n(x - 32)} ${n(y - 5)}L${n(x + 32)} ${n(y - 5)}L${n(x + 2)} ${n(y + 62)}Z`,
      colors[i % 4],
      6
    )
  }
  let bits = ''
  for (let i = 0; i < 30; i++) {
    const x = 40 + ((i * 197) % 730)
    const y = 230 + ((i * 131) % 700)
    const kind = i % 3
    const turn = p.roll() * 180
    bits += at(
      x,
      y,
      1,
      () =>
        kind === 0
          ? shape(
              'M-11 -11L11 -11L11 11L-11 11Z',
              [RED, SAND, PAPER][i % 3 === 0 ? ((i / 3) % 3) | 0 : 0],
              5
            )
          : kind === 1
            ? line(
                'M-18 0C-10 -12 -2 12 6 0C10 -8 14 -8 18 -2',
                isDarkGround(p.ground) ? PAPER : INK,
                6
              )
            : dot(0, 0, 8, p.ground === 'red' ? PAPER : RED),
      turn
    )
  }
  return { back: flags + bits, front: '', frontTop: 1000 }
}

export function drawPlace(place: ToonPlace, p: PlaceInput): PlaceArt {
  const only = (back: string): PlaceArt => ({ back, front: '', frontTop: 1000 })
  return ((): PlaceArt => {
    switch (place) {
      case 'plain':
        return only('')
      case 'rays':
        return only(rays(p.focus[0], p.focus[1], TONE[p.ground]))
      case 'dots':
        return only(dots(p))
      case 'stars':
        return only(stars(p))
      case 'bed':
        return withWeightPlace(() => bed(p))
      case 'couch':
        return withWeightPlace(() => couch(p))
      case 'kitchen':
        return withWeightPlace(() => kitchen(p))
      case 'office':
        return withWeightPlace(() => office(p))
      case 'street':
        return withWeightPlace(() => street(p))
      case 'party':
        return withWeightPlace(() => party(p))
    }
  })()
}

/** Things behind people get a thinner line than the people. */
function withWeightPlace(draw: () => PlaceArt): PlaceArt {
  let out: PlaceArt = { back: '', front: '', frontTop: 1000 }
  withWeight(0.85, () => {
    out = draw()
    return ''
  })
  return out
}
