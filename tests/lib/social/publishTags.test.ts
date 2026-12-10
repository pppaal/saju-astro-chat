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

  it('omits topic_tag when nothing is left after sanitizing', async () => {
    await threadsAdapter.publish({ caption: 'x', hashtags: [], topicTag: '.&' })
    expect(bodies[0].has('topic_tag')).toBe(false)
  })
})
