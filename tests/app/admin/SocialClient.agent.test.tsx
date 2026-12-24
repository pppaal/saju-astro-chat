import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import SocialClient from '@/app/admin/social/SocialClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const PAUSE = {
  readable: true,
  flags: {},
  effective: {
    threads: { paused: false, by: null, until: null },
    instagram: { paused: false, by: null, until: null },
    replies: { paused: false, by: null, until: null },
    drafts: { paused: false, by: null, until: null },
  },
}

function status(budgetExtra: Record<string, unknown>, byKind: Record<string, number>) {
  return {
    dayKey: '2026-12-09',
    budget: {
      month: '2026-12',
      spentUsd: 41.2,
      budgetUsd: 200,
      mode: 'full',
      todaySpentUsd: 2.1,
      paceUsd: 6.45,
      byKind,
      ledger: 'redis',
      reason: 'ok',
      ...budgetExtra,
    },
    replies: {
      enabled: false,
      dailyLimit: 30,
      replied: 0,
      skipped: 0,
      flaggedSensitive: 0,
      llmCalls: 0,
    },
    flagged: [],
    visuals: {
      carouselsToday: 0,
      kineticReelsToday: 0,
      kenBurnsReelsToday: 0,
      carouselsPerDay: 2,
      kineticReelsPerDay: 1,
    },
    drafts: { total: 12, byAngle: { A: 6, B: 6 }, template: 0 },
    playbook: { enabled: false, generatedAt: null, bullets: 0, basedOnPosts: 0, items: [] },
    schedule: {
      threadsLimit: 8,
      igLimit: 3,
      threadsDue: 2,
      igDue: 1,
      threadsPublished: 2,
      igPublished: 1,
    },
  }
}

const DRAFT = {
  id: 'd_1',
  date: '2026-12-09',
  locale: 'en',
  category: 'compatibility',
  cardName: 'Fire x Water',
  cardImage: '',
  isReversed: false,
  hook: 'Your Saju knows why you text first.',
  variants: [{ platform: 'threads', caption: 'Threads text', hashtags: [] }],
  status: 'approved',
  createdAt: '2026-12-09T10:00:00.000Z',
  updatedAt: '2026-12-09T10:00:00.000Z',
}

function serve(
  statusBody: unknown,
  extra: { drafts?: unknown[]; publish?: unknown; publishConfigured?: string[] } = {}
) {
  mockFetch.mockImplementation(async (url: string) => {
    const path = String(url).split('?')[0]
    const body =
      path === '/api/admin/social/status'
        ? { data: { status: statusBody } }
        : path === '/api/admin/social/pause'
          ? { success: true, data: PAUSE }
          : path === '/api/admin/social/drafts'
            ? {
                data: {
                  drafts: extra.drafts ?? [],
                  dates: [],
                  publishConfigured: extra.publishConfigured ?? [],
                  autoPublish: [],
                },
              }
            : path.startsWith('/api/admin/social/publish/')
              ? { success: true, data: extra.publish }
              : { data: {} }
    return { ok: true, status: 200, json: async () => body }
  })
}

describe('SocialClient — agent additions', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('shows the pause controls, the agent link, the agent budget line and the agent spend kind', async () => {
    serve(
      status(
        {
          agent: {
            todayUsd: 0.84,
            dailyCapUsd: 5,
            monthUsd: 12.1,
            monthlyCapUsd: 50,
            allowed: true,
            reason: 'ok',
          },
        },
        { draft: 20, judge: 5, visual: 2, reply: 1, learn: 1, agent: 12.1 }
      )
    )
    render(<SocialClient />)

    expect(screen.getByRole('link', { name: '소셜 에이전트 열기 →' })).toHaveAttribute(
      'href',
      '/admin/agent'
    )
    expect(screen.getByRole('button', { name: '⏹ 전체 정지' })).toBeInTheDocument()
    await waitFor(() =>
      expect(
        screen.getByText(/AI 비서 오늘 \$0\.84 \/ \$5 · 이번\s*달 \$12\.10 \/ \$50/)
      ).toBeInTheDocument()
    )
    expect(screen.getByText('AI 비서 $12.10')).toBeInTheDocument()
    expect(screen.getByText('초안 $20.00')).toBeInTheDocument()
    // 정지 컨트롤은 정지 라우트만 부른다
    await waitFor(() =>
      expect(mockFetch.mock.calls.some(([u]) => String(u) === '/api/admin/social/pause')).toBe(true)
    )
  })

  it('shows the paused warning after a manual publish (the click is not blocked)', async () => {
    serve(status({}, { draft: 1 }), {
      drafts: [DRAFT],
      publishConfigured: ['threads'],
      publish: {
        draft: { ...DRAFT, status: 'published' },
        results: [{ ok: true, platform: 'threads', url: 'https://www.threads.net/@x/post/1' }],
        pausedWarning: '쓰레드 자동 게시가 일시정지 중이에요.',
      },
    })
    window.confirm = vi.fn(() => true)
    render(<SocialClient />)
    fireEvent.click(await screen.findByRole('button', { name: '지금 올리기' }))
    await waitFor(() =>
      expect(screen.getByText('⚠️ 쓰레드 자동 게시가 일시정지 중이에요.')).toBeInTheDocument()
    )
    expect(await screen.findByText('쓰레드에 올렸어요.')).toBeInTheDocument()
  })

  it('still renders a budget without the agent block (older status shape)', async () => {
    serve(status({}, { draft: 20, judge: 5, visual: 2, reply: 1, learn: 1, mystery: 0.5 }))
    render(<SocialClient />)
    await waitFor(() => expect(screen.getByText('초안 $20.00')).toBeInTheDocument())
    expect(screen.queryByText(/AI 비서 오늘/)).not.toBeInTheDocument()
    // 라벨에 없는 kind 는 키 그대로
    expect(screen.getByText('mystery $0.50')).toBeInTheDocument()
  })
})
