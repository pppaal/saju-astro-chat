import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import SocialClient from '@/app/admin/social/SocialClient'

// IG 스토리 줄 — 오늘 계획·게시·실패(까닭)와 프레임별 상태가 한국어로, 피드 수와 따로 보인다.
// 실패 코드는 화면에 글자로 나오지 않고 data-code 에만 남는다.

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function status(extra: Record<string, unknown> = {}) {
  return {
    dayKey: '2026-12-17',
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
      carouselsPerDay: 1,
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

function serve(statusBody: unknown) {
  mockFetch.mockImplementation(async (url: string) => {
    const path = String(url).split('?')[0]
    const body =
      path === '/api/admin/social/status'
        ? { data: { status: statusBody } }
        : path === '/api/admin/social/drafts'
          ? { data: { drafts: [], dates: [], publishConfigured: [], autoPublish: [] } }
          : { data: {} }
    return { ok: true, status: 200, json: async () => body }
  })
}

describe('SocialClient — IG stories line', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('shows published/planned, failures with a plain reason and each frame in Korean', async () => {
    serve(
      status({
        stories: {
          enabled: true,
          configured: true,
          perDay: 2,
          readable: true,
          planned: 3,
          published: 1,
          failed: 1,
          lastErrorCode: 'container_400_m10_2207050',
          frames: [
            { frame: 'morning', status: 'published', attempts: 1 },
            {
              frame: 'newpost',
              status: 'failed',
              code: 'container_400_m10_2207050',
              attempts: 1,
              retrying: true,
            },
            { frame: 'tarot', status: 'planned' },
          ],
        },
      })
    )
    render(<SocialClient />)
    await waitFor(() => expect(screen.getByTestId('status-stories')).toBeInTheDocument())
    const line = screen.getByTestId('status-stories')
    expect(line).toHaveTextContent('인스타 스토리 게시 1/3')
    expect(line).toHaveTextContent('실패 1 · 인스타그램이 그림을 받지 않았어요')
    expect(line).not.toHaveTextContent('container_400')
    expect(line).toHaveTextContent('글 수와 따로 세요')
    expect(screen.getByTestId('story-frame-morning')).toHaveTextContent('아침 일진 · 게시됨')
    const newpost = screen.getByTestId('story-frame-newpost')
    expect(newpost).toHaveTextContent(
      '새 피드 글 알림 · 실패 (다시 올릴 거예요) · 인스타그램이 그림을 받지 않았어요'
    )
    expect(newpost).toHaveAttribute('data-code', 'container_400_m10_2207050')
    expect(screen.getByTestId('story-frame-tarot')).toHaveTextContent('저녁 타로 · 예정')
  })

  it('off ⇒ one short line; an older status without stories renders without the line', async () => {
    serve(
      status({
        stories: {
          enabled: false,
          configured: true,
          perDay: 2,
          readable: true,
          planned: 0,
          published: 0,
          failed: 0,
          lastErrorCode: null,
          frames: [],
        },
      })
    )
    const { unmount } = render(<SocialClient />)
    await waitFor(() => expect(screen.getByTestId('status-stories')).toBeInTheDocument())
    expect(screen.getByTestId('status-stories')).toHaveTextContent('꺼져 있어요')
    expect(screen.getByTestId('status-stories')).not.toHaveTextContent('SOCIAL_')
    unmount()

    serve(
      status({
        stories: {
          enabled: true,
          configured: false,
          perDay: 2,
          readable: true,
          planned: 0,
          published: 0,
          failed: 0,
          lastErrorCode: null,
          frames: [],
        },
      })
    )
    const second = render(<SocialClient />)
    await waitFor(() => expect(screen.getByTestId('status-stories')).toBeInTheDocument())
    expect(screen.getByTestId('status-stories')).toHaveTextContent(
      '인스타그램이 연결돼 있지 않아서 올리지 않아요'
    )
    second.unmount()

    // r3 — 자동 발행이 꺼져 있으면 스토리도 꺼짐(예정·놓침 칩 없음)
    serve(
      status({
        stories: {
          enabled: true,
          configured: true,
          autoPublish: false,
          perDay: 2,
          readable: true,
          planned: 0,
          published: 0,
          failed: 0,
          lastErrorCode: null,
          frames: [],
        },
      })
    )
    const third = render(<SocialClient />)
    await waitFor(() => expect(screen.getByTestId('status-stories')).toBeInTheDocument())
    expect(screen.getByTestId('status-stories')).toHaveTextContent(
      '저절로 올리기가 꺼져 있어서 스토리도 올리지 않아요'
    )
    expect(screen.queryByTestId('story-frame-morning')).toBeNull()
    third.unmount()

    serve(status())
    render(<SocialClient />)
    await waitFor(() => expect(screen.getByText(/여러 장 글 1\/1/)).toBeInTheDocument())
    expect(screen.queryByTestId('status-stories')).toBeNull()
  })
})
