import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import SocialClient from '@/app/admin/social/SocialClient'

// 지출 확대(2026-12): 종류별 월 상한, 지출 조절기 줄, 오늘 시리즈가 상태 패널에 보인다.

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function status(extra: Record<string, unknown> = {}, budgetExtra: Record<string, unknown> = {}) {
  return {
    dayKey: '2026-12-26',
    budget: {
      month: '2026-12',
      spentUsd: 98.4,
      budgetUsd: 200,
      mode: 'full',
      todaySpentUsd: 3.9,
      paceUsd: 6.45,
      byKind: { draft: 60.25, judge: 22.1, visual: 4.2, reply: 9.5, learn: 1.3 },
      ledger: 'redis',
      reason: 'ok',
      ...budgetExtra,
    },
    replies: {
      enabled: true,
      dailyLimit: 40,
      replied: 3,
      skipped: 1,
      flaggedSensitive: 0,
      llmCalls: 4,
    },
    flagged: [],
    visuals: {
      carouselsToday: 1,
      kineticReelsToday: 1,
      kenBurnsReelsToday: 0,
      carouselsPerDay: 2,
      kineticReelsPerDay: 1,
    },
    drafts: { total: 13, byAngle: { A: 7, B: 6 }, template: 0 },
    playbook: { enabled: true, generatedAt: null, bullets: 0, basedOnPosts: 0, items: [] },
    schedule: {
      threadsLimit: 6,
      igLimit: 3,
      threadsDue: 2,
      igDue: 1,
      threadsPublished: 2,
      igPublished: 1,
    },
    ...extra,
  }
}

function serve(statusBody: unknown, drafts: unknown[] = []) {
  mockFetch.mockImplementation(async (url: string) => {
    const path = String(url).split('?')[0]
    const body =
      path === '/api/admin/social/status'
        ? { data: { status: statusBody } }
        : path === '/api/admin/social/drafts'
          ? { data: { drafts, dates: [], publishConfigured: [], autoPublish: [] } }
          : { data: {} }
    return { ok: true, status: 200, json: async () => body }
  })
}

