// tests/lib/social/schedule.test.ts
//
// 자동 발행 스케줄링 — 플랫폼별 상한/발행 카운트/다음 초안 선택 규칙.
// 핵심 계약:
//  - 플랫폼별 독립 판단 — Threads 로 이미 나간(status=published) 초안도 IG
//    variant 가 미발행이면 IG 후보에 남아야 한다.
//  - 발행 마커(social:published:{id}:{platform})가 있으면 초안 기록이 없어도 발행됨.
//  - IG 는 릴스/캐러셀 먼저, Threads 는 IG 몫(비주얼)을 빼두고, 같은 초안이 다른
//    플랫폼으로 60분 안에 나갔으면 고르지 않는다.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  platformDailyLimit,
  publishedPlatformCount,
  pickNextPlatformDraft,
  categoryOrderForDate,
  localeOrderForDate,
  draftVisualKind,
  bannedCopyHits,
  platformDraftCounts,
  starvedPlatforms,
  draftRunsDoneFor,
  repeatBlockedIds,
  IG_DAILY_HARD_CAP,
  resetScheduleWarningsForTests,
} from '@/lib/social/schedule'
import type { SocialPostDraft, SocialVariant } from '@/lib/social/types'

const { getDraftsMock, markerStore } = vi.hoisted(() => ({
  getDraftsMock: vi.fn(),
  markerStore: new Map<string, unknown>(),
}))
vi.mock('@/lib/social/draftStore', () => ({
  getDrafts: getDraftsMock,
  publishMarkerKey: (id: string, p: string) => `social:published:${id}:${p}`,
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGetManyResult: vi.fn(async (keys: string[]) => ({
    hit: true,
    data: keys.map((k) => markerStore.get(k) ?? null),
  })),
  cacheGetResult: vi.fn(async (k: string) =>
    markerStore.has(k) ? { hit: true, data: markerStore.get(k) } : { hit: false, data: null }
  ),
  cacheSet: vi.fn(async () => true),
}))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }))
import { logger } from '@/lib/logger'

function variant(platform: SocialVariant['platform'], extra: Partial<SocialVariant> = {}) {
  return { platform, caption: `${platform} caption`, hashtags: [], ...extra }
}

function draft(over: Partial<SocialPostDraft> = {}): SocialPostDraft {
  return {
    id: 'd1',
    date: '2026-07-09',
    locale: 'ko',
    category: 'tarot',
    cardName: 'The Fool',
    cardImage: '/api/social/card?v=tarot',
    isReversed: false,
    hook: 'hook',
    variants: [variant('threads'), variant('instagram')],
    status: 'pending',
    createdAt: '2026-07-09T00:00:00Z',
    updatedAt: '2026-07-09T00:00:00Z',
    ...over,
  }
}

const NOW = new Date('2026-12-09T17:05:00Z')
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString()

beforeEach(() => {
  getDraftsMock.mockReset()
  markerStore.clear()
  // 기존 정렬 테스트는 같은 합성 문구('hook', 'threads caption')를 쓰므로 반복 가드를 끈다.
  // 가드 자체는 아래 'Threads 반복 가드' describe 에서 켜고 검증한다.
  process.env.SOCIAL_REPEAT_GUARD = 'off'
})
afterEach(() => {
  delete process.env.SOCIAL_REPEAT_GUARD
})

describe('platformDailyLimit', () => {
  const saved = {
    th: process.env.SOCIAL_THREADS_DAILY_LIMIT,
    ig: process.env.SOCIAL_IG_DAILY_LIMIT,
  }
  afterEach(() => {
    if (saved.th === undefined) delete process.env.SOCIAL_THREADS_DAILY_LIMIT
    else process.env.SOCIAL_THREADS_DAILY_LIMIT = saved.th
    if (saved.ig === undefined) delete process.env.SOCIAL_IG_DAILY_LIMIT
    else process.env.SOCIAL_IG_DAILY_LIMIT = saved.ig
  })

  it('기본값 — threads 6, instagram 3', () => {
    delete process.env.SOCIAL_THREADS_DAILY_LIMIT
    delete process.env.SOCIAL_IG_DAILY_LIMIT
    expect(platformDailyLimit('threads')).toBe(6)
    expect(platformDailyLimit('instagram')).toBe(3)
  })

  it('env 로 오버라이드 — Threads 는 10, IG 는 3 에서 캡', () => {
    process.env.SOCIAL_THREADS_DAILY_LIMIT = '8'
    process.env.SOCIAL_IG_DAILY_LIMIT = '2'
    expect(platformDailyLimit('threads')).toBe(8)
    expect(platformDailyLimit('instagram')).toBe(2)
    process.env.SOCIAL_THREADS_DAILY_LIMIT = '99'
    expect(platformDailyLimit('threads')).toBe(10)
  })

  it('잘못된 값(0·음수·문자)은 기본값', () => {
    process.env.SOCIAL_THREADS_DAILY_LIMIT = '0'
    process.env.SOCIAL_IG_DAILY_LIMIT = 'abc'
    expect(platformDailyLimit('threads')).toBe(6)
    expect(platformDailyLimit('instagram')).toBe(3)
    process.env.SOCIAL_THREADS_DAILY_LIMIT = '-3'
    expect(platformDailyLimit('threads')).toBe(6)
  })
})

describe('publishedPlatformCount', () => {
  it('플랫폼별로 독립 카운트 — publishedUrl 또는 externalId 가 있으면 발행됨', () => {
    const drafts = [
      draft({
        id: 'a',
        variants: [variant('threads', { publishedUrl: 'https://t' }), variant('instagram')],
      }),
      // IG 는 url 없이 externalId 만 기록된다 — 그것도 발행으로 세어야 중복 발행이 없다.
      draft({
        id: 'b',
        variants: [variant('threads'), variant('instagram', { externalId: '123' })],
      }),
    ]
    expect(publishedPlatformCount(drafts, 'threads')).toBe(1)
    expect(publishedPlatformCount(drafts, 'instagram')).toBe(1)
  })

  it('마커가 있으면 초안 기록이 없어도 센다(초안 쓰기 실패 대비)', () => {
    const drafts = [draft({ id: 'a' }), draft({ id: 'b' })]
    const markers = new Map([['b:threads', { externalId: 'x', at: minutesAgo(5) }]])
    expect(publishedPlatformCount(drafts, 'threads')).toBe(0)
    expect(publishedPlatformCount(drafts, 'threads', markers)).toBe(1)
    expect(publishedPlatformCount(drafts, 'instagram', markers)).toBe(0)
  })
})

