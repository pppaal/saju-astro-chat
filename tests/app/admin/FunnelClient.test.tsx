import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import FunnelClient from '@/app/admin/funnel/FunnelClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function answer(body: unknown, status = 200) {
  return { ok: status < 300, status, json: async () => body }
}

const step = (key: string, label: string, count: number, fromPrev: number, fromStart: number) => ({
  key,
  label,
  count,
  fromPrev,
  fromStart,
})
const DATA = {
  rangeDays: 30,
  steps: [
    step('signup', '가입', 120, 100, 100),
    step('reading', '첫 리딩', 60, 50, 50),
    step('purchase', '첫 결제', 6, 10, 5),
  ],
  retention: { returned: 30, rate: 27, eligible: 110, pending: 10 },
}
const NOBODY = {
  rangeDays: 30,
  steps: [
    step('signup', '가입', 0, 0, 0),
    step('reading', '첫 리딩', 0, 0, 0),
    step('purchase', '첫 결제', 0, 0, 0),
  ],
  retention: { returned: 0, rate: 0, eligible: 0, pending: 0 },
}

describe('FunnelClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('shows every step from sign-up to the first payment, and who came back', async () => {
    mockFetch.mockResolvedValueOnce(answer({ data: DATA }))
    render(<FunnelClient />)
    expect(screen.getByRole('status')).toHaveTextContent('불러오는 중…')
    expect(await screen.findByText('1. 가입')).toBeInTheDocument()
    expect(screen.getByText('3. 첫 결제')).toBeInTheDocument()
    expect(screen.getByText('6명')).toBeInTheDocument()
    expect(screen.getByText(/하루가 지난 110명 가운데 27%예요/)).toBeInTheDocument()
    expect(screen.getByText(/하루가 안 된 10명은 아직 세지 않았어요/)).toBeInTheDocument()
  })

  it('gives no rate of returning people before anyone had a day to return', async () => {
    mockFetch.mockResolvedValueOnce(
      answer({ data: { ...DATA, retention: { returned: 0, rate: 0, eligible: 0, pending: 120 } } })
    )
    render(<FunnelClient />)
    expect(await screen.findByText(/아직 비율이 없어요/)).toBeInTheDocument()
    expect(screen.queryByText(/가운데 0%/)).not.toBeInTheDocument()
  })

  it('says that nobody signed up instead of bars of zero', async () => {
    mockFetch.mockResolvedValueOnce(answer({ data: NOBODY }))
    render(<FunnelClient />)
    expect(await screen.findByText('이 기간에는 가입한 사람이 없어요.')).toBeInTheDocument()
    expect(screen.queryByText('0명')).not.toBeInTheDocument()
  })

  it('says a failed load is a failed load, and loads again on tap', async () => {
    mockFetch.mockResolvedValueOnce(answer({ error: { message: 'Internal server error' } }, 500))
    render(<FunnelClient />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('가입 뒤의 기록을 불러오지 못했어요.')
    expect(alert).not.toHaveTextContent('Internal server error')
    expect(screen.queryByText(/가입한 사람이 없어요/)).not.toBeInTheDocument()

    mockFetch.mockResolvedValueOnce(answer({ data: DATA }))
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('1. 가입')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
