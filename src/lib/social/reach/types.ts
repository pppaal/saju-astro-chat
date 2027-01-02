// src/lib/social/reach/types.ts
//
// How many people our posts reach. Shown on the page, never used: the sales AI, the limits and the verdicts never get
// these numbers (tests/lib/sales/guard.test.ts). Types only.

import type { PostLabel } from '@/lib/sales/types'

/** One network on one day. null: not known. Never 0 for something that was not read. */
export interface ReachNetworkDay {
  /** Places of the plan, and posts that went out. */
  planned: number | null
  posts: number | null
  /** How often our posts were seen. */
  views: number | null
  /** People who saw us. Threads does not say. */
  reached: number | null
  /** Those of them who do not follow us. Threads does not say. */
  strangers: number | null
  /** How often our profile was opened. */
  profile: number | null
  followers: number | null
  /** How often a post was sent on. */
  sends: number | null
}

export interface ReachDay {
  /** Social day 'YYYY-MM-DD'. */
  day: string
  instagram: ReachNetworkDay
  threads: ReachNetworkDay
}

export interface ReachView {
  /** Newest first. A day without any number is left out. */
  days: ReachDay[]
  /** Posts a day on Threads: what we plan, and what the settings allow. */
  threads: { planned: number; limit: number }
  /** ISO. When Threads last refused the subject of a post and it went out without it. null: never. */
  topicRefused: string | null
  /** People reached (Threads: views) per label over the last 28 days. A label without a number is left out. */
  reached: Partial<Record<PostLabel, number>>
}
