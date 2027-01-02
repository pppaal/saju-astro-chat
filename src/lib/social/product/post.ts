// src/lib/social/product/post.ts
//
// The one example card of a day as a draft: a result of our own calculation for a made-up person, drawn by code.

import type { PostExample } from '@/lib/sales/types'
import type { DraftExtra, SocialPostDraft } from '../types'

/**
 * The example card for this day and platform, checked like every post and not stored yet. null: 'ex_none', switched off,
 * or nothing that passes the checks. `example` is the value of store.ts postExample(date).
 */
export async function productPostDraft(_input: {
  date: string
  on: DraftExtra['on']
  example: PostExample
  now: Date
}): Promise<SocialPostDraft | null> {
  return null
}
