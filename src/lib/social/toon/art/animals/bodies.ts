// src/lib/social/toon/art/animals/bodies.ts
//
// The twelve from the neck down, facing us. Origin = the base of the neck. No arms: the stage adds them.

import type { ToonAnimal } from '../../types'
import {
  GREEN,
  INK,
  PAPER,
  PINK,
  RED,
  SAND,
  at,
  bar,
  both,
  chain,
  dot,
  fill,
  line,
  oval,
  ridges,
  roundRect,
  shape,
  union,
  type Knot,
} from '../kit'
import { edge } from './mood'

export const GOAT_PLAID = 'url(#goat-plaid)'
export const RAT_CHECK = 'url(#rat-check)'
export const MONKEY_STRIPES = 'url(#monkey-stripes)'
export const PIG_DOTS = 'url(#pig-dots)'

const pattern = (id: string, w: number, h: number, inside: string, transform = ''): string =>
  `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"${
    transform ? ` patternTransform="${transform}"` : ''
  }>${inside}</pattern>`
const rect = (w: number, h: number, color: string): string =>
  `<rect width="${w}" height="${h}" fill="${color}"/>`

export const DEFS: Partial<Record<ToonAnimal, string>> = {
  goat: pattern(
    'goat-plaid',
    84,
    84,
    rect(84, 84, PAPER) +
      `<path d="M0 42.5H34M0 51H34M0 59.5H34M0 68H34M0 76.5H34M42.5 0V34M51 0V34M59.5 0V34M68 0V34M76.5 0V34" stroke="${RED}" stroke-width="4"/>` +
      rect(34, 34, RED) +
      `<path d="M59.5 34V84M34 59.5H84" stroke="${INK}" stroke-width="4"/>`,
    'rotate(8)'
  ),
  // a checked shirt, never stripes
  rat: pattern(
    'rat-check',
    40,
    40,
    rect(40, 40, PINK) + `<path d="M0 20H40M20 0V40" stroke="${INK}" stroke-width="3.5"/>`
  ),
  monkey: pattern('monkey-stripes', 30, 44, rect(30, 44, PAPER) + rect(30, 18, RED)),
  pig: pattern(
    'pig-dots',
    44,
    44,
    rect(44, 44, INK) + dot(11, 11, 6, PAPER) + dot(33, 33, 6, PAPER)
  ),
}

/** Everybody was drawn with the neck at y = 58. */
const from58 = (draw: () => string): string => at(0, -58, 1, draw)

const BUST =
  'M-28 40C-34 74 -96 74 -112 126C-120 160 -122 200 -124 430L124 430C122 200 120 160 112 126C96 74 34 74 28 40Z'
const SMALL =
  'M-24 40C-30 72 -72 72 -84 116C-92 150 -94 200 -98 430L98 430C94 200 92 150 84 116C72 72 30 72 24 40Z'

const WIDE =
  'M-34 40C-40 74 -112 70 -132 126C-144 166 -150 206 -154 430L154 430C150 206 144 166 132 126C112 70 40 74 34 40Z'

const SNAKE_TAIL: readonly Knot[] = [
  [-96, 390, 34],
  [-152, 290, 25],
  [-164, 196, 18],
  [-140, 130, 12],
  [-158, 74, 5],
]

/** The Horse's running number, drawn by hand so that no font is needed. */
const bib = (): string =>
  at(
    0,
    226,
    1,
    () =>
      shape(roundRect(-68, -40, 136, 82, 6), PAPER, 6) +
      bar(
        'M-55 -9C-53 -24 -33 -24 -33 -9C-33 2 -52 12 -55 24L-32 24' +
          'M-15 -20C-26 -20 -26 25 -15 25C-4 25 -4 -20 -15 -20Z' +
          'M5 -9C7 -24 27 -24 27 -9C27 2 8 12 5 24L28 24' +
          'M53 -19C41 -13 37 0 37 11C37 29 57 29 57 12C57 -1 40 0 37 11',
        INK,
        9
      ) +
      dot(-60, -32, 3) +
      dot(60, -32, 3),
    -3
  )

