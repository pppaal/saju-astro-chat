// src/lib/social/toon/writer/repeats.ts
//
// Is this comic one we have shown already? Compared are the words: hook, name, last line, all words
// together, and the texts under the picture. The examples of the instruction count as shown, so the
// writer cannot hand them back.

import { SIMILARITY_THRESHOLD, contentTokens } from '../../repeatGuard'
import type { ToonScript } from '../types'
import { factOf } from './captions'
import { TOON_EXAMPLES } from './examples'
import type { ToonPost } from './index'
import { spokenLines } from './readAloud'
import { LATELY, coverKey } from './worn'

export interface ShownComic {
  script: ToonScript
  fact: string
  threads: string
}

const plain = (s: string): string =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Share of common words of two texts; 0 when one of them is too short to tell. */
function likeness(a: string, b: string, least: number): number {
  const [x, y] = [contentTokens(a), contentTokens(b)]
  if (x.size < least || y.size < least) return 0
  let same = 0
  for (const w of x) if (y.has(w)) same++
  return same / (x.size + y.size - same)
}

/** Names of the likenesses between two comics. */
export function sameAs(a: ShownComic, b: ShownComic): string[] {
  const out: string[] = []
  const [la, lb] = [spokenLines(a.script), spokenLines(b.script)]
  if (plain(a.script.hook) === plain(b.script.hook)) out.push('same_hook')
  else if (likeness(a.script.hook, b.script.hook, 3) >= 0.75 && a.script.format !== 'twelve') {
    out.push('same_hook')
  }
  if (plain(a.script.title) === plain(b.script.title)) out.push('same_title')
  if (a.script.format !== 'pick') {
    const [x, y] = [plain(la[la.length - 1] ?? ''), plain(lb[lb.length - 1] ?? '')]
    if (x === y && x.includes(' ')) out.push('same_last_line')
  } else if (b.script.format === 'pick' && plain(a.script.question) === plain(b.script.question)) {
    out.push('same_question')
  }
  if (likeness(la.join(' '), lb.join(' '), 5) >= SIMILARITY_THRESHOLD) out.push('same_words')
  if (likeness(a.fact, b.fact, 4) >= SIMILARITY_THRESHOLD) out.push('same_fact')
  if (likeness(a.threads, b.threads, 4) >= SIMILARITY_THRESHOLD) out.push('same_threads')
  return out
}

export const shownOf = (p: ToonPost): ShownComic => ({
  script: p.script,
  fact: factOf(p.igCaption),
  threads: p.threadsText,
})

/** Likenesses with anything shown lately and with the examples. */
export function repeatProblems(c: ShownComic, recent: readonly ToonPost[]): string[] {
  const shown = [...recent.map(shownOf), ...TOON_EXAMPLES]
  const out = shown.flatMap((s) => sameAs(c, s))
  // the same face under another hook: in the feed it is the same post again
  const cover = c.script.format === 'strip' ? coverKey(c.script) : null
  if (cover && recent.slice(0, LATELY).some((p) => coverKey(p.script) === cover)) {
    out.push('same_cover')
  }
  return [...new Set(out)]
}
