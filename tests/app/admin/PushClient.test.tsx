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

  it('says a failed load is a failed load, and loads again on tap', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ success: false, error: { code: 'DATABASE_ERROR' } }),
    })
    render(<PushClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent('알림 상태를 불러오지 못했어요.')
    expect(screen.getByRole('alert')).not.toHaveTextContent(/DATABASE_ERROR|500/)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    fetchJson(diag())
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('④ 마지막 자동 발송')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says what is missing in plain words and folds the setting names', async () => {
    fetchJson(diag({ vapidConfigured: false, mine: [] }))
    render(<PushClient />)
    expect(await screen.findByText(/설정이 빠져 있어서 알림을 보낼 수 없어요/)).toBeInTheDocument()
    expect(screen.getByText(/알림을 켠 곳이 없어요/)).toBeInTheDocument()
    const names = screen.getByText(/VAPID_PUBLIC_KEY/)
    expect(names.closest('details')).not.toHaveAttribute('open')
    expect(screen.getByRole('button', { name: '나에게 테스트 발송' })).toBeDisabled()
  })

  describe('test notice', () => {
    /** GET 은 상태, POST 는 테스트 발송. */
    function withTestAnswer(post: { status?: number; body: unknown }) {
      mockFetch.mockImplementation(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? {
              ok: (post.status ?? 200) < 300,
              status: post.status ?? 200,
              json: async () => post.body,
            }
          : { ok: true, status: 200, json: async () => diag() }
      )
    }
    const send = async () =>
      fireEvent.click(await screen.findByRole('button', { name: '나에게 테스트 발송' }))

    it('says how many it reached', async () => {
      withTestAnswer({ body: { data: { summary: { sent: 2, failed: 0, pruned: 1 } } } })
      render(<PushClient />)
      await send()
      const said = await screen.findByText(/테스트 알림을 2곳에 보냈어요/)
      expect(said).toHaveTextContent('1곳에는 보내지 못했어요')
    })

    it('does not say "sent" when it reached nobody', async () => {
      withTestAnswer({ body: { data: { summary: { sent: 0, failed: 1, pruned: 0 } } } })
      render(<PushClient />)
      await send()
      expect(await screen.findByText(/테스트 알림을 보내지 못했어요/)).toBeInTheDocument()
      expect(screen.queryByText(/곳에 보냈어요/)).not.toBeInTheDocument()
    })

    it('says why it failed without the code', async () => {
      withTestAnswer({ status: 409, body: { error: { message: 'no_subscription' } } })
      render(<PushClient />)
      await send()
      const said = await screen.findByText(/알림을 받는 기기가 없어요/)
      expect(said).not.toHaveTextContent('no_subscription')
    })
  })

  it('defaults to English when the account has no subscription yet', async () => {
    fetchJson(diag({ mine: [] }))
    render(<PushClient />)
    fireEvent.click(await screen.findByRole('button', { name: '이 브라우저에서 알림 켜기' }))
    await waitFor(() => expect(subscribeToDailyFortunePush).toHaveBeenCalledWith('en'))
  })
})
