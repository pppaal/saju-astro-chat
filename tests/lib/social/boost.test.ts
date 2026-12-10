// tests/lib/social/boost.test.ts
//
// 광고(부스트) 후보 — 인스타그램만, 도달 100 이상만, 도달 대비 공유율 → 좋아요율 순.
// 테스트 안은 고정 권장값(하루 $5–10 · 3–5일 · 미국 20–34 · 점성술/타로 · /free?utm_source=ig_paid)
// 이고 텍스트만 만든다(광고 API·외부 호출 없음).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/draftStore', () => ({ getDrafts: vi.fn(async () => []) }))

import {
  BOOST_LINK_PATH,
  buildBoostPlan,
  findBoostPick,
  pickBoostCandidate,
} from '@/lib/social/boost'
import { getDrafts } from '@/lib/social/draftStore'
import type { LearningRow } from '@/lib/social/learn'
import type { SocialPostDraft } from '@/lib/social/types'

function row(over: Partial<LearningRow>): LearningRow {
  return {
    postId: 'p',
    draftId: 'd',
    platform: 'instagram',
    date: '2026-12-09',
    category: 'tarot',
    angle: 'A',
    format: 'classic',
    mediaKind: 'image',
    hoursLive: 30,
    hook: 'The Star asks for patience',
    firstLine: 'f',
    views: 1000,
    likes: 50,
    replies: 2,
    reposts: 5,
    reach: 800,
    saves: 7,
    profileLinkTaps: 1,
    rateBase: 'reach',
    sharesPer1k: 6.3,
    likesPer1k: 62.5,
    ...over,
  }
}

const ORIGINAL_ENV = process.env
beforeEach(() => {
  vi.clearAllMocks()
  process.env = { ...ORIGINAL_ENV }
  delete process.env.NEXT_PUBLIC_BASE_URL
})
afterEach(() => {
  process.env = ORIGINAL_ENV
})

describe('pickBoostCandidate', () => {
  it('picks the IG post with the best shares per 1k reach, then likes per 1k', () => {
    const res = pickBoostCandidate([
      row({ postId: 'a', draftId: 'da', sharesPer1k: 4, likesPer1k: 90 }),
      row({ postId: 'b', draftId: 'db', sharesPer1k: 9, likesPer1k: 10 }),
      row({ postId: 'c', draftId: 'dc', sharesPer1k: 9, likesPer1k: 40 }),
      // Threads 는 광고 후보가 아니다(공유율이 더 높아도)
      row({ postId: 't', platform: 'threads', rateBase: 'views', reach: null, sharesPer1k: 50 }),
      // 도달 미달(비율 없음)은 빠진다
      row({ postId: 'small', reach: 60, rateBase: null, sharesPer1k: null, likesPer1k: null }),
    ])
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.pick).toMatchObject({ postId: 'c', draftId: 'dc', sharesPer1k: 9, likesPer1k: 40 })
    expect(res.runnerUp?.postId).toBe('b')
    expect(res.considered).toBe(3)
    expect(res.summaryKo[0]).toContain('광고 후보')
    expect(res.summaryKo.join(' ')).toContain('/free?utm_source=ig_paid')
  })

  it('no IG rows ⇒ no_instagram_posts; IG rows all under the minimum ⇒ reach_too_low', () => {
    const none = pickBoostCandidate([row({ platform: 'threads', rateBase: 'views' })])
    expect(none).toMatchObject({ ok: false, reason: 'no_instagram_posts', considered: 0 })
    const low = pickBoostCandidate([
      row({ reach: 40, rateBase: null, sharesPer1k: null, likesPer1k: null }),
    ])
    expect(low).toMatchObject({ ok: false, reason: 'reach_too_low', minReach: 100 })
    expect(low.summaryKo[0]).toContain('100')
  })
})

describe('buildBoostPlan', () => {
  it('is a small fixed test with a tagged /free link and stop rules', () => {
    const res = pickBoostCandidate([row({ draftId: 'draft-42', date: '2026-12-08' })])
    if (!res.ok) throw new Error('expected a pick')
    const plan = buildBoostPlan(res.pick)
    expect(plan.dailyBudgetUsd).toEqual({ min: 5, max: 10 })
    expect(plan.days).toEqual({ min: 3, max: 5 })
    expect(plan.maxTotalUsd).toBe(50)
    expect(plan.audience).toEqual({
      country: 'US',
      ageMin: 20,
      ageMax: 34,
      interests: ['Astrology', 'Tarot', 'Horoscope'],
    })
    expect(plan.link).toBe(
      `https://destinypal.com${BOOST_LINK_PATH}&utm_campaign=boost-2026-12-08&utm_content=draft-42`
    )
    expect(plan.link).toContain('/free?utm_source=ig_paid')
    expect(plan.stopRules.length).toBeGreaterThanOrEqual(2)
    expect(plan.notes.join(' ')).toMatch(/does not create or pay for ads/)
    // 광고 문구에 지어낸 주장·생일 요청을 넣지 말라는 안내
    expect(plan.notes.join(' ')).toMatch(/birthday ask/)
  })

  it('uses NEXT_PUBLIC_BASE_URL and strips odd characters from the content tag', () => {
    process.env.NEXT_PUBLIC_BASE_URL = 'https://staging.example/'
    const res = pickBoostCandidate([row({ draftId: 'a b<c>&d' })])
    if (!res.ok) throw new Error('expected a pick')
    expect(res.plan.link).toMatch(/^https:\/\/staging\.example\/free\?utm_source=ig_paid/)
    expect(res.plan.link.endsWith('utm_content=abcd')).toBe(true)
  })
})

describe('findBoostPick', () => {
  it('reads the last 7 ET days of stored drafts — no other calls', async () => {
    const d: SocialPostDraft = {
      id: 'd1',
      date: '2026-12-09',
      locale: 'en',
      category: 'tarot',
      cardName: 'The Star',
      cardImage: '/c.png',
      isReversed: false,
      hook: 'Hope is a practice',
      variants: [
        {
          platform: 'instagram',
          caption: 'c',
          hashtags: [],
          externalId: 'ig-1',
          mediaKind: 'carousel',
          publishedAt: '2026-12-09T15:00:00Z',
          metrics: {
            views: 900,
            likes: 30,
            replies: 1,
            reposts: 6,
            quotes: 0,
            reach: 600,
            saves: 4,
            fetchedAt: '2026-12-10T22:30:00Z',
          },
        },
      ],
      status: 'published',
      createdAt: 'x',
      updatedAt: 'x',
    }
    vi.mocked(getDrafts).mockImplementation(async (date: string) =>
      date === '2026-12-09' ? [d] : []
    )
    const res = await findBoostPick(new Date('2026-12-10T22:30:00Z'))
    expect(getDrafts).toHaveBeenCalledTimes(7)
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.pick).toMatchObject({ postId: 'ig-1', reach: 600, sharesPer1k: 10 })
  })
})