describe('draftVisualKind', () => {
  it('릴스 > 캐러셀(2~10장) > 없음', () => {
    expect(draftVisualKind(draft({ videoUrl: 'https://blob/v.mp4' }))).toBe('reel')
    expect(
      draftVisualKind(draft({ videoUrl: 'https://blob/v.mp4', slideImageUrls: ['/a', '/b'] }))
    ).toBe('reel')
    expect(draftVisualKind(draft({ slideImageUrls: ['/a', '/b', '/c'] }))).toBe('carousel')
    expect(draftVisualKind(draft({ slideImageUrls: ['/a'] }))).toBeNull()
    expect(draftVisualKind(draft({ slideImageUrls: Array(11).fill('/x') }))).toBeNull()
    expect(draftVisualKind(draft())).toBeNull()
  })
})

describe('pickNextPlatformDraft — 기존 규칙', () => {
  it('Threads 로 이미 발행된(status=published) 초안도 IG 미발행이면 IG 후보', async () => {
    getDraftsMock.mockResolvedValue([
      draft({
        id: 'cross',
        status: 'published',
        variants: [variant('threads', { publishedUrl: 'https://t' }), variant('instagram')],
      }),
    ])
    const forIg = await pickNextPlatformDraft('2026-07-09', ['ko'], 'instagram', NOW)
    expect(forIg?.id).toBe('cross')
    // 같은 초안이 threads 후보로는 다시 나오면 안 된다(중복 발행).
    const forThreads = await pickNextPlatformDraft('2026-07-09', ['ko'], 'threads', NOW)
    expect(forThreads).toBeNull()
  })

  it('반려(rejected)·해당 플랫폼 캡션 없음은 제외', async () => {
    getDraftsMock.mockResolvedValue([
      draft({ id: 'rej', status: 'rejected' }),
      draft({ id: 'nocap', variants: [variant('threads'), variant('instagram', { caption: '' })] }),
    ])
    expect(await pickNextPlatformDraft('2026-07-09', ['ko'], 'instagram', NOW)).toBeNull()
  })

  it('로케일 필터를 지키고, 단일 로케일이면 그것만 나온다', async () => {
    getDraftsMock.mockResolvedValue([
      draft({ id: 'en1', locale: 'en' }),
      draft({ id: 'ko1', locale: 'ko' }),
    ])
    expect(await pickNextPlatformDraft('2026-07-09', ['ko'], 'threads', NOW)).toMatchObject({
      id: 'ko1',
    })
  })

  it('다양화 — 이미 나간 카테고리·로케일은 뒤로 밀린다', async () => {
    const date = '2026-07-10'
    const [first, second] = categoryOrderForDate(date)
    const [loc1, loc2] = localeOrderForDate(date, ['ko', 'en'], 'threads')
    // 1순위 카테고리의 loc1 이 이미 발행된 상태 → 다음 픽은 2순위 카테고리의 loc2.
    getDraftsMock.mockResolvedValue([
      draft({
        id: 'done',
        category: first,
        locale: loc1,
        status: 'published',
        variants: [variant('threads', { publishedUrl: 'https://t/1' }), variant('instagram')],
      }),
      draft({ id: 'same-cat-other-loc', category: first, locale: loc2 }),
      draft({ id: 'next-cat-loc1', category: second, locale: loc1 }),
      draft({ id: 'next-cat-loc2', category: second, locale: loc2 }),
    ])
    const picked = await pickNextPlatformDraft(date, ['ko', 'en'], 'threads', NOW)
    expect(picked?.id).toBe('next-cat-loc2')
  })

  it('IG 는 카테고리 회전이 한 칸 어긋난다 — 같은 날 Threads 와 다른 주제', async () => {
    const date = '2026-07-10'
    const [first, second] = categoryOrderForDate(date)
    getDraftsMock.mockResolvedValue([
      draft({ id: 'a', category: first, locale: 'ko' }),
      draft({ id: 'b', category: second, locale: 'ko' }),
    ])
    const th = await pickNextPlatformDraft(date, ['ko'], 'threads', NOW)
    const ig = await pickNextPlatformDraft(date, ['ko'], 'instagram', NOW)
    expect(th?.id).toBe('a')
    expect(ig?.id).toBe('b')
  })

  it('로케일 교대 — 날짜가 하루 지나면 우선 로케일이 뒤집히고, IG 는 Threads 와 반대', () => {
    const d1 = localeOrderForDate('2026-07-10', ['ko', 'en'], 'threads')
    const d2 = localeOrderForDate('2026-07-11', ['ko', 'en'], 'threads')
    expect(d1).not.toEqual(d2)
    const ig = localeOrderForDate('2026-07-10', ['ko', 'en'], 'instagram')
    expect(ig).not.toEqual(d1)
    // 단일 로케일이면 그대로.
    expect(localeOrderForDate('2026-07-10', ['ko'], 'instagram')).toEqual(['ko'])
  })

  it('초안이 없으면 null', async () => {
    getDraftsMock.mockResolvedValue([])
    expect(await pickNextPlatformDraft('2026-07-09', ['en'], 'threads', NOW)).toBeNull()
  })
})

describe('pickNextPlatformDraft — 마커 인식', () => {
  it('그 플랫폼 마커가 있는 초안은 기록이 없어도 고르지 않는다', async () => {
    getDraftsMock.mockResolvedValue([draft({ id: 'm1', locale: 'en' })])
    markerStore.set('social:published:m1:threads', { externalId: 'x', at: minutesAgo(300) })
    expect(await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW)).toBeNull()
    // 다른 플랫폼(IG)은 독립 — 마커가 5시간 전이라 60분 규칙에도 안 걸린다.
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'instagram', NOW))?.id).toBe('m1')
  })

  it('publishedAt 만 있는 variant 도 발행된 것으로 본다', async () => {
    getDraftsMock.mockResolvedValue([
      draft({
        id: 'p1',
        locale: 'en',
        variants: [variant('threads', { publishedAt: minutesAgo(500) }), variant('instagram')],
      }),
    ])
    expect(await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW)).toBeNull()
  })
})

