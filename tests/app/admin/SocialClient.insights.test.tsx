/**
 * /admin/social — 성과 보강 표시: IG 도달·저장·프로필 링크 탭 합계 카드, 주간 브리핑 카드
 * (한국어 줄 + 광고 테스트 안), 최근 게시물 지표 표, 쓰레드 계정 표. 값이 없으면 '—'.
 */
import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import SocialClient from '@/app/admin/social/SocialClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const SUMMARY = {
  publishedPosts: 5,
  totalViews: 4200,
  totalLikes: 300,
  totalReplies: 12,
  totalReposts: 30,
  totalSaves: 41,
  totalReach: 2600,
  totalProfileLinkTaps: 7,
  byCategory: {},
  best: null,
}

const ROW = {
  postId: 'ig-1',
  draftId: 'd1',
  platform: 'instagram',
  date: '2026-12-09',
  category: 'tarot',
  angle: 'A',
  format: 'classic',
  mediaKind: 'carousel',
  hoursLive: 30,
  hook: 'Hope is a practice',
  firstLine: 'f',
  views: 900,
  likes: 40,
  replies: 1,
  reposts: 8,
  reach: 640,
  saves: 5,
  profileLinkTaps: 2,
  rateBase: 'reach',
  sharesPer1k: 12.5,
  likesPer1k: 62.5,
}

const BRIEF = {
  generatedAt: '2026-12-14T10:20:00.000Z',
  window: { from: '2026-12-07', to: '2026-12-13', days: 7 },
  postsWithMetrics: 5,
  best: [],
  worst: [],
  linkClicks: {
    threadsThisWeek: 15,
    threadsLastWeek: 6,
    igTapsThisWeek: 6,
    igTapsLastWeek: 3,
    trend: 'up',
  },
  followers: { threadsNow: 520, threadsChange7d: 20 },
  boost: {
    ok: true,
    pick: {},
    runnerUp: null,
    considered: 3,
    summaryKo: ['광고 후보: 12/09 "Hope is a practice"'],
    plan: {
      dailyBudgetUsd: { min: 5, max: 10 },
      days: { min: 3, max: 5 },
      maxTotalUsd: 50,
      audience: { country: 'US', ageMin: 20, ageMax: 34, interests: ['Astrology', 'Tarot'] },
      goal: 'Link clicks',
      link: 'https://destinypal.com/free?utm_source=ig_paid&utm_medium=boost',
      stopRules: ['After 2 days: stop if cost per link click is above $1.00.'],
      notes: ['Run it in Meta Ads Manager.'],
    },
  },
  linesKo: [
    '이번 주(12/07–12/13 미국 동부) 지표가 있는 게시물 5개',
    '링크 클릭: 쓰레드 15회 (지난주 6회) → 늘었어요',
    '광고 후보: 12/09 "Hope is a practice"',
  ],
}

function serve(insights: unknown) {
  mockFetch.mockImplementation(async (url: string) => {
    const path = String(url).split('?')[0]
    const body =
      path === '/api/admin/social/insights'
        ? { data: insights }
        : path === '/api/admin/social/drafts'
          ? { data: { drafts: [], dates: [], publishConfigured: [], autoPublish: [] } }
          : { data: {} }
    return { ok: true, status: 200, json: async () => body }
  })
}

describe('SocialClient — insights panels', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('shows IG totals, the weekly brief, the post table and the Threads account table', async () => {
    serve({
      summary: SUMMARY,
      insightsConfigured: true,
      recentPosts: [
        ROW,
        {
          ...ROW,
          postId: 't-1',
          platform: 'threads',
          mediaKind: 'text',
          reach: null,
          saves: null,
          profileLinkTaps: null,
          sharesPer1k: null,
          likesPer1k: null,
          url: 'https://www.threads.net/t/abc',
        },
      ],
      threadsAccount: [
        {
          date: '2026-12-10',
          fetchedAt: 'x',
          followers: 520,
          clicks: 9,
          clicksByLink: [{ url: 'https://destinypal.com/free', clicks: 6 }],
        },
      ],
      brief: BRIEF,
    })
    render(<SocialClient />)

    await waitFor(() => expect(screen.getByTestId('weekly-brief')).toBeInTheDocument())
    expect(screen.getByText(/IG 도달\(합\)/)).toBeInTheDocument()
    expect(screen.getByText('2.6K')).toBeInTheDocument()
    expect(screen.getByText(/IG 프로필 링크 탭/)).toBeInTheDocument()

    const brief = screen.getByTestId('weekly-brief')
    expect(
      within(brief).getByText('링크 클릭: 쓰레드 15회 (지난주 6회) → 늘었어요')
    ).toBeInTheDocument()
    expect(within(brief).getByText(/광고 테스트 안 보기/)).toBeInTheDocument()
    expect(
      within(brief).getByText('https://destinypal.com/free?utm_source=ig_paid&utm_medium=boost')
    ).toBeInTheDocument()

    const table = screen.getByTestId('post-metrics-table')
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(within(rows[1]).getByText('640')).toBeInTheDocument()
    expect(within(rows[1]).getByText('12.5')).toBeInTheDocument()
    // Threads 행: 도달·저장·비율 모름 → '—', 후크는 게시물 링크
    expect(within(rows[2]).getAllByText('—').length).toBeGreaterThanOrEqual(4)
    expect(within(rows[2]).getByRole('link', { name: 'Hope is a practice' })).toHaveAttribute(
      'href',
      'https://www.threads.net/t/abc'
    )

    const account = screen.getByTestId('threads-account-table')
    expect(within(account).getByText('520')).toBeInTheDocument()
    expect(within(account).getByText('https://destinypal.com/free (6)')).toBeInTheDocument()
  })

  it('renders without the new fields (older response): no brief card, no tables', async () => {
    serve({
      summary: {
        ...SUMMARY,
        totalSaves: undefined,
        totalReach: undefined,
        totalProfileLinkTaps: undefined,
      },
    })
    render(<SocialClient />)
    await waitFor(() => expect(screen.getByText(/IG 저장/)).toBeInTheDocument())
    expect(screen.queryByTestId('weekly-brief')).toBeNull()
    expect(screen.queryByTestId('post-metrics-table')).toBeNull()
    expect(screen.queryByTestId('threads-account-table')).toBeNull()
  })
})
