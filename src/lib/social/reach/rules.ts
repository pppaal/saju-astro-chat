// src/lib/social/reach/rules.ts
//
// What a written post may never say: asked when it is made (texts.ts) and once more right before it goes out
// (publish/index.ts). Light on purpose, the publish job loads it.

import {
  HANGUL_RE,
  OFF_PLATFORM_CONTACT_RE,
  PERSONAL_PREDICTION_RE,
  URL_OR_DOMAIN_RE,
} from '../publicTextRules'
import { bannedCopyHits } from '../schedule'
import type { SocialPostDraft } from '../types'

/** The most characters of a written post. */
export const REACH_TEXT_MAX = 220

const PRICE_RE = /[$€£₩]|\b(?:price|credits?|dollars?|buy|discount|sale)\b/i

/** Names of the rules the post breaks. Empty: it may go out. */
export function reachTextHits(draft: SocialPostDraft): string[] {
  const text = draft.variants.find((v) => v.platform === draft.extra?.on)?.caption ?? ''
  const hits = bannedCopyHits(draft, draft.extra?.on ?? 'threads')
  if (!text.trim()) hits.push('empty')
  if (text.length > REACH_TEXT_MAX) hits.push('too_long')
  if (text.includes('?')) hits.push('question')
  if (URL_OR_DOMAIN_RE.test(text)) hits.push('link')
  if (PRICE_RE.test(text)) hits.push('price')
  if (HANGUL_RE.test(text)) hits.push('not_english')
  if (PERSONAL_PREDICTION_RE.test(text)) hits.push('prediction')
  if (OFF_PLATFORM_CONTACT_RE.test(text)) hits.push('contact')
  return hits
}
