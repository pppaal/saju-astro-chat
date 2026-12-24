/**
 * 상세 지표 화면 — 카드는 원장 기준 소비 크레딧을 보여주고(세션 수 ≠ 크레딧),
 * '매출'이라고 부르지 않으며, 타로 질문 원문을 보여주지 않는다.
 */
import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'
import ServicesClient from '@/app/admin/dashboard/ServicesClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const usage = {
  rangeDays: 30,
  services: [
    { service: '상담:destiny', count: 166 },
    { service: '타로', count: 113 },
    { service: '상담:compat', count: 40 },
  ],
  creditsByService: {
    saju: { consumed: 1812, refunded: 7, net: 1805 },
    compat: { consumed: 345, refunded: 3, net: 342 },
    tarot: { consumed: 176, refunded: 3, net: 173 },
    other: { consumed: 0, refunded: 0, net: 0 },
  },
  daily: [],
  hourly: [],
  tarotSpreads: [{ spreadId: 'three-card', title: 'Three Card', count: 48 }],
}

describe('ServicesClient', () => {
  beforeEach(() => {
    cleanup()
    mockFetch.mockReset()
    mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: usage }) })
  })

  it('shows ledger credits per service, with session counts as a separate line', async () => {
    render(<ServicesClient />)
    await waitFor(() => expect(screen.getByText('1,805')).toBeInTheDocument())
    expect(screen.getByText('342')).toBeInTheDocument()
    expect(screen.getByText('173')).toBeInTheDocument()
    expect(screen.getByText(/세션 166건/)).toBeInTheDocument()
    expect(screen.getByText(/리딩 113건/)).toBeInTheDocument()
    // 크레딧 점유율은 크레딧 기준: 1805 / 2320 ≈ 78%
    expect(screen.getByText(/크레딧 점유율 78%/)).toBeInTheDocument()
  })

  it('does not call consumed credits revenue and does not claim 1 item = 1 credit', async () => {
    render(<ServicesClient />)
    await waitFor(() => expect(screen.getByText('1,805')).toBeInTheDocument())
    expect(screen.queryByText(/이용량 · 매출/)).toBeNull()
    expect(screen.queryByText(/이용 건수 = 소비 크레딧/)).toBeNull()
  })

  it('lists tarot spreads, not raw customer questions', async () => {
    render(<ServicesClient />)
    await waitFor(() => expect(screen.getByText('Three Card')).toBeInTheDocument())
    expect(screen.queryByText('인기 타로 질문')).toBeNull()
    expect(screen.queryByText('인기 상담 주제')).toBeNull()
  })

  it('says that nobody used a service instead of a page of zeros', async () => {
    const none = { consumed: 0, refunded: 0, net: 0 }
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          ...usage,
          services: [{ service: '타로', count: 0 }],
          creditsByService: { saju: none, compat: none, tarot: none, other: none },
          tarotSpreads: [],
        },
      }),
    })
    render(<ServicesClient />)
    expect(await screen.findByText('이 기간에는 아직 이용 기록이 없어요.')).toBeInTheDocument()
    expect(screen.queryByText(/크레딧 점유율/)).not.toBeInTheDocument()
  })

  it('says a failed load is a failed load without the database text, and loads again', async () => {
    const raw = 'Invalid `prisma.reading.groupBy()` invocation: P1001'
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ success: false, error: { message: raw } }),
    })
    const { container } = render(<ServicesClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent('이용 기록을 불러오지 못했어요.')
    expect(container.textContent).not.toContain('prisma')
    expect(screen.queryByText(/아직 이용 기록이 없어요/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    await waitFor(() => expect(screen.getByText('1,805')).toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
