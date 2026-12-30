// src/lib/social/toon/starter/types.ts

import type { ToonSeries } from '../types'
import type { ToonPost } from '../writer'

export interface StarterToon {
  day: 1 | 2 | 3 | 4 | 5 | 6 | 7
  series: ToonSeries
  post: ToonPost
}