describe('pickNextPlatformDraft — 같은 시간대 교차 게시 제외(60분)', () => {
  it('다른 플랫폼으로 60분 안에 나간 초안은 건너뛰고, 60분이 지나면 허용', async () => {
    const recent = draft({
      id: 'recent',
      locale: 'en',
      category: 'tarot',
      judge: { instagram: 0, threads: 10, candidates: 3 },
      variants: [
        variant('threads'),
        variant('instagram', { externalId: 'ig1', publishedAt: minutesAgo(30) }),
      ],
    })
    const other = draft({
      id: 'other',
      locale: 'en',
      category: 'tarot',
      judge: { instagram: 0, threads: 1, candidates: 3 },
    })
    getDraftsMock.mockResolvedValue([recent, other])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW))?.id).toBe('other')

    const older = {
      ...recent,
      variants: [
        variant('threads'),
        variant('instagram', { externalId: 'ig1', publishedAt: minutesAgo(61) }),
      ],
    }
    getDraftsMock.mockResolvedValue([older, other])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW))?.id).toBe('recent')
  })

  it('다른 플랫폼 마커의 시각도 본다(초안 기록이 없을 때)', async () => {
    getDraftsMock.mockResolvedValue([draft({ id: 'mk', locale: 'en' })])
    markerStore.set('social:published:mk:instagram', { externalId: 'ig', at: minutesAgo(10) })
    expect(await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW)).toBeNull()
  })
})

describe('pickNextPlatformDraft — Instagram 정렬', () => {
  it('릴스·캐러셀이 점수 높은 이미지보다 먼저', async () => {
    getDraftsMock.mockResolvedValue([
      draft({ id: 'img', locale: 'en', judge: { instagram: 10, threads: 0, candidates: 3 } }),
      draft({
        id: 'car',
        locale: 'en',
        category: 'saju',
        slideImageUrls: ['/s1', '/s2', '/s3', '/s4', '/s5'],
        judge: { instagram: 5, threads: 0, candidates: 3 },
      }),
    ])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'instagram', NOW))?.id).toBe('car')
  })

  it('릴스/캐러셀 교대 — 첫 게시는 릴스, 릴스가 나갔으면 캐러셀', async () => {
    const reel = draft({
      id: 'reel',
      locale: 'en',
      category: 'astrology',
      videoUrl: 'https://blob/r.mp4',
      judge: { instagram: 4, threads: 0, candidates: 3 },
    })
    const car = draft({
      id: 'car',
      locale: 'en',
      category: 'saju',
      slideImageUrls: ['/s1', '/s2', '/s3'],
      judge: { instagram: 9, threads: 0, candidates: 3 },
    })
    getDraftsMock.mockResolvedValue([car, reel])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'instagram', NOW))?.id).toBe('reel')

    // 오늘 IG 로 릴스 1개가 이미 나감 → 다음은 캐러셀.
    const doneReel = draft({
      id: 'done-reel',
      locale: 'en',
      category: 'zodiac',
      videoUrl: 'https://blob/z.mp4',
      variants: [
        variant('threads'),
        variant('instagram', {
          externalId: 'ig9',
          publishedAt: minutesAgo(200),
          mediaKind: 'reel',
        }),
      ],
    })
    getDraftsMock.mockResolvedValue([doneReel, car, reel])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'instagram', NOW))?.id).toBe('car')
  })

  it('비주얼이 없으면 judge.instagram 높은 순', async () => {
    getDraftsMock.mockResolvedValue([
      draft({ id: 'low', locale: 'en', judge: { instagram: 3, threads: 9, candidates: 3 } }),
      draft({
        id: 'high',
        locale: 'en',
        category: 'saju',
        judge: { instagram: 8, threads: 1, candidates: 3 },
      }),
    ])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'instagram', NOW))?.id).toBe('high')
  })
})

describe('pickNextPlatformDraft — 발행 실패', () => {
  it('IG: 오늘 실패한 릴스는 다음 슬롯에서 맨 뒤 — 평범한 이미지 초안이 먼저 나간다', async () => {
    const reelFailed = draft({
      id: 'reel-failed',
      locale: 'en',
      category: 'saju',
      videoUrl: 'https://blob/r.mp4',
      judge: { instagram: 10, threads: 10, candidates: 3 },
      variants: [
        variant('threads'),
        variant('instagram', { publishError: 'reel container: ERROR' }),
      ],
    })
    const plain = draft({
      id: 'plain',
      locale: 'en',
      category: 'tarot',
      judge: { instagram: 1, threads: 1, candidates: 3 },
    })
    getDraftsMock.mockResolvedValue([reelFailed, plain])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'instagram', NOW))?.id).toBe('plain')
    // 다른 후보가 없으면 (확정 실패였으므로) 다시 시도할 수는 있다
    getDraftsMock.mockResolvedValue([reelFailed])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'instagram', NOW))?.id).toBe(
      'reel-failed'
    )
  })

  it('결과 불명(publishUncertain) 초안은 자동 발행이 다시 고르지 않는다 (중복 게시 방지)', async () => {
    const uncertain = draft({
      id: 'carousel-5xx',
      locale: 'en',
      category: 'saju',
      slideImageUrls: ['/s1', '/s2', '/s3'],
      variants: [
        variant('threads'),
        variant('instagram', { publishError: 'publish: 500', publishUncertain: true }),
      ],
    })
    getDraftsMock.mockResolvedValue([uncertain])
    expect(await pickNextPlatformDraft('2026-12-09', ['en'], 'instagram', NOW)).toBeNull()
  })
})

