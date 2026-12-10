// tests/lib/social/publishTags.test.ts
//
// 발행 시점 태그 규칙 — IG 해시태그 ≤ 5(타로는 #koreanastrology 제외), Threads 는
// 카테고리별 고정 토픽(모델 태그 무시), topic_tag 정리. 저장된 초안도 이 규칙을 탄다.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/social/threadsToken', () => ({
  getThreadsAccessToken: vi.fn(async () => 'tok'),
}))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import {
  IG_MAX_HASHTAGS,
  THREADS_TOPIC_BY_CATEGORY,
  instagramPublishHashtags,
  threadsTopicTag,
} from '@/lib/social/publish/tags'
import { sanitizeTopicTag, threadsAdapter } from '@/lib/social/publish/threads'
import { SOCIAL_CATEGORIES } from '@/lib/social/types'

describe('instagramPublishHashtags', () => {
  it('keeps the first 5 in order', () => {
    const tags = [
      '#koreanastrology',
      '#saju',
      '#astrology',
      '#dailyhoroscope',
      '#horoscope',
      '#a',
      '#b',
    ]
    expect(instagramPublishHashtags(tags, 'saju')).toEqual([
      '#koreanastrology',
      '#saju',
      '#astrology',
      '#dailyhoroscope',
      '#horoscope',
    ])
    expect(IG_MAX_HASHTAGS).toBe(5)
  })

  it('dedupes case-insensitively before slicing (keeps the first spelling)', () => {
    const tags = ['#Saju', '#saju', '#SAJU', '#koreanastrology', '#KoreanAstrology', '#astrology']
    expect(instagramPublishHashtags(tags, 'saju')).toEqual([
      '#Saju',
      '#koreanastrology',
      '#astrology',
    ])
  })

  it('drops #koreanastrology on tarot before slicing, so a 6th tarot tag moves up', () => {
    const tags = [
      '#tarot',
      '#koreanastrology',
      '#dailytarot',
      '#tarotreading',
      '#tarotcards',
      '#threeofcups',
    ]
    expect(instagramPublishHashtags(tags, 'tarot')).toEqual([
      '#tarot',
      '#dailytarot',
      '#tarotreading',
      '#tarotcards',
      '#threeofcups',
    ])
    // 다른 카테고리에선 그대로 유지.
    expect(instagramPublishHashtags(tags, 'astrology')).toContain('#koreanastrology')
  })

  it('over 5: keeps brand, subject (#yearofthe…, sign, tarot card) and category tags first, in original order', () => {
    // 오늘 밤(2026-12-10) 저장 초안 — 앞 5개만 자르면 #yearoftherat(소재의 절반)이 빠졌다.
    expect(
      instagramPublishHashtags(
        [
          '#chinesezodiac',
          '#zodiacsigns',
          '#dailyhoroscope',
          '#koreanastrology',
          '#yearofthetiger',
          '#yearoftherat',
          '#astrology',
        ],
        'zodiac'
      )
    ).toEqual([
      '#chinesezodiac',
      '#zodiacsigns',
      '#koreanastrology',
      '#yearofthetiger',
      '#yearoftherat',
    ])
    expect(
      instagramPublishHashtags(
        [
          '#koreanastrology',
          '#saju',
          '#astrology',
          '#dailyhoroscope',
          '#horoscope',
          '#yearofthehorse',
          '#fiveelements',
        ],
        'saju'
      )
    ).toEqual(['#koreanastrology', '#saju', '#astrology', '#dailyhoroscope', '#yearofthehorse'])
    expect(
      instagramPublishHashtags(
        ['#zodiacsigns', '#horoscope', '#a', '#b', '#c', '#Virgo', '#astrology'],
        'astrology'
      )
    ).toEqual(['#zodiacsigns', '#horoscope', '#a', '#Virgo', '#astrology'])
  })

  it('drops retired anchors (#zodiaccompatibility) even under the cap', () => {
    expect(
      instagramPublishHashtags(
        [
          '#relationships',
          '#relationshipadvice',
          '#astrology',
          '#astrologycompatibility',
          '#zodiaccompatibility',
          '#koreanastrology',
        ],
        'compatibility'
      )
    ).toEqual([
      '#relationships',
      '#relationshipadvice',
      '#astrology',
      '#astrologycompatibility',
      '#koreanastrology',
    ])
    expect(
      instagramPublishHashtags(['#ZodiacCompatibility', '#koreanastrology'], 'compatibility')
    ).toEqual(['#koreanastrology'])
  })

  it('ignores blanks and non-strings, and tolerates a missing list', () => {
    expect(instagramPublishHashtags(['', '  ', '#', '#saju'], 'saju')).toEqual(['#saju'])
    expect(instagramPublishHashtags(undefined, 'saju')).toEqual([])
  })
})

