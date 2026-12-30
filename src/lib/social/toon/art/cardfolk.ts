// src/lib/social/toon/art/cardfolk.ts
//
// The nine people of the cards who talk back. One file per person in ./cards.

import type { ToonCardfolk, ToonCharacter } from '../types'
import { death } from './cards/death'
import { devil } from './cards/devil'
import { empress } from './cards/empress'
import { fool } from './cards/fool'
import { hanged } from './cards/hanged'
import { hermit } from './cards/hermit'
import { priestess } from './cards/priestess'
import { queen } from './cards/queen'
import { tower } from './cards/tower'

export const CARDFOLK: Record<ToonCardfolk, ToonCharacter> = {
  fool,
  priestess,
  empress,
  hermit,
  hanged,
  death,
  devil,
  tower,
  queen,
}