describe('pickNextPlatformDraft — Threads 정렬', () => {
  // IG 몫 판단은 IG 가 설정돼 있을 때만 — 기본은 설정된 상태로.
  beforeEach(() => {
    process.env.IG_USER_ID = '1784'
    process.env.IG_ACCESS_TOKEN = 'tok'
  })
  afterEach(() => {
    delete process.env.IG_USER_ID
    delete process.env.IG_ACCESS_TOKEN
  })

  it('IG 미설정이면 비주얼 초안도 IG 몫이 아니다 (judge 순으로 Threads 가 쓴다)', async () => {
    delete process.env.IG_USER_ID
    const visual = draft({
      id: 'visual',
      locale: 'en',
      category: 'saju',
      slideImageUrls: ['/s1', '/s2', '/s3'],
      judge: { instagram: 9, threads: 10, candidates: 3 },
    })
    const plain = draft({
      id: 'plain',
      locale: 'en',
      category: 'tarot',
      judge: { instagram: 1, threads: 1, candidates: 3 },
    })
    getDraftsMock.mockResolvedValue([visual, plain])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW))?.id).toBe('visual')
  })

  it('IG 발행이 실패한 비주얼 초안은 IG 몫으로 묶어 두지 않는다', async () => {
    const visualFailed = draft({
      id: 'visual-failed',
      locale: 'en',
      category: 'saju',
      videoUrl: 'https://blob/r.mp4',
      judge: { instagram: 9, threads: 10, candidates: 3 },
      variants: [variant('threads'), variant('instagram', { publishError: 'publish: 400' })],
    })
    const plain = draft({
      id: 'plain',
      locale: 'en',
      category: 'tarot',
      judge: { instagram: 1, threads: 1, candidates: 3 },
    })
    getDraftsMock.mockResolvedValue([visualFailed, plain])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW))?.id).toBe(
      'visual-failed'
    )
  })

  it('IG 몫(비주얼 + IG 미발행)은 빼두고, 다른 후보가 없을 때만 쓴다', async () => {
    const visual = draft({
      id: 'visual',
      locale: 'en',
      category: 'saju',
      slideImageUrls: ['/s1', '/s2', '/s3'],
      judge: { instagram: 9, threads: 10, candidates: 3 },
    })
    const plain = draft({
      id: 'plain',
      locale: 'en',
      category: 'tarot',
      judge: { instagram: 1, threads: 1, candidates: 3 },
    })
    getDraftsMock.mockResolvedValue([visual, plain])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW))?.id).toBe('plain')

    getDraftsMock.mockResolvedValue([visual])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW))?.id).toBe('visual')
  })

  it('IG 로 이미 나간(60분 지난) 비주얼 초안은 더 이상 IG 몫이 아니다', async () => {
    const visualDone = draft({
      id: 'visual-done',
      locale: 'en',
      category: 'saju',
      videoUrl: 'https://blob/r.mp4',
      judge: { instagram: 9, threads: 10, candidates: 3 },
      variants: [
        variant('threads'),
        variant('instagram', { externalId: 'ig1', publishedAt: minutesAgo(120) }),
      ],
    })
    const plain = draft({
      id: 'plain',
      locale: 'en',
      category: 'saju',
      judge: { instagram: 1, threads: 1, candidates: 3 },
    })
    getDraftsMock.mockResolvedValue([plain, visualDone])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW))?.id).toBe(
      'visual-done'
    )
  })

  it('안 나간 카테고리가 judge 점수보다 우선, 같은 조건이면 judge.threads 높은 순', async () => {
    const published = draft({
      id: 'pub',
      locale: 'en',
      category: 'tarot',
      variants: [variant('threads', { externalId: 't1', publishedAt: minutesAgo(300) })],
    })
    const sameCatHigh = draft({
      id: 'tarot-high',
      locale: 'en',
      category: 'tarot',
      angle: 'B',
      judge: { instagram: 0, threads: 10, candidates: 3 },
    })
    const newCatLow = draft({
      id: 'saju-low',
      locale: 'en',
      category: 'saju',
      judge: { instagram: 0, threads: 2, candidates: 3 },
    })
    const newCatHigh = draft({
      id: 'astro-high',
      locale: 'en',
      category: 'astrology',
      judge: { instagram: 0, threads: 7, candidates: 3 },
    })
    getDraftsMock.mockResolvedValue([published, sameCatHigh, newCatLow, newCatHigh])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW))?.id).toBe(
      'astro-high'
    )
  })

  it('judge 동점이면 각도 A/B 교대 — 오늘 A 가 더 많이 나갔으면 B 먼저', async () => {
    const pubA = draft({
      id: 'pub-a',
      locale: 'en',
      category: 'zodiac',
      angle: 'A',
      variants: [variant('threads', { externalId: 't1', publishedAt: minutesAgo(300) })],
    })
    const a = draft({
      id: 'cal-a',
      locale: 'en',
      category: 'calendar',
      angle: 'A',
      judge: { instagram: 0, threads: 6, candidates: 3 },
    })
    const b = draft({
      id: 'cal-b',
      locale: 'en',
      category: 'calendar',
      angle: 'B',
      judge: { instagram: 0, threads: 6, candidates: 3 },
    })
    getDraftsMock.mockResolvedValue([pubA, a, b])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW))?.id).toBe('cal-b')

    // 아무것도 안 나갔으면 A 먼저.
    getDraftsMock.mockResolvedValue([b, a])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW))?.id).toBe('cal-a')
  })
})

describe('pickNextPlatformDraft — 이번 주 방향(focus)', () => {
  beforeEach(() => {
    process.env.IG_USER_ID = '1784'
    process.env.IG_ACCESS_TOKEN = 'tok'
  })
  afterEach(() => {
    delete process.env.IG_USER_ID
    delete process.env.IG_ACCESS_TOKEN
  })

  const pubTarot = () =>
    draft({
      id: 'pub',
      locale: 'en',
      category: 'tarot',
      variants: [variant('threads', { externalId: 't1', publishedAt: minutesAgo(300) })],
    })

  it('Threads: 안 나간 카테고리 다음 — 집중 카테고리가 judge 점수보다 먼저', async () => {
    const astroHigh = draft({
      id: 'astro-high',
      locale: 'en',
      category: 'astrology',
      judge: { instagram: 0, threads: 9, candidates: 3 },
    })
    const compatLow = draft({
      id: 'compat-low',
      locale: 'en',
      category: 'compatibility',
      judge: { instagram: 0, threads: 2, candidates: 3 },
    })
    getDraftsMock.mockResolvedValue([pubTarot(), astroHigh, compatLow])
    // focus 없으면 기존 순서(judge 높은 쪽).
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW))?.id).toBe(
      'astro-high'
    )
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW, []))?.id).toBe(
      'astro-high'
    )
    expect(
      (await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW, ['compatibility']))?.id
    ).toBe('compat-low')
  })

  it('Threads: 집중 카테고리라도 오늘 이미 나간 카테고리면 안 나간 카테고리가 먼저', async () => {
    const tarotFocus = draft({
      id: 'tarot-focus',
      locale: 'en',
      category: 'tarot',
      angle: 'B',
      judge: { instagram: 0, threads: 10, candidates: 3 },
    })
    const sajuOther = draft({
      id: 'saju-other',
      locale: 'en',
      category: 'saju',
      judge: { instagram: 0, threads: 1, candidates: 3 },
    })
    getDraftsMock.mockResolvedValue([pubTarot(), tarotFocus, sajuOther])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'threads', NOW, ['tarot']))?.id).toBe(
      'saju-other'
    )
  })

  it('Instagram: 비주얼 순위가 먼저, 그 다음 집중 카테고리가 judge 보다 먼저', async () => {
    const imgFocus = draft({
      id: 'img-focus',
      locale: 'en',
      category: 'compatibility',
      judge: { instagram: 1, threads: 0, candidates: 3 },
    })
    const imgHigh = draft({
      id: 'img-high',
      locale: 'en',
      category: 'saju',
      judge: { instagram: 9, threads: 0, candidates: 3 },
    })
    const carousel = draft({
      id: 'car',
      locale: 'en',
      category: 'astrology',
      slideImageUrls: ['/s1', '/s2', '/s3'],
      judge: { instagram: 0, threads: 0, candidates: 3 },
    })
    getDraftsMock.mockResolvedValue([imgHigh, imgFocus, carousel])
    // 비주얼(캐러셀)이 집중 카테고리보다 먼저.
    expect(
      (await pickNextPlatformDraft('2026-12-09', ['en'], 'instagram', NOW, ['compatibility']))?.id
    ).toBe('car')

    getDraftsMock.mockResolvedValue([imgHigh, imgFocus])
    expect((await pickNextPlatformDraft('2026-12-09', ['en'], 'instagram', NOW))?.id).toBe(
      'img-high'
    )
    expect(
      (await pickNextPlatformDraft('2026-12-09', ['en'], 'instagram', NOW, ['compatibility']))?.id
    ).toBe('img-focus')
  })
})

