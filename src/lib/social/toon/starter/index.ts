// src/lib/social/toon/starter/index.ts
//
// The hand-checked comics of the first seven days (day 1 = SOCIAL_TOONS_START). A day or series that is
// missing here is written by the writer instead. Threads shows days 6 and 7 on its first two days
// (pipeline/make.ts).

import type { ToonSeries } from '../types'
import type { ToonPost } from '../writer'

export interface StarterToon {
  day: 1 | 2 | 3 | 4 | 5 | 6 | 7
  series: ToonSeries
  post: ToonPost
}

export const STARTER: StarterToon[] = []
