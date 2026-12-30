// src/lib/social/toon/art/animals/index.ts
//
// The twelve roommates as ToonCharacters. The head boxes were measured on the drawings: all fourteen faces together,
// looking left and right, without flying sweat and without the Dragon's hanging whiskers. Measure again after
// changing a head.

import type { Box, ToonAnimal, ToonCharacter } from '../../types'
import { INK, PAPER, RED } from '../kit'
import { BODY, DEFS, GOAT_PLAID, MONKEY_STRIPES, PIG_DOTS, RAT_STRIPES } from './bodies'
import { HEAD } from './heads'

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })

type Rest = Pick<ToonCharacter, 'headBox' | 'mouth' | 'shoulder' | 'sleeve' | 'skin' | 'hand'>
const REST: Record<ToonAnimal, Rest> = {
  rat: {
    headBox: box(-154, -202, 316, 244),
    mouth: [0, -18],
    shoulder: [66, 74],
    sleeve: RAT_STRIPES,
    skin: PAPER,
    hand: 'paw',
  },
  ox: {
    headBox: box(-176, -244, 360, 308),
    mouth: [0, 12],
    shoulder: [110, 82],
    sleeve: PAPER,
    skin: INK,
    hand: 'hoof',
  },
  tiger: {
    headBox: box(-126, -186, 256, 246),
    mouth: [0, -16],
    shoulder: [118, 82],
    sleeve: RED,
    skin: RED,
    hand: 'paw',
  },
  rabbit: {
    headBox: box(-178, -306, 356, 354),
    mouth: [0, -22],
    shoulder: [88, 78],
    sleeve: RED,
    skin: PAPER,
    hand: 'paw',
  },
  dragon: {
    headBox: box(-170, -252, 340, 312),
    mouth: [0, -10],
    shoulder: [88, 78],
    sleeve: PAPER,
    skin: INK,
    hand: 'paw',
  },
  snake: {
    headBox: box(-100, -192, 232, 218),
    mouth: [0, -66],
    shoulder: [96, 92],
    sleeve: RED,
    skin: INK,
    hand: 'glove',
  },
  horse: {
    headBox: box(-138, -232, 276, 312),
    mouth: [0, 12],
    shoulder: [88, 78],
    sleeve: RED,
    skin: RED,
    hand: 'hoof',
  },
  goat: {
    headBox: box(-190, -260, 388, 370),
    mouth: [0, -7],
    shoulder: [106, 96],
    sleeve: GOAT_PLAID,
    skin: PAPER,
    hand: 'hoof',
  },
  monkey: {
    headBox: box(-142, -218, 286, 278),
    mouth: [0, -22],
    shoulder: [66, 74],
    sleeve: MONKEY_STRIPES,
    skin: PAPER,
    hand: 'hand',
  },
  rooster: {
    headBox: box(-122, -238, 246, 294),
    mouth: [0, -30],
    shoulder: [88, 78],
    sleeve: INK,
    skin: PAPER,
    hand: 'wing',
  },
  dog: {
    headBox: box(-174, -222, 358, 276),
    mouth: [0, -14],
    shoulder: [88, 78],
    sleeve: INK,
    skin: PAPER,
    hand: 'paw',
  },
  pig: {
    headBox: box(-124, -188, 262, 252),
    mouth: [0, 0],
    shoulder: [102, 82],
    sleeve: PIG_DOTS,
    skin: PAPER,
    hand: 'hoof',
  },
}

const animal = (who: ToonAnimal): ToonCharacter => ({
  ...REST[who],
  body: BODY[who],
  head: HEAD[who],
  ...(DEFS[who] ? { defs: DEFS[who] } : {}),
})

export const ANIMALS: Record<ToonAnimal, ToonCharacter> = {
  rat: animal('rat'),
  ox: animal('ox'),
  tiger: animal('tiger'),
  rabbit: animal('rabbit'),
  dragon: animal('dragon'),
  snake: animal('snake'),
  horse: animal('horse'),
  goat: animal('goat'),
  monkey: animal('monkey'),
  rooster: animal('rooster'),
  dog: animal('dog'),
  pig: animal('pig'),
}