describe('pickNextPlatformDraft — 금지 문구(참여 유도·말버릇)는 건너뛴다', () => {
  // 오늘 밤(2026-12-10) 저장 초안의 실제 문구 모양. 실패가 아니라 건너뛰기 — 크론은 첫 실패에서
  // 그 플랫폼을 멈추므로, 금지 문구 초안 하나가 남은 슬롯을 다 막으면 안 된다.
  const bait = draft({
    id: 'bait',
    locale: 'en',
    category: 'astrology',
    judge: { instagram: 9, threads: 9, candidates: 3 },
    variants: [
      variant('threads', { caption: 'virgo fixed your plan. send this to the virgo who did.' }),
      variant('instagram', {
        caption: 'A Virgo correcting your plans is a Virgo falling for you.',
      }),
    ],
  })
  const clean = draft({
    id: 'clean',
    locale: 'en',
    category: 'saju',
    judge: { instagram: 10, threads: 1, candidates: 3 },
    variants: [
      variant('threads', { caption: 'earth-horse day. fast or stuck?' }),
      variant('instagram', { caption: 'Save this and tag the Tiger in your life.' }),
    ],
  })

  it('per platform: a banned Threads caption is skipped for Threads only, and vice versa', async () => {
    getDraftsMock.mockResolvedValue([bait, clean])
    expect((await pickNextPlatformDraft('2026-12-10', ['en'], 'threads', NOW))?.id).toBe('clean')
    expect((await pickNextPlatformDraft('2026-12-10', ['en'], 'instagram', NOW))?.id).toBe('bait')
    expect(bannedCopyHits(bait, 'threads')).toEqual(['send_this_to'])
    expect(bannedCopyHits(clean, 'instagram').sort()).toEqual(['save_this', 'tag_ask'])
    // 해시태그도 공개 문구다: 어드민이 나중에 고친 태그까지 발행 직전에 본다
    const tagged = draft({
      id: 'tagged',
      locale: 'en',
      category: 'saju',
      variants: [
        variant('threads', { caption: 'earth-horse day.', hashtags: ['#saju', '#halfprice'] }),
        variant('instagram', { caption: 'Earth-horse day.', hashtags: ['#saju'] }),
      ],
    })
    expect(bannedCopyHits(tagged, 'threads')).toEqual(['offer_tag'])
    expect(bannedCopyHits(tagged, 'instagram')).toEqual([])
    expect(vi.mocked(logger.info)).toHaveBeenCalledWith(
      '[social/schedule] skipped drafts with banned copy',
      expect.objectContaining({
        platform: 'threads',
        skipped: [{ id: 'bait', hits: ['send_this_to'] }],
      })
    )
  })

  it('the hook counts too (it is printed on the card), and all-banned means null, not an error', async () => {
    const hookBait = draft({ ...clean, id: 'hook-bait', hook: 'we see you, overthinkers.' })
    getDraftsMock.mockResolvedValue([bait, hookBait])
    expect(await pickNextPlatformDraft('2026-12-10', ['en'], 'threads', NOW)).toBeNull()
  })

  it('a banned IG variant is not held back as the IG share of a visual draft', async () => {
    process.env.IG_USER_ID = '1784'
    process.env.IG_ACCESS_TOKEN = 'tok'
    try {
      const visualBaitIg = draft({
        ...clean,
        id: 'visual',
        slideImageUrls: ['/s1', '/s2', '/s3'],
        judge: { instagram: 9, threads: 9, candidates: 3 },
      })
      const plain = draft({ ...clean, id: 'plain', category: 'tarot' })
      getDraftsMock.mockResolvedValue([visualBaitIg, plain])
      // IG 로는 못 나가므로(금지 문구) IG 몫으로 묶지 않고 Threads 가 judge 순으로 쓴다.
      expect((await pickNextPlatformDraft('2026-12-10', ['en'], 'threads', NOW))?.id).toBe('visual')
    } finally {
      delete process.env.IG_USER_ID
      delete process.env.IG_ACCESS_TOKEN
    }
  })

  it('the publish re-check knows the draft date is a holiday (same rule as the draft check)', () => {
    const careful = (date: string) =>
      draft({
        id: `careful-${date}`,
        date,
        locale: 'en',
        hook: 'Rat-year people, the Fourth is yours.',
        variants: [
          variant('threads', { caption: 'Today is a careful day for Rooster-year people.' }),
          variant('instagram', { caption: 'Rat-year people: the day backs you.' }),
        ],
      })
    // 공휴일(7/4) 초안 — 인사가 없어도 공휴일 당일 규칙. 평일 초안은 통과.
    expect(bannedCopyHits(careful('2027-07-04'), 'threads')).toEqual(['unsafe:holiday_downer'])
    expect(bannedCopyHits(careful('2027-07-04'), 'instagram')).toEqual([])
    expect(bannedCopyHits(careful('2027-07-06'), 'threads')).toEqual([])
  })
})

