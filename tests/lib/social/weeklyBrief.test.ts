// tests/lib/social/weeklyBrief.test.ts
//
// 주간 오너 브리핑 — 플랫폼별 베스트/아쉬운 글(도달 대비 공유율, 아쉬운 글은 24시간 이상
// 게시된 것만), 링크 클릭 추세(쓰레드 계정 클릭 + 인스타 프로필 링크 탭, 지난주 대비 ±10%),
// 쓰레드 팔로워 7일 변화, 광고 후보. 숫자는 전부 저장 지표에서 — Claude 호출 없음.

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/social/draftStore', () => ({ getDrafts: vi.fn(async () => []) }))
vi.mock('@/lib/social/threadsAccount', () => ({
  readThreadsAccountSnapshots: vi.fn(async () => []),
}))
vi.mock('@/lib/social/llm', () => ({ callSocialClaudeJson: vi.fn() }))

import {
  bestAndWorst,
  buildWeeklyBrief,
  clickTrend,
  composeWeeklyBrief,
} from '@/lib/social/weeklyBrief'
import { getDrafts } from '@/lib/social/draftStore'
import { readThreadsAccountSnapshots } from '@/lib/social/threadsAccount'
import { callSocialClaudeJson } from '@/lib/social/llm'
import { recentSocialDayKeys } from '@/lib/social/dayKey'
import type { LearningRow } from '@/lib/social/learn'
import type { ThreadsAccountSnapshot } from '@/lib/social/threadsAccount'

const NOW = new Date('2026-12-14T10:20:00Z') // 월요일 05:20 ET
const KEYS = recentSocialDayKeys(14, NOW)
const THIS_WEEK = KEYS.slice(0, 7)
const LAST_WEEK = KEYS.slice(7)

function row(over: Partial<LearningRow>): LearningRow {
  return {
    postId: 'p',
    draftId: 'd',
    platform: 'instagram',
    date: THIS_WEEK[1],
    category: 'tarot',
    angle: 'A',
    format: 'classic',
    mediaKind: 'image',
    hoursLive: 48,
    hook: 'hook',
    firstLine: 'f',
    views: 1000,
    likes: 50,
    replies: 2,
    reposts: 5,
    reach: 800,
    saves: 7,
    profileLinkTaps: null,
    rateBase: 'reach',
    sharesPer1k: 6.3,
    likesPer1k: 62.5,
    ...over,
  }
}

