// src/lib/social/toon/starter/index.ts
//
// The hand-checked comics of the first seven days (day 1 = toonStart() in pipeline/config.ts). A day or series that is
// missing here is written by the writer instead. Threads shows days 6 and 7 on its first two days
// (pipeline/make.ts), so nothing on those two days may depend on the date.

import { ANIMALS_WEEK } from './animals'
import { SKY_WEEK } from './sky'
import { TAROT_WEEK } from './tarot'
import type { StarterToon } from './types'

export type { StarterToon } from './types'

export const STARTER: StarterToon[] = [...TAROT_WEEK, ...ANIMALS_WEEK, ...SKY_WEEK].sort(
  (a, b) => a.day - b.day
)