describe('platformDailyLimit — IG 하드 캡 3 (경고 1회)', () => {
  afterEach(() => {
    delete process.env.SOCIAL_IG_DAILY_LIMIT
    resetScheduleWarningsForTests()
  })

  it('SOCIAL_IG_DAILY_LIMIT 가 3 보다 크면 3 으로 묶고 경고는 한 번만', () => {
    resetScheduleWarningsForTests()
    vi.mocked(logger.warn).mockClear()
    process.env.SOCIAL_IG_DAILY_LIMIT = '5'
    expect(IG_DAILY_HARD_CAP).toBe(3)
    expect(platformDailyLimit('instagram')).toBe(3)
    expect(platformDailyLimit('instagram')).toBe(3)
    const warns = vi
      .mocked(logger.warn)
      .mock.calls.filter(([m]) => String(m).includes('SOCIAL_IG_DAILY_LIMIT'))
    expect(warns).toHaveLength(1)
    expect(warns[0][1]).toEqual({ requested: 5, cap: 3 })
  })

  it('3 이하는 경고 없음', () => {
    resetScheduleWarningsForTests()
    vi.mocked(logger.warn).mockClear()
    process.env.SOCIAL_IG_DAILY_LIMIT = '3'
    expect(platformDailyLimit('instagram')).toBe(3)
    expect(vi.mocked(logger.warn)).not.toHaveBeenCalled()
  })
})

describe('pickNextPlatformDraft — 반복 가드 (Threads·IG)', () => {
  const TODAY = '2026-12-16'
  const NOW_G = new Date('2026-12-16T17:05:00Z')
  let byDate: Record<string, SocialPostDraft[]>

  const posted = (over: Partial<SocialPostDraft>) =>
    draft({
      locale: 'en',
      status: 'published',
      variants: [
        variant('threads', { publishedUrl: 'https://t/x', caption: over.hook ?? 'x' }),
        variant('instagram'),
      ],
      ...over,
    })
  const fresh = (over: Partial<SocialPostDraft>) =>
    draft({
      locale: 'en',
      variants: [variant('threads', { caption: over.hook ?? 'x' }), variant('instagram')],
      ...over,
    })

  beforeEach(() => {
    delete process.env.SOCIAL_REPEAT_GUARD
    delete process.env.IG_USER_ID
    byDate = {}
    getDraftsMock.mockImplementation(async (day: string) => byDate[day] ?? [])
    vi.mocked(logger.info).mockClear()
  })

  it('어제 Threads 로 나간 글과 내용어가 겹치는 초안은 건너뛴다 (id 만 로그)', async () => {
    byDate['2026-12-15'] = [
      posted({
        id: 'y1',
        date: '2026-12-15',
        category: 'tarot',
        cardName: 'The Star',
        hook: 'Quiet hope returns after a long winter of waiting',
      }),
    ]
    byDate[TODAY] = [
      fresh({
        id: 'dup',
        date: TODAY,
        category: 'tarot',
        cardName: 'The Sun',
        hook: 'After a long winter of waiting, quiet hope returns',
        judge: { instagram: 9, threads: 10, candidates: 3 },
      }),
      fresh({
        id: 'other',
        date: TODAY,
        category: 'astro',
        cardName: 'Sign spotlight: Leo',
        hook: 'Leo energy wants a stage, but the rehearsal matters more',
        judge: { instagram: 1, threads: 1, candidates: 3 },
      }),
    ]
    const picked = await pickNextPlatformDraft(TODAY, ['en'], 'threads', NOW_G)
    expect(picked?.id).toBe('other')
    const log = vi
      .mocked(logger.info)
      .mock.calls.find(([m]) => String(m).includes('repeat guard skipped'))
    expect(log?.[1]).toEqual({
      date: TODAY,
      platform: 'threads',
      skipped: [{ id: 'dup', reason: 'similar_text' }],
    })
    expect(JSON.stringify(log)).not.toContain('winter')
  })

  it('같은 소재(cardName)는 3 소셜일 안이면 건너뛰고, 3일 전이면 허용', async () => {
    byDate['2026-12-14'] = [
      posted({
        id: 'old',
        date: '2026-12-14',
        cardName: 'The Tower',
        hook: 'Sudden change clears space',
      }),
    ]
    byDate[TODAY] = [
      fresh({
        id: 'tower',
        date: TODAY,
        cardName: 'The Tower',
        hook: 'Brick by brick, a plan you outgrew falls',
      }),
    ]
    expect(await pickNextPlatformDraft(TODAY, ['en'], 'threads', NOW_G)).toBeNull()

    byDate = {
      '2026-12-13': [
        posted({
          id: 'old',
          date: '2026-12-13',
          cardName: 'The Tower',
          hook: 'Sudden change clears space',
        }),
      ],
      [TODAY]: byDate[TODAY],
    }
    expect((await pickNextPlatformDraft(TODAY, ['en'], 'threads', NOW_G))?.id).toBe('tower')
  })

  it('7 소셜일보다 오래된 글, 오늘 이미 나간 자기 자신은 비교하지 않는다', async () => {
    byDate['2026-12-09'] = [
      posted({ id: 'week-ago', date: '2026-12-09', hook: 'Quiet hope returns after winter' }),
    ]
    byDate[TODAY] = [fresh({ id: 'again', date: TODAY, hook: 'Quiet hope returns after winter' })]
    expect((await pickNextPlatformDraft(TODAY, ['en'], 'threads', NOW_G))?.id).toBe('again')
    // 과거 6일만 읽는다(오늘은 이미 읽은 목록) — 7번째 전날은 읽지 않는다.
    const days = getDraftsMock.mock.calls.map(([d]) => d)
    expect(days).toContain('2026-12-10')
    expect(days).not.toContain('2026-12-09')
  })

  it('오늘 먼저 나간 Threads 글과 비슷한 두 번째 초안도 건너뛴다 (마커만 있어도)', async () => {
    const first = fresh({ id: 'first', date: TODAY, hook: 'Your rest is the real plan today' })
    markerStore.set('social:published:first:threads', { at: NOW_G.toISOString() })
    byDate[TODAY] = [
      first,
      fresh({ id: 'second', date: TODAY, hook: 'Your rest is the real plan this week' }),
    ]
    expect(await pickNextPlatformDraft(TODAY, ['en'], 'threads', NOW_G)).toBeNull()
  })

  it('모두 반복이면 null — 덜 올리는 게 반복보다 낫다', async () => {
    byDate['2026-12-15'] = [posted({ id: 'p', date: '2026-12-15', hook: 'Same words every day' })]
    byDate[TODAY] = [fresh({ id: 'a', date: TODAY, hook: 'Same words every day' })]
    expect(await pickNextPlatformDraft(TODAY, ['en'], 'threads', NOW_G)).toBeNull()
  })

  it('SOCIAL_REPEAT_GUARD=off 면 가드 없이 예전 규칙대로, 과거 날짜는 읽지도 않는다', async () => {
    process.env.SOCIAL_REPEAT_GUARD = 'off'
    byDate['2026-12-15'] = [posted({ id: 'p', date: '2026-12-15', hook: 'Same words every day' })]
    byDate[TODAY] = [fresh({ id: 'a', date: TODAY, hook: 'Same words every day' })]
    expect((await pickNextPlatformDraft(TODAY, ['en'], 'threads', NOW_G))?.id).toBe('a')
    expect(getDraftsMock.mock.calls.map(([d]) => d)).toEqual([TODAY])
  })

  it('IG 도 가드한다 — 단 IG 로 나간 글끼리만 비교 (Threads 에만 나간 글은 IG 를 막지 않는다)', async () => {
    // 어제 Threads 에만 나간 같은 문구 → IG 는 고른다.
    byDate['2026-12-15'] = [posted({ id: 'p', date: '2026-12-15', hook: 'Same words every day' })]
    byDate[TODAY] = [fresh({ id: 'a', date: TODAY, hook: 'Same words every day' })]
    expect((await pickNextPlatformDraft(TODAY, ['en'], 'instagram', NOW_G))?.id).toBe('a')
    // 어제 IG 로 나간 같은 문구 → IG 도 건너뛴다.
    byDate['2026-12-15'] = [
      draft({
        id: 'ig-p',
        date: '2026-12-15',
        locale: 'en',
        status: 'published',
        hook: 'Same words every day',
        variants: [
          variant('threads'),
          variant('instagram', { publishedUrl: 'https://ig/x', caption: 'Same words every day' }),
        ],
      }),
    ]
    byDate[TODAY] = [
      draft({
        id: 'ig-a',
        date: TODAY,
        locale: 'en',
        hook: 'Same words every day',
        variants: [variant('threads'), variant('instagram', { caption: 'Same words every day' })],
      }),
    ]
    expect(await pickNextPlatformDraft(TODAY, ['en'], 'instagram', NOW_G)).toBeNull()
    const log = vi
      .mocked(logger.info)
      .mock.calls.find(
        ([m, meta]) =>
          String(m).includes('repeat guard skipped') &&
          (meta as { platform?: string })?.platform === 'instagram'
      )
    expect(log?.[1]).toMatchObject({ platform: 'instagram', skipped: [{ id: 'ig-a' }] })
  })

  it('머리는 달라도 본문에 같은 긴 문장(6 단어 이상)이 있으면 건너뛴다', async () => {
    const body =
      'a new hook up top.\nteam efforts land well on a three harmony day with your sign.\nwhich one are you?'
    byDate['2026-12-15'] = [
      draft({
        id: 'body-old',
        date: '2026-12-15',
        locale: 'en',
        status: 'published',
        cardName: 'Week ahead for Rabbit-year people',
        hook: 'Rabbit-year people get a lift on Wednesday',
        variants: [
          variant('threads', {
            publishedUrl: 'https://t/b',
            caption: body.replace('a new hook up top.', 'rabbit years, wednesday is yours.'),
          }),
          variant('instagram'),
        ],
      }),
    ]
    byDate[TODAY] = [
      fresh({
        id: 'body-new',
        date: TODAY,
        cardName: 'Week ahead for Pig-year people',
        hook: 'Pig-year people, Thursday is the easy one',
        variants: [variant('threads', { caption: body }), variant('instagram')],
      }),
    ]
    expect(await pickNextPlatformDraft(TODAY, ['en'], 'threads', NOW_G)).toBeNull()
  })

  it('같은 시리즈 글끼리는 시리즈 틀(2027 Fire Goat year … people)을 반복으로 보지 않는다', async () => {
    byDate['2026-12-26'] = [
      posted({
        id: 's-rat',
        date: '2026-12-26',
        category: 'zodiac',
        series: 'y2027',
        cardName: '2027 Fire Goat year for Rat-year people',
        hook: '2027 Fire Goat year for Rat-year people: a quiet ally shows up in spring',
      }),
    ]
    const ox = fresh({
      id: 's-ox',
      date: '2026-12-27',
      category: 'zodiac',
      series: 'y2027',
      cardName: '2027 Fire Goat year for Ox-year people',
      hook: '2027 Fire Goat year for Ox-year people: friction pushes overdue repairs',
    })
    byDate['2026-12-27'] = [ox]
    const picked = await pickNextPlatformDraft(
      '2026-12-27',
      ['en'],
      'threads',
      new Date('2026-12-27T12:05:00Z')
    )
    expect(picked?.id).toBe('s-ox')
  })
})