export const BODY: Record<ToonAnimal, () => string> = {
  goat: () =>
    from58(
      () =>
        shape(
          'M-52 46C-104 62 -140 130 -150 210C-158 270 -164 340 -168 430L168 430C164 340 158 270 150 210C140 130 104 62 52 46C30 84 -30 84 -52 46Z',
          GOAT_PLAID
        ) +
        shape(
          'M-52 46C-34 80 -14 92 0 108C14 92 34 80 52 46C64 52 70 58 76 66C60 104 26 128 0 146C-26 128 -60 104 -76 66C-70 58 -64 52 -52 46Z',
          GOAT_PLAID
        ) +
        line('M0 146L0 430')
    ),
  horse: () =>
    from58(
      () =>
        shape(BUST, RED) +
        shape(
          'M-76 82C-70 122 -88 150 -104 166L-108 430L108 430L104 166C88 150 70 122 76 82L46 68C42 134 -42 134 -46 68Z',
          INK
        ) +
        line(
          'M-56 74C-50 146 50 146 56 74M-88 88C-84 130 -98 152 -108 164M88 88C84 130 98 152 108 164',
          PAPER,
          4
        ) +
        bib()
    ),
  ox: () =>
    from58(
      () =>
        shape(
          'M-34 40C-40 74 -116 74 -134 130C-142 166 -146 206 -148 430L148 430C146 206 142 166 134 130C116 74 40 74 34 40Z'
        ) +
        shape('M-34 78L0 108L34 78L46 98L16 126L0 112L-16 126L-46 98Z', PAPER, 6) +
        shape('M-14 114L14 114L10 136L26 250L0 284L-26 250L-10 136Z', RED, 7) +
        line('M-10 136L10 136', INK, 5) +
        // three pens in the shirt pocket: he will need them
        shape('M50 190L104 188L102 246Q77 256 53 247Z', PAPER, 6) +
        bar('M64 190L63 168M78 189L78 164M92 188L93 170', INK, 7)
    ),
  tiger: () =>
    from58(
      () =>
        shape(
          'M-34 40C-40 70 -126 66 -148 126C-158 166 -162 206 -164 430L164 430C162 206 158 166 148 126C126 66 40 70 34 40Z',
          RED
        ) +
        shape(
          'M-72 72C-66 110 -84 150 -84 430L84 430C84 150 66 110 72 72L44 66C38 104 -38 104 -44 66Z',
          INK
        ) +
        fill(
          'M-146 130L-104 142L-150 152ZM146 130L104 142L150 152ZM-154 178L-104 188L-158 202ZM154 178L104 188L158 202ZM-160 232L-108 240L-162 254ZM160 232L108 240L162 254ZM-162 290L-110 296L-163 310ZM162 290L110 296L163 310Z'
        ) +
        // a gold chain with the key of the thermostat
        line('M-50 80C-38 150 -14 168 0 172C14 168 38 150 50 80', SAND, 6) +
        oval(0, 186, 15, SAND, 6)
    ),
  rabbit: () =>
    from58(
      () =>
        shape(BUST, RED) +
        shape(
          'M-40 62C-30 110 -20 130 0 150C20 130 30 110 40 62L22 54C14 70 -14 70 -22 54Z',
          PAPER,
          7
        ) +
        line('M0 150L0 430') +
        dot(15, 184, 6) +
        dot(15, 230, 6) +
        dot(15, 276, 6)
    ),
  dragon: () =>
    from58(
      () =>
        shape(BUST) +
        shape('M46 58C40 104 22 132 -2 156L-26 128C0 106 14 84 20 52Z', RED, 7) +
        shape('M-46 58C-40 116 -8 168 34 204L58 176C22 144 -10 100 -20 52Z', RED, 7) +
        line('M44 194L48 430') +
        // clouds, as on a robe that cost too much
        line(
          'M-92 236C-96 218 -72 214 -70 228C-62 216 -44 224 -50 238C-40 240 -42 252 -54 252L-86 252C-100 252 -102 240 -92 236ZM-60 330C-64 312 -40 308 -38 322C-30 310 -12 318 -18 332C-8 334 -10 346 -22 346L-54 346C-68 346 -70 334 -60 330Z',
          INK,
          5
        )
    ),
  snake: () =>
    from58(
      () =>
        union(chain(SNAKE_TAIL), GREEN) +
        ridges(SNAKE_TAIL, 3, INK, 6, 4) +
        // always cold: a sweater two sizes too big
        shape(
          'M-44 74C-56 96 -106 92 -122 140C-132 178 -136 220 -140 430L140 430C136 220 132 178 122 140C106 92 56 96 44 74Z',
          RED
        ) +
        line(
          'M-108 172L-84 192L-60 172L-36 192L-12 172L12 192L36 172L60 192L84 172L108 192M-114 214L-90 234L-66 214L-42 234L-18 214L6 234L30 214L54 234L78 214L102 234L116 222',
          PAPER,
          6
        ) +
        union(
          chain([
            [0, -10, 31],
            [0, 74, 33],
          ]),
          GREEN
        ) +
        // the collar is long, because the neck is
        shape('M-41 26C-18 36 18 36 41 26L48 104C22 120 -22 120 -48 104Z', RED) +
        line('M-26 38L-29 108M-9 41L-10 112M9 41L10 112M26 38L29 108', INK, 5) +
        line('M-40 40C-18 50 18 50 40 40', INK, 5)
    ),
  monkey: () =>
    from58(
      () =>
        shape(SMALL, MONKEY_STRIPES) +
        shape('M-30 58C-18 86 18 86 30 58L42 74C22 106 -22 106 -42 74Z', PAPER, 6)
    ),
  rooster: () =>
    from58(
      () =>
        edge(BUST) +
        shape(BUST, INK) +
        shape(
          'M-44 70C-30 120 -14 150 0 172C14 150 30 120 44 70L24 60C14 76 -14 76 -24 60Z',
          PAPER,
          6
        ) +
        line('M-44 70C-52 122 -26 164 0 188C26 164 52 122 44 70', PAPER, 4) +
        shape('M0 128L-34 112L-32 146ZM0 128L34 112L32 146Z', RED, 5) +
        dot(0, 212, 5, PAPER) +
        dot(0, 256, 5, PAPER)
    ),
  dog: () =>
    from58(
      () =>
        edge(BUST) +
        shape(BUST, INK) +
        shape('M-46 66C-20 92 20 92 46 66L30 96L0 138L-30 96Z', RED, 7) +
        dot(-10, 96, 4, PAPER) +
        dot(10, 96, 4, PAPER) +
        dot(0, 114, 4, PAPER) +
        // the leash is on already, he is early
        line('M34 100C74 150 78 214 40 240C10 260 -2 300 24 330C44 352 40 390 30 420', RED, 11) +
        oval(33, 98, 9, SAND, 5)
    ),
  pig: () =>
    from58(
      () =>
        edge(WIDE) +
        shape(WIDE, PIG_DOTS) +
        shape('M-42 66C-24 96 24 96 42 66L54 88C28 120 -28 120 -54 88Z', PAPER, 6)
    ),
  rat: () =>
    from58(
      () =>
        shape(SMALL, RAT_CHECK) +
        // one coupon always shows
        at(
          34,
          214,
          1,
          () =>
            shape(roundRect(-26, -20, 52, 40, 4), SAND, 5) +
            both(() => line('M14 -20L14 20', INK, 3)) +
            line('M-7 -7L7 -7M-7 1L7 1M-7 9L2 9', INK, 3),
          -12
        )
    ),
}
