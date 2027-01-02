// src/lib/social/toon/pipeline/draft.ts
//
// A comic as a stored draft. One comic is two drafts: the Instagram one on day D and the Threads one two days
// later, both with the same `toon.comic`. That way publishing, markers, insights and replies, which all look
// at the drafts of one day, work unchanged. Pure: no clock, no storage.

import { randomUUID } from 'crypto'
import type { SocialCategory, SocialPostDraft, SocialToon } from '../../types'
import type { ToonSeries } from '../types'
import { toonPictureUrls } from './urls'
import type { ToonPost } from './seams'

export const TOON_CATEGORY: Record<ToonSeries, SocialCategory> = {
  tarot: 'tarot',
  animals: 'zodiac',
  sky: 'astrology',
}

export function buildToonDraft(input: {
  date: string
  on: SocialToon['on']
  series: ToonSeries
  post: ToonPost
  pictures: number
  source: SocialToon['source']
  now: Date
  /** The comic this draft shows again (the Threads post two days later). */
  comic?: string
  choice?: SocialToon['choice']
  /** What the AI said about these pictures. The Threads post two days later keeps it. */
  look?: SocialToon['look']
}): SocialPostDraft {
  const { date, on, series, post, pictures } = input
  const id = randomUUID()
  const at = input.now.toISOString()
  const urls = toonPictureUrls({ date, id, pictures })
  return {
    id,
    date,
    locale: 'en',
    category: TOON_CATEGORY[series],
    cardName: post.script.title,
    cardImage: urls[0],
    isReversed: false,
    hook: post.script.hook,
    variants: [
      on === 'instagram'
        ? {
            platform: 'instagram',
            caption: post.igCaption,
            hashtags: post.tags.map((t) => `#${t.replace(/^#/, '')}`),
          }
        : { platform: 'threads', caption: post.threadsText, hashtags: [] },
    ],
    status: input.choice === 'ok' ? 'approved' : 'pending',
    createdAt: at,
    updatedAt: at,
    ...(urls.length >= 2 ? { slideImageUrls: urls } : {}),
    toon: {
      comic: input.comic ?? id,
      on,
      series,
      source: input.source,
      pictures,
      post,
      ...(input.choice ? { choice: input.choice } : {}),
      ...(input.look ? { look: input.look } : {}),
    },
  }
}
