// tests/lib/social/boost.test.ts
//
// 광고(부스트) 후보 — 인스타그램만, 도달 500 이상 · 공유 3회 이상만, 공유율 윌슨 하한 →
// 좋아요율 순(공유 한두 번이 광고할 글을 정하지 않게).
// 테스트 안은 고정 권장값(하루 $5–10 · 3–5일 · 미국 20–34 · 점성술/타로 · /free?utm_source=ig_paid)
// 이고 텍스트만 만든다(광고 API·외부 호출 없음).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/draftStore', () => ({ getDrafts: vi.fn(async () => []) }))

import {
  BOOST_LINK_PATH,
  BOOST_MIN_REACH,
  BOOST_MIN_SHARES,
  buildBoostPlan,
  findBoostPick,
  pickBoostCandidate,
  sharesLowerBoundPer1k,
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

/** 도달·공유·좋아요로 비율까지 맞춘 IG 행 */
function igRow(postId: string, reach: number, shares: number, likes = 50): LearningRow {
  return row({
    postId,
    draftId: `d${postId}`,
    reach,
    reposts: shares,
    likes,
    rateBase: reach >= 100 ? 'reach' : null,
    sharesPer1k: reach >= 100 ? Math.round((shares / reach) * 10_000) / 10 : null,
    likesPer1k: reach >= 100 ? Math.round((likes / reach) * 10_000) / 10 : null,
  })
}

describe('sharesLowerBoundPer1k', () => {
  it('is below the raw rate and closer to it as reach grows', () => {
    const small = sharesLowerBoundPer1k(5, 500) // raw 10/1k
    const big = sharesLowerBoundPer1k(50, 5000) // raw 10/1k
    expect(small).toBeGreaterThan(0)
    expect(small).toBeLessThan(10)
    expect(big).toBeLessThan(10)
    expect(big).toBeGreaterThan(small)
  })

  it('is 0 for no shares or no reach', () => {
    expect(sharesLowerBoundPer1k(0, 1000)).toBe(0)
    expect(sharesLowerBoundPer1k(3, 0)).toBe(0)
  })
})

describe('pickBoostCandidate', () => {
  it('ranks by the shares lower bound, then likes per 1k', () => {
    const res = pickBoostCandidate([
      igRow('a', 800, 4, 90),
      igRow('b', 1000, 9, 10),
      igRow('c', 1000, 9, 40),
      // Threads 는 광고 후보가 아니다(공유율이 더 높아도)
      row({ postId: 't', platform: 'threads', rateBase: 'views', reach: null, sharesPer1k: 50 }),
      // 도달 미달(비율 없음)은 빠진다
      igRow('small', 60, 6),
    ])
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.pick).toMatchObject({ postId: 'c', draftId: 'dc', sharesPer1k: 9, likesPer1k: 40 })
    expect(res.pick.sharesPer1kLow).toBe(sharesLowerBoundPer1k(9, 1000))
    expect(res.runnerUp?.postId).toBe('b')
    expect(res.considered).toBe(3)
    expect(res.summaryKo[0]).toContain('광고 후보')
    expect(res.summaryKo.join(' ')).toContain('/free?utm_source=ig_paid')
    expect(res.summaryKo.join(' ')).toContain(`공유 ${BOOST_MIN_SHARES}회 이상`)
  })

  it('one share on a small post does not beat a steady post with many shares', () => {
    // 리뷰 예: 도달 100·공유 1(10/1k) vs 도달 5,000·공유 30(6/1k) → B
    const res = pickBoostCandidate([igRow('lucky', 100, 1), igRow('steady', 5000, 30)])
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.pick.postId).toBe('steady')
    // 둘 다 기준을 넘어도 표본이 큰 쪽이 하한이 높으면 이긴다: 600·6(10/1k) vs 5,000·40(8/1k)
    const res2 = pickBoostCandidate([igRow('small', 600, 6), igRow('large', 5000, 40)])
    expect(res2.ok && res2.pick.postId).toBe('large')
    expect(res2.ok && res2.runnerUp?.postId).toBe('small')
  })

  it(`needs reach >= ${BOOST_MIN_REACH} and >= ${BOOST_MIN_SHARES} shares`, () => {
    expect(BOOST_MIN_REACH).toBe(500)
    expect(BOOST_MIN_SHARES).toBe(3)
    const underReach = pickBoostCandidate([igRow('a', 499, 20), igRow('b', 300, 9)])
    expect(underReach).toMatchObject({
      ok: false,
      reason: 'reach_too_low',
      minReach: 500,
      minShares: 3,
    })
    expect(underReach.summaryKo[0]).toContain('500')
    const fewShares = pickBoostCandidate([igRow('a', 2000, 2), igRow('b', 800, 0)])
    expect(fewShares).toMatchObject({ ok: false, reason: 'too_few_shares', considered: 0 })
    expect(fewShares.summaryKo[0]).toContain('3회')
    const exact = pickBoostCandidate([igRow('a', 500, 3)])
    expect(exact.ok && exact.pick.postId).toBe('a')
  })

  it('IG rows without collected reach do not qualify', () => {
    const res = pickBoostCandidate([
      row({ reach: null, rateBase: null, sharesPer1k: null, likesPer1k: null, reposts: 40 }),
    ])
    expect(res).toMatchObject({ ok: false, reason: 'reach_too_low' })
  })

  it('no IG rows ⇒ no_instagram_posts; IG rows all under the minimum ⇒ reach_too_low', () => {
    const none = pickBoostCandidate([row({ platform: 'threads', rateBase: 'views' })])
    expect(none).toMatchObject({ ok: false, reason: 'no_instagram_posts', considered: 0 })
    const low = pickBoostCandidate([
      row({ reach: 40, rateBase: null, sharesPer1k: null, likesPer1k: null }),
    ])
    expect(low).toMatchObject({ ok: false, reason: 'reach_too_low', minReach: 500 })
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
    // 사장님 화면에는 같은 줄이 우리말로 — 한쪽만 고치면 여기서 걸린다
    expect(plan.stopRulesKo).toHaveLength(plan.stopRules.length)
    expect(plan.notesKo).toHaveLength(plan.notes.length)
    expect([...plan.stopRulesKo, ...plan.notesKo].join(' ')).not.toMatch(/CTR|boost|sign-up/i)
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
