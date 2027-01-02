// src/lib/social/toon/pipeline/repeat.ts
//
// No comic twice: every new comic is held against the comics of the last 30 days. Compared are the words that
// are drawn (hook, title, last line, all words together), never the pictures.
//
// Which ones it is held against depends on where it goes (make.ts): a new comic against all of them, a comic
// that is shown a second time (Threads two days after Instagram, starter days 6 and 7) only against those of
// the same platform. Comics the owner took out count too: they were not wanted.
// SOCIAL_REPEAT_GUARD=off switches the comparison of words off, like for the old posts; the very same comic
// never comes twice on one platform either way.

import { logger } from '@/lib/logger'
import { getDrafts } from '../../draftStore'
import type { ProductCard } from '../../product/types'
import { SIMILARITY_THRESHOLD, contentTokens, repeatGuardEnabled } from '../../repeatGuard'
import type { SocialPostDraft, SocialToon } from '../../types'
import type { ToonScript } from '../types'
import { shiftDate } from './config'
import type { ToonPost } from './seams'

export const TOON_REPEAT_DAYS = 30
/** Fewer own words than this say nothing about likeness ("Again?" / "Yes."). */
const MIN_TOKENS = 5

export interface RecentToon extends Pick<
  SocialToon,
  'comic' | 'on' | 'series' | 'post' | 'choice'
> {
  date: string
}

const TEXT_KEYS = new Set(['text', 'line', 'label', 'big', 'sub', 'question', 'answer'])

/** Every drawn sentence, the hook first, then in the order of the script (the episode name is not drawn). */
export function toonLines(script: ToonScript): string[] {
  const out: string[] = script.hook.trim() ? [script.hook.trim()] : []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (typeof x === 'string') {
          if (TEXT_KEYS.has(k) && x.trim()) out.push(x.trim())
        } else walk(x)
      }
    }
  }
  walk(script)
  return out
}

const plain = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Why this comic repeats one of `recent`, or null. `comic` = its id when it is shown a second time. */
export function toonRepeats(
  post: Pick<ToonPost, 'script'>,
  recent: readonly RecentToon[],
  comic?: string
): string | null {
  const guard = repeatGuardEnabled()
  const lines = toonLines(post.script)
  const hook = plain(post.script.hook)
  const title = plain(post.script.title)
  const last = plain(lines[lines.length - 1] ?? '')
  const words = contentTokens(lines.join(' '))
  for (const r of recent) {
    if (comic !== undefined && r.comic === comic) return 'same_comic'
    if (!guard) continue
    if (hook && plain(r.post.script.hook) === hook) return 'same_hook'
    if (title && plain(r.post.script.title) === title) return 'same_title'
    const other = toonLines(r.post.script)
    if (last && last.includes(' ') && plain(other[other.length - 1] ?? '') === last) {
      return 'same_last_line'
    }
    const theirs = contentTokens(other.join(' '))
    if (words.size >= MIN_TOKENS && theirs.size >= MIN_TOKENS) {
      let same = 0
      for (const w of words) if (theirs.has(w)) same += 1
      if (same / (words.size + theirs.size - same) >= SIMILARITY_THRESHOLD) return 'same_words'
    }
  }
  return null
}

export function toRecentToon(d: SocialPostDraft): RecentToon | null {
  if (!d.toon) return null
  const { comic, on, series, post } = d.toon
  // Said in the old draft list or by the agent counts like the two buttons.
  const old = { approved: 'ok', rejected: 'drop' } as const
  const choice = d.toon.choice ?? (d.status in old ? old[d.status as keyof typeof old] : undefined)
  return { date: d.date, comic, on, series, post, ...(choice ? { choice } : {}) }
}

/**
 * What was made for the 30 days before `date` (`date` itself is added by the caller, who already has it): the comics,
 * newest first, and the example cards, oldest first, one per day although both networks had it. A day that cannot be
 * read is left out with a warning: a missing day must not stop today's comics.
 */
export async function recentPosts(
  date: string
): Promise<{ toons: RecentToon[]; cards: Array<{ date: string; card: ProductCard }> }> {
  const days = Array.from({ length: TOON_REPEAT_DAYS }, (_, i) => shiftDate(date, -(i + 1)))
  const lists = await Promise.all(
    days.map((day) =>
      getDrafts(day).catch((error) => {
        logger.warn('[social/toon] a past day could not be read', { day, error })
        return [] as SocialPostDraft[]
      })
    )
  )
  const toons = lists
    .flat()
    .map(toRecentToon)
    .filter((r): r is RecentToon => r !== null)
  const cards = new Map<string, { date: string; card: ProductCard }>()
  for (const d of [...lists].reverse().flat()) {
    const card = d.extra?.card
    if (card) cards.set(`${d.date}|${card.title}`, { date: d.date, card })
  }
  return { toons, cards: [...cards.values()] }
}
