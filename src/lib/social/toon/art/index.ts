// src/lib/social/toon/art/index.ts
//
// Everybody in one table. Only this file knows which file draws whom.
import type { ToonArt } from '../types'
import { ANIMALS } from './animals'
import { CARDFOLK } from './cardfolk'
import { JESS } from './jess'
import { MAX } from './max'
import { PLANETS } from './sky'

export const ART: ToonArt = {
  ...ANIMALS,
  ...CARDFOLK,
  ...PLANETS,
  jess: JESS,
  max: MAX,
}
