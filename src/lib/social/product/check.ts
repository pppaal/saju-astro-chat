// src/lib/social/product/check.ts
//
// The rules for the words of an example card: what is drawn, the name, the alternative text and the caption. Asked when
// the card is made (post.ts) and once more before it goes out (toon/pipeline/pick.ts), so without the chart engine and
// without the drawing. Pure.

import { YEAR_POSTS_UNTIL } from '@/lib/sales/types'
import { holidayNameEn } from '../holidays'
import { bannedHits, copySafetyHits } from '../publicTextRules'
import { bannedCopyHits } from '../schedule'
import type { SocialPostDraft } from '../types'

const MONEY = /[$€£]|\b(?:price|prices|cost|costs|credits?|buy|sale|discount|dollars?|paid|pay)\b/i

/** What is wrong with the words of an example card. Empty: nothing. */
export function productWordProblems(draft: SocialPostDraft): string[] {
  const extra = draft.extra
  const card = extra?.card
  if (!extra || extra.kind !== 'product' || !card) return ['no example card']
  const caption = draft.variants.find((v) => v.platform === extra.on)?.caption ?? ''
  const drawn = [card.title, ...card.lines, card.who]
  const all = [...drawn, caption, card.alt].join('\n')
  const onHoliday = holidayNameEn(draft.date) !== null
  const out: string[] = []
  for (const hit of bannedCopyHits(draft, extra.on)) out.push(`caption: ${hit}`)
  for (const text of [...drawn, card.alt]) {
    const field = text === card.title
    for (const hit of bannedHits(text, { field })) out.push(`"${text}": ${hit}`)
    for (const hit of copySafetyHits(text, { onHoliday, field })) out.push(`"${text}": ${hit}`)
  }
  if (!/\bexample\b/i.test(caption)) out.push('the caption does not say "example"')
  if (MONEY.test(all)) out.push('speaks of money')
  if (draft.date > YEAR_POSTS_UNTIL && all.includes('2027')) out.push('speaks of 2027')
  if (extra.on === 'threads' && /destinypal|https?:/i.test(caption)) {
    out.push('an address on Threads')
  }
  return [...new Set(out)]
}