function snap(date: string, over: Partial<ThreadsAccountSnapshot> = {}): ThreadsAccountSnapshot {
  return { date, fetchedAt: 'x', followers: null, clicks: null, clicksByLink: [], ...over }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('bestAndWorst', () => {
  it('best and worst per platform by share rate; worst only if live ≥ 24 h and not the best', () => {
    const { best, worst } = bestAndWorst([
      row({ postId: 'ig-top', sharesPer1k: 12 }),
      row({ postId: 'ig-mid', sharesPer1k: 6 }),
      row({ postId: 'ig-low-new', sharesPer1k: 1, hoursLive: 5 }),
      row({ postId: 'ig-low', sharesPer1k: 2 }),
      row({ postId: 'ig-unranked', sharesPer1k: null, likesPer1k: null, rateBase: null }),
      row({
        postId: 'th-only',
        platform: 'threads',
        rateBase: 'views',
        reach: null,
        sharesPer1k: 3,
        url: 'https://www.threads.net/t/abc',
      }),
    ])
    expect(best.map((p) => p.postId)).toEqual(['ig-top', 'th-only'])
    expect(best[1]).toMatchObject({
      baseKind: 'views',
      base: 1000,
      url: 'https://www.threads.net/t/abc',
    })
    expect(worst.map((p) => p.postId)).toEqual(['ig-low']) // 새 글(5h)은 아쉬운 글이 아니다
  })
})

describe('clickTrend', () => {
  it('compares only sources known in both weeks, ±10% is flat', () => {
    expect(clickTrend([null, null], [5, 5])).toBe('unknown')
    expect(clickTrend([20, null], [10, 3])).toBe('up')
    expect(clickTrend([8, 1], [10, 0])).toBe('down') // 9 vs 10 → -10%
    expect(clickTrend([10, 0], [10, 0])).toBe('flat')
    expect(clickTrend([10.5, 0], [10, 0])).toBe('flat')
    expect(clickTrend([3, 0], [0, 0])).toBe('up')
  })
})

describe('composeWeeklyBrief', () => {
  it('builds Korean lines from the numbers: best, worst, clicks trend, followers, boost', () => {
    const brief = composeWeeklyBrief({
      now: NOW,
      thisWeekDates: THIS_WEEK,
      lastWeekDates: LAST_WEEK,
      thisWeek: [
        row({
          postId: 'ig-top',
          hook: 'Hope is a practice',
          sharesPer1k: 12,
          likesPer1k: 70,
          profileLinkTaps: 4,
        }),
        row({
          postId: 'ig-low',
          hook: 'Quiet day',
          sharesPer1k: 1.5,
          likesPer1k: 20,
          profileLinkTaps: 2,
        }),
      ],
      lastWeek: [row({ postId: 'old', date: LAST_WEEK[0], profileLinkTaps: 3 })],
      snapshots: [
        snap(THIS_WEEK[0], { followers: 520, clicks: 9 }),
        snap(THIS_WEEK[3], { clicks: 6 }),
        snap(LAST_WEEK[0], { followers: 500, clicks: 4 }),
        snap(LAST_WEEK[2], { clicks: 2 }),
      ],
    })
    expect(brief.postsWithMetrics).toBe(2)
    expect(brief.window).toEqual({ from: THIS_WEEK[6], to: THIS_WEEK[0], days: 7 })
    expect(brief.linkClicks).toEqual({
      threadsThisWeek: 15,
      threadsLastWeek: 6,
      igTapsThisWeek: 6,
      igTapsLastWeek: 3,
      trend: 'up',
    })
    expect(brief.followers).toEqual({ threadsNow: 520, threadsChange7d: 20 })
    expect(brief.boost.ok).toBe(true)
    const text = brief.linesKo.join('\n')
    expect(text).toContain('지표가 있는 게시물 2개')
    expect(text).toContain('베스트 · 인스타그램: "Hope is a practice"')
    expect(text).toContain('도달 1천당 공유 12 · 좋아요 70')
    expect(text).toContain('아쉬운 글 · 인스타그램: "Quiet day"')
    expect(text).toContain(
      '링크 클릭: 쓰레드 15회 (지난주 6회) · 인스타 프로필 링크 탭 6회 (지난주 3회) → 늘었어요'
    )
    expect(text).toContain('쓰레드 팔로워 520명 (7일 +20)')
    expect(text).toContain('광고 후보')
  })

  it('empty week: honest lines, unknown trend, no follower line, no boost pick', () => {
    const brief = composeWeeklyBrief({
      now: NOW,
      thisWeekDates: THIS_WEEK,
      lastWeekDates: LAST_WEEK,
      thisWeek: [],
      lastWeek: [],
      snapshots: [],
    })
    expect(brief.best).toEqual([])
    expect(brief.linkClicks.trend).toBe('unknown')
    expect(brief.followers).toEqual({ threadsNow: null, threadsChange7d: null })
    expect(brief.boost).toMatchObject({ ok: false, reason: 'no_instagram_posts' })
    const text = brief.linesKo.join('\n')
    expect(text).toContain('아직 지표가 모인 게시물이 없어요.')
    expect(text).toContain('쓰레드 — (지난주 —)')
    expect(text).toContain('지난주와 비교할 자료가 아직 없어요')
    expect(text).not.toContain('팔로워')
  })

  it('posts under the minimum reach get no best/worst line', () => {
    const brief = composeWeeklyBrief({
      now: NOW,
      thisWeekDates: THIS_WEEK,
      lastWeekDates: LAST_WEEK,
      thisWeek: [row({ reach: 30, rateBase: null, sharesPer1k: null, likesPer1k: null })],
      lastWeek: [],
      snapshots: [],
    })
    expect(brief.linesKo.join('\n')).toContain('100 이상인 게시물이 없어')
  })

  it('follower change falls back to the oldest snapshot of this week', () => {
    const brief = composeWeeklyBrief({
      now: NOW,
      thisWeekDates: THIS_WEEK,
      lastWeekDates: LAST_WEEK,
      thisWeek: [],
      lastWeek: [],
      snapshots: [
        snap(THIS_WEEK[0], { followers: 90 }),
        snap(THIS_WEEK[2], { followers: 95 }),
        snap(THIS_WEEK[5], { followers: 100 }),
      ],
    })
    expect(brief.followers).toEqual({ threadsNow: 90, threadsChange7d: -10 })
    expect(brief.linesKo.join('\n')).toContain('쓰레드 팔로워 90명 (7일 -10)')
  })
})

describe('buildWeeklyBrief', () => {
  it('reads 14 ET days of drafts and snapshots, never calls Claude, tolerates a bad day', async () => {
    vi.mocked(getDrafts).mockImplementation(async (date: string) => {
      if (date === KEYS[3]) throw new Error('corrupt')
      return []
    })
    const brief = await buildWeeklyBrief(NOW)
    expect(getDrafts).toHaveBeenCalledTimes(14)
    expect(readThreadsAccountSnapshots).toHaveBeenCalledWith(14, NOW)
    expect(callSocialClaudeJson).not.toHaveBeenCalled()
    expect(brief.postsWithMetrics).toBe(0)
    expect(brief.window.to).toBe(KEYS[0])
  })
})
