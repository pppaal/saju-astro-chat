import React from 'react'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

vi.mock('@/lib/push/subscribe', () => ({
  subscribeToDailyFortunePush: vi.fn(async () => ({ status: 'subscribed' })),
}))

import PushClient from '@/app/admin/push/PushClient'
import { subscribeToDailyFortunePush } from '@/lib/push/subscribe'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function diag(over: Record<string, unknown> = {}) {
  return {
    data: {
      vapidConfigured: true,
      cronSecretSet: true,
      subscriptions: { total: 29, active: 29, failing: 3 },
      delivery: { lastSentAt: '2026-12-08T22:01:30.000Z', sentLast24h: 26 },
      mine: [
        {
          id: 's1',
          locale: 'en',
          lastSentAt: null,
          failCount: 0,
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      ...over,
    },
  }
}

function fetchJson(body: unknown) {
  mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => body })
}

describe('PushClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    vi.mocked(subscribeToDailyFortunePush).mockClear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the last automatic send and failing subscriptions', async () => {
    fetchJson(diag())
    render(<PushClient />)
    expect(await screen.findByText('④ 마지막 자동 발송')).toBeInTheDocument()
    expect(screen.getByText(/최근 24시간 26개 구독에 발송됨/)).toBeInTheDocument()
    expect(screen.getByText(/최근 발송 실패 중 3개/)).toBeInTheDocument()
    expect(screen.getByText('② 이 계정의 구독 (모든 기기)')).toBeInTheDocument()
  })

  it('flags a stale last send (over 26 hours ago)', async () => {
    fetchJson(diag({ delivery: { lastSentAt: '2026-12-07T22:00:00.000Z', sentLast24h: 0 } }))
    render(<PushClient />)
    const label = await screen.findByText('④ 마지막 자동 발송')
    const row = label.closest('div')!.parentElement!
    expect(row).toHaveTextContent('확인 필요')
  })

  it('keeps the existing subscription language when turning push on', async () => {
    fetchJson(diag())
    render(<PushClient />)
    fireEvent.click(await screen.findByRole('button', { name: '이 브라우저에서 알림 켜기' }))
    await waitFor(() => expect(subscribeToDailyFortunePush).toHaveBeenCalledWith('en'))
  })

  it('defaults to English when the account has no subscription yet', async () => {
    fetchJson(diag({ mine: [] }))
    render(<PushClient />)
    fireEvent.click(await screen.findByRole('button', { name: '이 브라우저에서 알림 켜기' }))
    await waitFor(() => expect(subscribeToDailyFortunePush).toHaveBeenCalledWith('en'))
  })
})
