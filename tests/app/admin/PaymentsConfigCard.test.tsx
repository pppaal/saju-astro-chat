/**
 * 결제 설정 점검 카드 — 버튼을 눌렀을 때만 조회하고, 문제 팩 행을 강조하고, 지갑 상태를
 * 못 읽으면 'Stripe 대시보드에서 확인' 으로 안내한다.
 */
import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import PaymentsConfigCard from '@/app/admin/revenue/PaymentsConfigCard'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const REPORT = {
  checkedAt: '2026-12-10T12:00:00.000Z',
  stripeConfigured: true,
  mode: 'live',
  problems: 2,
  cached: false,
  wallets: { source: 'unknown', configName: null, applePay: null, googlePay: null },
  packs: [
    {
      pack: 'starter',
      credits: 8,
      envVar: 'STRIPE_PRICE_CREDIT_STARTER',
      envSet: false,
      priceRef: null,
      expected: { currency: 'usd', unitAmount: 199 },
      actual: null,
      issues: ['missing_env'],
      ok: false,
    },
    {
      pack: 'mini',
      credits: 12,
      envVar: 'STRIPE_PRICE_CREDIT_MINI',
      envSet: true,
      priceRef: '…00000001',
      expected: { currency: 'usd', unitAmount: 499 },
      actual: { currency: 'krw', unitAmount: 5900, active: true, type: 'one_time' },
      issues: ['currency_mismatch', 'amount_mismatch'],
      ok: false,
    },
    {
      pack: 'plus',
      credits: 70,
      envVar: 'STRIPE_PRICE_CREDIT_PLUS',
      envSet: true,
      priceRef: '…00000003',
      expected: { currency: 'usd', unitAmount: 1999 },
      actual: { currency: 'usd', unitAmount: 1999, active: true, type: 'one_time' },
      issues: [],
      ok: true,
    },
  ],
}

describe('PaymentsConfigCard', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('does not call the API until asked', () => {
    render(<PaymentsConfigCard />)
    expect(mockFetch).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '점검하기' })).toBeInTheDocument()
  })

  it('highlights mismatched packs and points to the dashboard for wallets', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: REPORT }) })
    const { container } = render(<PaymentsConfigCard />)
    fireEvent.click(screen.getByRole('button', { name: '점검하기' }))
    expect(await screen.findByText('확인 필요 2건')).toBeInTheDocument()
    expect(mockFetch).toHaveBeenCalledWith('/api/admin/payments-config', { cache: 'no-store' })

    const rows = container.querySelectorAll('tr[data-pack]')
    const bad = Array.from(rows)
      .filter((r) => r.getAttribute('data-bad') === '1')
      .map((r) => r.getAttribute('data-pack'))
    expect(bad).toEqual(['starter', 'mini'])
    expect(screen.getByText('5,900 KRW')).toBeInTheDocument()
    expect(screen.getByText('4.99 USD')).toBeInTheDocument()
    expect(screen.getByText('설정이 빠져서 이 팩은 살 수 없어요')).toBeInTheDocument()
    expect(
      screen.getByText('달러 가격이 아니에요 · 우리 가격표와 금액이 달라요')
    ).toBeInTheDocument()
    expect(screen.getByText('같아요')).toBeInTheDocument()
    // 설정 이름은 고칠 사람을 위해 접어 둔다.
    expect(screen.getByText('STRIPE_PRICE_CREDIT_STARTER').closest('details')).not.toBeNull()
    expect(screen.getByTestId('wallet-unknown').textContent).toMatch(/Stripe 대시보드/)

    // 두 번째 클릭은 캐시 우회.
    mockFetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: REPORT }) })
    fireEvent.click(screen.getByRole('button', { name: '다시 확인' }))
    await screen.findByText('확인 필요 2건')
    expect(mockFetch).toHaveBeenLastCalledWith('/api/admin/payments-config?refresh=1', {
      cache: 'no-store',
    })
  })

  it('says a failed check is a failed check, and checks again on tap', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ error: { message: 'Internal server error' } }),
    })
    render(<PaymentsConfigCard />)
    fireEvent.click(screen.getByRole('button', { name: '점검하기' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('결제 설정을 불러오지 못했어요.')
    expect(alert).not.toHaveTextContent('Internal server error')

    mockFetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: REPORT }) })
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('확인 필요 2건')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not say that all is well when Stripe could not be asked', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          ...REPORT,
          stripeConfigured: false,
          mode: 'unknown',
          problems: 0,
          packs: [{ ...REPORT.packs[2], actual: null, ok: false }],
        },
      }),
    })
    render(<PaymentsConfigCard />)
    fireEvent.click(screen.getByRole('button', { name: '점검하기' }))
    expect(
      await screen.findByText('Stripe 연결 설정이 빠져 있어서 Stripe 가격은 보지 못했어요')
    ).toBeInTheDocument()
    expect(screen.queryByText('문제 없음')).not.toBeInTheDocument()
    expect(screen.getByText('확인하지 못했어요')).toBeInTheDocument()
  })
})
