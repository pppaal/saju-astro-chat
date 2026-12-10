import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import SocialClient from '@/app/admin/social/SocialClient'
import { CRISIS_REPLY_TEMPLATE_EN } from '@/lib/social/crisisReplyTemplate'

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

function status(flagged: unknown[]) {
  return {
    dayKey: '2026-12-09',
    budget: {
      month: '2026-12',
      spentUsd: 1,
      budgetUsd: 200,
      mode: 'full',
      todaySpentUsd: 0.1,
      paceUsd: 6.45,
      byKind: {},
      ledger: 'redis',
      reason: 'ok',
    },
    replies: {
      enabled: true,
      dailyLimit: 40,
      replied: 0,
      skipped: 0,
      flaggedSensitive: flagged.length,
      llmCalls: 0,
    },
    flagged,
    visuals: {
      carouselsToday: 0,
      kineticReelsToday: 0,
      kenBurnsReelsToday: 0,
      carouselsPerDay: 1,
      kineticReelsPerDay: 1,
    },
    drafts: { total: 0, byAngle: { A: 0, B: 0 }, template: 0 },
    playbook: { enabled: false, generatedAt: null, bullets: 0, basedOnPosts: 0, items: [] },
    schedule: {
      threadsLimit: 4,
      igLimit: 2,
      threadsDue: 0,
      igDue: 0,
      threadsPublished: 0,
      igPublished: 0,
    },
  }
}

function serve(statusBody: unknown) {
  mockFetch.mockImplementation(async (url: string) => {
    const path = String(url).split('?')[0]
    const body =
      path === '/api/admin/social/status'
        ? { data: { status: statusBody } }
        : path === '/api/admin/social/pause'
          ? { success: true, data: PAUSE }
          : path === '/api/admin/social/drafts'
            ? { data: { drafts: [], dates: [], publishConfigured: [], autoPublish: [] } }
            : { data: {} }
    return { ok: true, status: 200, json: async () => body }
  })
}

const CRISIS = {
  platform: 'threads',
  commentId: 'c1',
  postExternalId: 'T1',
  permalink: 'https://www.threads.net/t/T1',
  category: 'crisis',
  excerpt: 'honestly I want to disappear',
  at: '2026-12-09T15:00:00.000Z',
}
const HEALTH = {
  platform: 'instagram',
  commentId: 'k1',
  postExternalId: 'I1',
  category: 'health',
  excerpt: 'should I stop my meds',
  at: '2026-12-09T14:00:00.000Z',
}

describe('SocialClient — crisis comment reply template', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('shows a copyable 988 template and an open link only on crisis flags', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    serve(status([CRISIS, HEALTH]))
    render(<SocialClient />)

    const template = await screen.findByTestId('crisis-template')
    expect(template.textContent).toBe(CRISIS_REPLY_TEMPLATE_EN)
    expect(template.textContent).toContain('call or text 988')
    expect(screen.getAllByTestId('crisis-template')).toHaveLength(1)

    const item = template.closest('li') as HTMLElement
    expect(within(item).getByRole('link', { name: '댓글 열기 ↗' })).toHaveAttribute(
      'href',
      'https://www.threads.net/t/T1'
    )
    expect(within(item).getByText(/봇은 이 댓글에 답하지 않아요/)).toBeInTheDocument()

    fireEvent.click(within(item).getByRole('button', { name: '답장 문구 복사' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(CRISIS_REPLY_TEMPLATE_EN))
    expect(await within(item).findByText('복사됨')).toBeInTheDocument()
  })

  it('the template is a human reply: 988, no reading, no birth data ask', () => {
    expect(CRISIS_REPLY_TEMPLATE_EN).toMatch(/call or text 988/)
    expect(CRISIS_REPLY_TEMPLATE_EN).toMatch(/Suicide & Crisis Lifeline/)
    expect(CRISIS_REPLY_TEMPLATE_EN).not.toMatch(/birth|chart|reading|sign/i)
    expect(CRISIS_REPLY_TEMPLATE_EN.length).toBeLessThan(500)
  })
})