describe('repeatBlockedIds — 비주얼 대상 선정이 쓰는 같은 반복 가드', () => {
  const TODAY = '2026-12-16'
  let byDate: Record<string, SocialPostDraft[]>
  const igHook = 'Quiet hope returns after a long winter of waiting'

  beforeEach(() => {
    delete process.env.SOCIAL_REPEAT_GUARD
    byDate = {
      '2026-12-15': [
        draft({
          id: 'y-ig',
          date: '2026-12-15',
          locale: 'en',
          status: 'published',
          cardName: 'The Star',
          hook: igHook,
          variants: [
            variant('threads'),
            variant('instagram', { externalId: 'ig-1', caption: 'the star.' }),
          ],
        }),
      ],
      [TODAY]: [
        draft({ id: 'dup', date: TODAY, locale: 'en', cardName: 'The Sun', hook: igHook }),
        draft({
          id: 'ok',
          date: TODAY,
          locale: 'en',
          cardName: 'Sign spotlight: Leo',
          hook: 'Leo energy wants a stage, but the rehearsal matters more',
        }),
      ],
    }
    getDraftsMock.mockImplementation(async (day: string) => byDate[day] ?? [])
  })

  it('returns the drafts Instagram would skip as repeats of its own recent posts', async () => {
    const ids = await repeatBlockedIds(TODAY, byDate[TODAY], new Map(), 'instagram')
    expect([...ids]).toEqual(['dup'])
  })

  it('is empty with the guard off, and never throws when past days cannot be read', async () => {
    process.env.SOCIAL_REPEAT_GUARD = 'off'
    expect((await repeatBlockedIds(TODAY, byDate[TODAY], new Map(), 'instagram')).size).toBe(0)
    delete process.env.SOCIAL_REPEAT_GUARD
    getDraftsMock.mockRejectedValue(new Error('redis down'))
    expect((await repeatBlockedIds(TODAY, byDate[TODAY], new Map(), 'instagram')).size).toBe(0)
  })
})

