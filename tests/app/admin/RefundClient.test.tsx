/**
 * 환불 화면 — 결제 전액을 돌려준다. 금액은 Stripe 가 말한 통화로 보인다.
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
  refundAmount: 999,
  originalAmount: 999,
  currency: 'usd',
  stripeRefundId: 're_test_1',
  creditsRevoked: 30,
  alreadyUsedCredits: 0,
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

  it('shows the amount in the currency that was charged, and no fee', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: result }) })
    render(<RefundClient initialPaymentId="pi_test_1" />)
    fireEvent.click(screen.getByRole('button', { name: '환불 처리' }))
    await waitFor(() => expect(screen.getByText('환불 완료')).toBeInTheDocument())
    expect(screen.getAllByText('$9.99')).toHaveLength(2)
    expect(screen.queryByText(/₩|최소 단위/)).toBeNull()
  })

  it('says the whole payment goes back, never minus a fee', () => {
    const { container } = render(<RefundClient />)
    expect(container.textContent).toContain('전액')
    expect(container.textContent).not.toMatch(/3\.5%|₩300|차감/)
  })

  it('explains in plain words that an unconfirmed refund can be pressed again', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: async () => ({ error: { message: 'refund_unconfirmed' } }),
    })
    render(<RefundClient initialPaymentId="pi_test_1" />)
    fireEvent.click(screen.getByRole('button', { name: '환불 처리' }))
    await waitFor(() => expect(screen.getByText(/다시 누르면 이어서 끝냅니다/)).toBeInTheDocument())
  })

  it('names the payment and the force flag in the confirm, and unticks force after submit', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: result }) })
    render(<RefundClient initialPaymentId="pi_test_9" />)
    const force = screen.getByRole('checkbox') as HTMLInputElement
    fireEvent.click(force)
    expect(force.checked).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '환불 처리' }))
    const msg = vi.mocked(window.confirm).mock.calls[0][0] as string
    expect(msg).toContain('pi_test_9')
    expect(msg).toContain('강제 환불')
    await waitFor(() => expect(screen.getByText('환불 완료')).toBeInTheDocument())
    expect(force.checked).toBe(false)
    const body = JSON.parse(mockFetch.mock.calls[0][1].body)
    expect(body).toEqual({ stripePaymentId: 'pi_test_9', force: true })
  })
})
