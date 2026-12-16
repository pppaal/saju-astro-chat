/**
 * 반복 가드 (repeatGuard.ts) — 순수 함수. 합성 문구만.
 * 2026-12-16 리뷰: 후크·첫 줄만 보면 머리만 바꾼 같은 본문(엔진 문장 그대로)이 지나갔다 →
 * 캡션 전체 비교(같은 긴 문장 · 내용어 Jaccard)와 플랫폼별 비교를 더했다.
 */
import { describe, it, expect } from 'vitest'
import {
  SHARED_SENTENCE_MIN_WORDS,
  repeatsRecent,
  sharesSentence,
  tooSimilar,
  tooSimilarBody,
  type RecentPost,
} from '@/lib/social/repeatGuard'
import type { SocialPostDraft } from '@/lib/social/types'

const TODAY = '2026-12-22'

function d(
  id: string,
  over: Partial<SocialPostDraft> & { th?: string; ig?: string } = {}
): SocialPostDraft {
  const { th, ig, ...rest } = over
  return {
    id,
    date: TODAY,
    locale: 'en',
    category: 'zodiac',
    cardName: id,
    hook: `hook ${id}`,
    variants: [
      { platform: 'threads', caption: th ?? `threads ${id}`, hashtags: [] },
      { platform: 'instagram', caption: ig ?? `instagram ${id}`, hashtags: [] },
    ],
    status: 'pending',
    createdAt: `${TODAY}T08:40:00Z`,
    updatedAt: `${TODAY}T08:40:00Z`,
    ...rest,
  } as SocialPostDraft
}

describe('sharesSentence / tooSimilarBody', () => {
  it('a shared sentence of 6+ words counts (case and punctuation ignored); short closers do not', () => {
    expect(SHARED_SENTENCE_MIN_WORDS).toBe(6)
    expect(
      sharesSentence(
        'snake years.\nLet small irritations sleep a night before you answer!',
        'monkey years, wednesday.\nlet small irritations sleep a night before you answer.'
      )
    ).toBe(true)
    expect(sharesSentence('fire or water?', 'something else entirely.\nfire or water?')).toBe(false)
  })

  it('whole-caption Jaccard >= 0.5 counts; same-series frame words are ignored between series posts', () => {
    const a = 'rabbit years get a quiet lift on wednesday, the shared effort day'
    const b = 'a quiet lift on wednesday for rabbit years: the shared effort day'
    expect(tooSimilarBody(a, b)).toBe(true)
    const s1 = '2027 fire goat year for rat-year people: say important things plainly'
    const s2 = '2027 fire goat year for ox-year people: finish old business first'
    expect(tooSimilarBody(s1, s2, true)).toBe(false)
    expect(tooSimilarBody('', b)).toBe(false)
  })

  it('tooSimilar still checks the head only (first three words or Jaccard)', () => {
    expect(tooSimilar('your rest is the plan', 'your rest is a gift')).toBe(true)
  })
})

describe('repeatsRecent — per platform, head and body', () => {
  const recent = (over: Partial<RecentPost> & { id: string; body?: string }): RecentPost => ({
    date: '2026-12-21',
    cardName: over.id,
    text: `old head ${over.id}`,
    ...over,
  })

  it('a different head with the same engine sentence in the body is a repeat', () => {
    const body =
      'wed dec 23 is the lift.\nshared efforts go further on a three harmony day with your sign.'
    const r = [recent({ id: 'old', body })]
    expect(repeatsRecent(d('new', { th: `a brand new opening line.\n${body}` }), r, TODAY)).toBe(
      'similar_text'
    )
  })

  it('compares the platform it is given: the Instagram caption on Instagram', () => {
    const ig = 'Ox years: the steady flame of a candle backs slow, steady building this year.'
    const r = [recent({ id: 'old-ig', text: 'x', body: ig })]
    expect(
      repeatsRecent(d('n', { ig, th: 'totally different words here' }), r, TODAY, 'instagram')
    ).toBe('similar_text')
    expect(
      repeatsRecent(
        d('n', { ig: 'other words', th: 'totally different words here' }),
        r,
        TODAY,
        'instagram'
      )
    ).toBeNull()
  })

  it('older recent rows without a body still work (head-only, as before)', () => {
    const r = [recent({ id: 'legacy' })]
    expect(repeatsRecent(d('n2'), r, TODAY)).toBeNull()
  })
})