describe('threadsTopicTag', () => {
  it('maps every category to a fixed topic with a real community', () => {
    expect(THREADS_TOPIC_BY_CATEGORY).toEqual({
      tarot: 'Tarot',
      saju: 'Astrology',
      astrology: 'Astrology',
      calendar: 'Astrology',
      zodiac: 'Chinese Zodiac',
      compatibility: 'Relationships',
    })
    for (const c of SOCIAL_CATEGORIES) {
      const t = threadsTopicTag(c)
      expect(t).toBe(sanitizeTopicTag(t))
      expect(t.toLowerCase()).not.toMatch(/koreanastrology|saju/)
    }
  })
})

describe('sanitizeTopicTag', () => {
  it('strips #, periods and ampersands and caps at 50 chars', () => {
    expect(sanitizeTopicTag('#Tarot')).toBe('Tarot')
    expect(sanitizeTopicTag('Love & Relationships.')).toBe('Love  Relationships')
    expect(sanitizeTopicTag('x'.repeat(80))).toHaveLength(50)
    expect(sanitizeTopicTag('')).toBe('')
  })
})

describe('threadsAdapter — topic_tag', () => {
  const realFetch = globalThis.fetch
  const bodies: URLSearchParams[] = []

  beforeEach(() => {
    process.env.THREADS_USER_ID = 'u1'
    process.env.THREADS_ACCESS_TOKEN = 'tok'
    bodies.length = 0
    globalThis.fetch = vi.fn(async (_url: unknown, init?: { body?: unknown }) => {
      bodies.push(new URLSearchParams(String(init?.body ?? '')))
      return new Response(JSON.stringify({ id: `id${bodies.length}` }), { status: 200 })
    }) as unknown as typeof fetch
  })
  afterEach(() => {
    globalThis.fetch = realFetch
    delete process.env.THREADS_USER_ID
    delete process.env.THREADS_ACCESS_TOKEN
  })

  it('sends input.topicTag (sanitized) instead of the first hashtag', async () => {
    const res = await threadsAdapter.publish({
      caption: 'fire feeds earth today.',
      hashtags: ['#koreanastrology'],
      topicTag: 'Chinese Zodiac.',
    })
    expect(res.ok).toBe(true)
    expect(bodies[0].get('topic_tag')).toBe('Chinese Zodiac')
    // 본문엔 태그가 붙지 않는다.
    expect(bodies[0].get('text')).toBe('fire feeds earth today.')
  })

  it('falls back to the first hashtag when no topicTag is given (old callers)', async () => {
    await threadsAdapter.publish({ caption: 'x', hashtags: ['#Tarot'] })
    expect(bodies[0].get('topic_tag')).toBe('Tarot')
  })

  it('retries the container once without topic_tag when Threads rejects it (400)', async () => {
    let calls = 0
    globalThis.fetch = vi.fn(async (_url: unknown, init?: { body?: unknown }) => {
      calls += 1
      const body = new URLSearchParams(String(init?.body ?? ''))
      bodies.push(body)
      if (calls === 1) {
        return new Response('{"error":{"message":"Invalid parameter topic_tag"}}', { status: 400 })
      }
      return new Response(JSON.stringify({ id: `id${calls}` }), { status: 200 })
    }) as unknown as typeof fetch
    const res = await threadsAdapter.publish({
      caption: 'fire feeds earth today.',
      hashtags: [],
      topicTag: 'Chinese Zodiac',
    })
    expect(res.ok).toBe(true)
    expect(bodies[0].get('topic_tag')).toBe('Chinese Zodiac')
    expect(bodies[1].has('topic_tag')).toBe(false)
    expect(bodies[1].get('text')).toBe('fire feeds earth today.')
    // 컨테이너 2번(두 번째는 토픽 없이) + 게시 1번.
    expect(bodies).toHaveLength(3)
    expect(bodies[2].get('creation_id')).toBe('id2')
  })

  it('does not retry a rejected container that had no topic_tag, or a non-400 failure', async () => {
    globalThis.fetch = vi.fn(async (_url: unknown, init?: { body?: unknown }) => {
      bodies.push(new URLSearchParams(String(init?.body ?? '')))
      return new Response('bad', { status: bodies.length === 1 ? 400 : 500 })
    }) as unknown as typeof fetch
    const noTopic = await threadsAdapter.publish({ caption: 'x', hashtags: [], topicTag: '.&' })
    expect(noTopic).toMatchObject({ ok: false, error: expect.stringContaining('container: 400') })
    expect(bodies).toHaveLength(1)
    const serverError = await threadsAdapter.publish({
      caption: 'x',
      hashtags: [],
      topicTag: 'Tarot',
    })
    expect(serverError).toMatchObject({
      ok: false,
      error: expect.stringContaining('container: 500'),
    })
    expect(bodies).toHaveLength(2)
  })

  it('omits topic_tag when nothing is left after sanitizing', async () => {
    await threadsAdapter.publish({ caption: 'x', hashtags: [], topicTag: '.&' })
    expect(bodies[0].has('topic_tag')).toBe(false)
  })
})
