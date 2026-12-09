/**
 * 환불 화면 — 결과 금액은 Stripe 최소 단위라 통화를 모르면 ₩ 를 붙이지 않는다.
 * 강제 환불 체크는 한 번 제출하면 풀린다(다음 환불에 실수로 남지 않게).
 */
import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import RefundClient from '@/app/admin/refunds/RefundClient'
import { formatStripeAmount } from '@/app/admin/stripeAmount'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const result = {
  success: true,
  refundedKrw: 940,
  feeWithheld: 59,
  originalAmount: 999,
  stripeRefundId: 're_test_1',
  creditsRevoked: 30,
  alreadyUsedCredits: 0,
  feeSource: 'formula',
}

describe('RefundClient', () => {
  beforeEach(() => {
    cleanup()
    mockFetch.mockReset()
    window.confirm = vi.fn(() => true)
  })

  it('formats Stripe minor units by currency and never assumes won', () => {
    expect(formatStripeAmount(999, 'usd')).toBe('$9.99')
    expect(formatStripeAmount(12900, 'krw')).toBe('₩12,900')
    expect(formatStripeAmount(999)).toBe('999 (최소 단위)')
  })

  it('does not print a won sign on the refund result when the currency is unknown', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: result }) })
    render(<RefundClient initialPaymentId="pi_test_1" />)
    fireEvent.click(screen.getByRole('button', { name: '환불 처리' }))
    await waitFor(() => expect(screen.getByText('환불 완료')).toBeInTheDocument())
    expect(screen.getByText('999 (최소 단위)')).toBeInTheDocument()
    expect(screen.getByText('940 (최소 단위)')).toBeInTheDocument()
    expect(screen.queryByText(/₩999|₩940/)).toBeNull()
    expect(screen.getByText(/USD 면 센트/)).toBeInTheDocument()
  })

  it('uses the currency when the API provides one', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ data: { ...result, currency: 'usd' } }),
    })
    render(<RefundClient initialPaymentId="pi_test_1" />)
    fireEvent.click(screen.getByRole('button', { name: '환불 처리' }))
    await waitFor(() => expect(screen.getByText('$9.40')).toBeInTheDocument())
    expect(screen.getByText('$9.99')).toBeInTheDocument()
  })
})