describe('pickNextPlatformDraft — 시리즈·일진 가족 순서', () => {
  const TODAY = '2026-12-16'
  const NOW_G = new Date('2026-12-16T12:05:00Z')
  beforeEach(() => {
    process.env.IG_USER_ID = '1784'
    process.env.IG_ACCESS_TOKEN = 'tok'
  })
  afterEach(() => {
    delete process.env.IG_USER_ID
    delete process.env.IG_ACCESS_TOKEN
  })

  it('시리즈 초안이 judge 점수와 무관하게 Threads 첫 글', async () => {
    getDraftsMock.mockResolvedValue([
      draft({
        id: 'top',
        date: TODAY,
        locale: 'en',
        category: 'tarot',
        judge: { instagram: 10, threads: 10, candidates: 3 },
      }),
      draft({
        id: 'series',
        date: TODAY,
        locale: 'en',
        category: 'zodiac',
        series: 'week12',
        seriesSlug: 'tiger',
        judge: { instagram: 1, threads: 1, candidates: 3 },
      }),
    ])
    expect((await pickNextPlatformDraft(TODAY, ['en'], 'threads', NOW_G))?.id).toBe('series')
  })

  it('시리즈 초안은 캐러셀이 있어도 IG 몫으로 묶이지 않는다 (두 플랫폼 모두 나간다)', async () => {
    getDraftsMock.mockResolvedValue([
      draft({
        id: 'plain',
        date: TODAY,
        locale: 'en',
        category: 'tarot',
        judge: { instagram: 1, threads: 1, candidates: 3 },
      }),
      draft({
        id: 'series-carousel',
        date: TODAY,
        locale: 'en',
        category: 'zodiac',
        series: 'week12',
        seriesSlug: 'all',
        slideImageUrls: ['/s1', '/s2', '/s3'],
        judge: { instagram: 9, threads: 9, candidates: 3 },
      }),
    ])
    expect((await pickNextPlatformDraft(TODAY, ['en'], 'threads', NOW_G))?.id).toBe(
      'series-carousel'
    )
  })

  it('일진 가족(사주·캘린더·띠운세)이 오늘 2건 나갔으면 세 번째 가족은 다른 초안 뒤로', async () => {
    const out = (id: string, category: SocialPostDraft['category']) =>
      draft({
        id,
        date: TODAY,
        locale: 'en',
        category,
        status: 'published',
        variants: [variant('threads', { publishedUrl: `https://t/${id}` }), variant('instagram')],
      })
    getDraftsMock.mockResolvedValue([
      out('saju-out', 'saju'),
      out('cal-out', 'calendar'),
      draft({
        id: 'zodiac-new',
        date: TODAY,
        locale: 'en',
        category: 'zodiac',
        judge: { instagram: 10, threads: 10, candidates: 3 },
      }),
      draft({
        id: 'saju-b',
        date: TODAY,
        locale: 'en',
        category: 'saju',
        judge: { instagram: 10, threads: 10, candidates: 3 },
      }),
      draft({
        id: 'tarot-low',
        date: TODAY,
        locale: 'en',
        category: 'tarot',
        judge: { instagram: 1, threads: 1, candidates: 3 },
      }),
    ])
    expect((await pickNextPlatformDraft(TODAY, ['en'], 'threads', NOW_G))?.id).toBe('tarot-low')
  })
})

describe('platform starvation — postable drafts per platform (drafts cron alarm + admin status)', () => {
  it('counts drafts that can post on each platform: not rejected, caption present, no banned copy', () => {
    const drafts = [
      draft({ id: 'both' }),
      draft({
        id: 'ig-vetoed',
        vetoed: { instagram: 'judge_veto' },
        variants: [variant('threads')],
      }),
      draft({ id: 'rejected', status: 'rejected' }),
      draft({
        id: 'banned-threads',
        locale: 'en',
        variants: [
          variant('threads', { caption: 'send this to the virgo who did.' }),
          variant('instagram'),
        ],
      }),
      draft({
        id: 'empty-ig',
        variants: [variant('threads'), variant('instagram', { caption: '' })],
      }),
    ]
    expect(platformDraftCounts(drafts)).toEqual({ threads: 3, instagram: 2 })
  })

  it('a published draft still counts for its platform (it already posted there)', () => {
    const posted = draft({
      variants: [variant('threads', { externalId: 't1', publishedAt: '2026-07-09T12:00:00Z' })],
    })
    expect(platformDraftCounts([posted])).toEqual({ threads: 1, instagram: 0 })
  })

  it('names the platform at 0 only when the day has drafts', () => {
    expect(starvedPlatforms({ instagram: 0, threads: 5 }, 5)).toEqual(['ig'])
    expect(starvedPlatforms({ instagram: 3, threads: 0 }, 3)).toEqual(['threads'])
    expect(starvedPlatforms({ instagram: 0, threads: 0 }, 2)).toEqual(['ig', 'threads'])
    expect(starvedPlatforms({ instagram: 1, threads: 1 }, 2)).toEqual([])
    // 초안 0 건은 no_drafts 경보 몫
    expect(starvedPlatforms({ instagram: 0, threads: 0 }, 0)).toEqual([])
  })

  it('draft runs count as done from 10:45 UTC on the social day (last cron 10:35 + 300 s)', () => {
    expect(draftRunsDoneFor('2026-12-09', new Date('2026-12-09T10:44:59Z'))).toBe(false)
    expect(draftRunsDoneFor('2026-12-09', new Date('2026-12-09T10:45:00Z'))).toBe(true)
    // 소셜 하루(ET)의 밤 — UTC 로는 다음 날 새벽
    expect(draftRunsDoneFor('2026-12-09', new Date('2026-12-10T03:00:00Z'))).toBe(true)
    // ET 자정 직후(04:00~05:00 UTC)는 그날 크론 전
    expect(draftRunsDoneFor('2026-12-10', new Date('2026-12-10T05:30:00Z'))).toBe(false)
    expect(draftRunsDoneFor('not-a-date', new Date('2026-12-10T12:00:00Z'))).toBe(false)
  })
})