describe('SocialClient — spend kinds, caps and governor', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('shows every spend kind with its monthly cap, the governor line and the series of the day', async () => {
    serve(
      status(
        {
          governor: {
            boost: true,
            stage: 0,
            reason: 'boost',
            setting: 'auto',
            targetUsd: 155,
            lineUsd: 125,
            stage2LineUsd: 165,
          },
          seriesToday: 'y2027',
        },
        { kindCaps: { draft: 115, judge: 45, visual: 12, reply: 30, learn: 5, agent: 50 } }
      )
    )
    render(<SocialClient />)
    await waitFor(() => expect(screen.getByTestId('spend-kind-draft')).toBeInTheDocument())
    expect(screen.getByTestId('spend-kind-draft')).toHaveTextContent('초안 $60.25 / $115')
    expect(screen.getByTestId('spend-kind-judge')).toHaveTextContent('/ $45')
    expect(screen.getByTestId('spend-kind-visual')).toHaveTextContent('/ $12')
    expect(screen.getByTestId('spend-kind-reply')).toHaveTextContent('/ $30')
    expect(screen.getByTestId('spend-kind-learn')).toHaveTextContent('/ $5')
    const gov = screen.getByTestId('status-governor')
    expect(gov).toHaveTextContent('부스트')
    expect(gov).toHaveTextContent('목표 $155/월')
    expect(gov).toHaveTextContent('오늘 기준선 $125.00')
    expect(gov).toHaveTextContent('목표 페이스 아래')
    expect(screen.getByText(/시리즈: 2027 불의 양\(염소\)해 카운트다운/)).toBeInTheDocument()
  })

  it('stage 2 shows 절약 with its reason; an older status (no caps, no governor) still renders', async () => {
    serve(
      status({
        governor: {
          boost: false,
          stage: 2,
          reason: 'over_stage2_line',
          setting: 'auto',
          targetUsd: 155,
          lineUsd: 125,
          stage2LineUsd: 165,
        },
      })
    )
    const { unmount } = render(<SocialClient />)
    await waitFor(() => expect(screen.getByTestId('status-governor')).toBeInTheDocument())
    expect(screen.getByTestId('status-governor')).toHaveTextContent('절약')
    expect(screen.getByTestId('status-governor')).toHaveTextContent('정규 슬롯 후보 2')
    unmount()

    // kind 상한 페이스 — 사유 라벨 + 페이스 위인 kind 만 표시 (ok 는 숨김).
    mockFetch.mockReset()
    serve(
      status({
        governor: {
          boost: false,
          stage: 1,
          reason: 'kind_pace',
          setting: 'auto',
          targetUsd: 155,
          lineUsd: 125,
          stage2LineUsd: 165,
          kindHeadroom: { draft: 'tight', judge: 'low', reply: 'ok' },
        },
      })
    )
    const second = render(<SocialClient />)
    await waitFor(() => expect(screen.getByTestId('status-governor')).toBeInTheDocument())
    expect(screen.getByTestId('status-governor')).toHaveTextContent('종류별 월 상한 페이스 위')
    expect(screen.getByTestId('governor-headroom-draft')).toHaveTextContent('초안 상한 페이스 위')
    expect(screen.getByTestId('governor-headroom-judge')).toHaveTextContent(
      '심사 상한 거의 다 씀 — 후보 1, 심사 없음'
    )
    expect(screen.queryByTestId('governor-headroom-reply')).not.toBeInTheDocument()
    second.unmount()

    mockFetch.mockReset()
    serve(status())
    render(<SocialClient />)
    await waitFor(() => expect(screen.getByTestId('spend-kind-draft')).toBeInTheDocument())
    expect(screen.getByTestId('spend-kind-draft')).toHaveTextContent('초안 $60.25')
    expect(screen.getByTestId('spend-kind-draft')).not.toHaveTextContent('/')
    expect(screen.queryByTestId('status-governor')).not.toBeInTheDocument()
    expect(screen.queryByText(/시리즈:/)).not.toBeInTheDocument()
  })

  it('a draft with one platform held back shows the reason chip; the status line counts it', async () => {
    serve(status({ drafts: { total: 2, byAngle: { A: 2, B: 0 }, template: 0, vetoed: 1 } }), [
      {
        id: 'd_v',
        date: '2026-12-26',
        locale: 'en',
        category: 'saju',
        cardName: 'Fire Goat',
        cardImage: '',
        isReversed: false,
        hook: 'A quiet start to the week.',
        variants: [{ platform: 'instagram', caption: 'IG text', hashtags: [] }],
        vetoed: { threads: 'judge_veto' },
        status: 'pending',
        createdAt: '2026-12-26T10:00:00.000Z',
        updatedAt: '2026-12-26T10:00:00.000Z',
      },
    ])
    render(<SocialClient />)
    expect(await screen.findByText('Th 보류 · 심사 0점')).toBeInTheDocument()
    expect(screen.queryByText(/IG 보류/)).not.toBeInTheDocument()
    expect(screen.getByText(/한 플랫폼 보류 1/)).toBeInTheDocument()
    expect(screen.queryByTestId('status-starved')).not.toBeInTheDocument()
  })

  it('a platform with no postable drafts after the draft runs shows the starved warning', async () => {
    serve(
      status({
        drafts: {
          total: 9,
          byAngle: { A: 5, B: 4 },
          template: 0,
          vetoed: 9,
          byPlatform: { instagram: 0, threads: 9 },
          starved: ['ig'],
        },
      }),
      []
    )
    render(<SocialClient />)
    const warn = await screen.findByTestId('status-starved')
    expect(warn).toHaveTextContent('오늘 나갈 초안이 없는 플랫폼: Instagram')
    expect(screen.getByText(/나갈 초안 Threads 9 · IG 0/)).toBeInTheDocument()
  })

  it('comics: names the ones that wait for a tap; an empty day has its own words', async () => {
    const waiting = [
      { on: 'instagram', title: 'Moon at the desk' },
      { on: 'threads', title: 'The Ox waits' },
    ]
    const drafts = { total: 0, byAngle: { A: 0, B: 0 }, template: 0, starved: ['ig', 'threads'] }
    serve(status({ toons: { mode: 'hold', day: 8, waiting }, drafts }), [])
    render(<SocialClient />)
    const line = await screen.findByTestId('status-toons-waiting')
    expect(line).toHaveTextContent('기다리는 만화 2편')
    expect(line).toHaveTextContent('인스타그램 "Moon at the desk", 쓰레드 "The Ox waits"')
    const starved = screen.getByTestId('status-starved')
    expect(starved).toHaveTextContent('오늘 만화가 없는 곳: Instagram, Threads')
    expect(starved).toHaveTextContent('빈자리에 새 만화 만들기')
  })

  it('comics, example card and written post stay out of the old list, they have their own place', async () => {
    const draft = (id: string, over: object) => ({
      id,
      date: '2026-12-26',
      locale: 'en',
      status: 'pending',
      title: id,
      hashtags: [],
      variants: [],
      ...over,
    })
    serve(status(), [
      draft('comic', { toon: { on: 'threads', series: 'zodiac' } }),
      draft('card', { extra: { on: 'instagram', kind: 'product' } }),
      draft('text', { extra: { on: 'threads', kind: 'text' } }),
      draft('old', {}),
    ])
    render(<SocialClient />)
    expect(await screen.findByText('전체 (1)')).toBeInTheDocument()
    expect(screen.queryByText('전체 (3)')).toBeNull()
  })
})
