/**
 * 지급·환불·결제 복구 화면 — 영문 오류 코드 대신 한국어 안내와 다음 할 일을
 * 보여주고, 원래 코드는 작게 남긴다.
 */
import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { describeAdminError } from '@/app/admin/adminErrorMessages'
import GrantCreditsClient from '@/app/admin/grant-credits/GrantCreditsClient'
import RefundClient from '@/app/admin/refunds/RefundClient'
import ReconcileClient from '@/app/admin/reconcile/ReconcileClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function failWith(message: string, status = 400) {
  mockFetch.mockResolvedValueOnce({
    ok: false,
    status,
    json: async () => ({ success: false, error: { code: 'BAD_REQUEST', message, status } }),
  })
}

describe('describeAdminError', () => {
  it('maps known codes to Korean guidance and keeps the raw code', () => {
    const v = describeAdminError({ error: { message: 'partially_used (used=4/30)' } }, 400)
    expect(v.message).toContain('4/30')
    expect(v.message).toContain('강제 환불')
    expect(v.code).toBe('partially_used (used=4/30)')
    expect(describeAdminError({ error: { message: 'referral_bonus_used' } }).message).toContain(
      '추천 보너스'
    )
    expect(describeAdminError({ error: { message: 'refund_window_expired' } }).message).toContain(
      '7일'
    )
    expect(describeAdminError({ error: { message: 'stripe_refund_failed' } }).message).toContain(
      '되돌렸습니다'
    )
  })

  it('passes unknown or already-Korean messages through and handles empty bodies by status', () => {
    expect(describeAdminError({ error: { message: '점검 실패' } })).toEqual({
      message: '점검 실패',
    })
    expect(describeAdminError({}, 429).message).toContain('잠시 후')
    expect(describeAdminError(null, 500).message).toBe('요청 실패 (HTTP 500)')
  })
})

describe('money action clients show Korean errors', () => {
  beforeEach(() => {
    cleanup()
    mockFetch.mockReset()
    window.confirm = vi.fn(() => true)
  })

  it('grant: user_not_found', async () => {
    render(<GrantCreditsClient initialUserId="user07@example.test" />)
    failWith('user_not_found', 404)
    fireEvent.click(screen.getByRole('button', { name: '크레딧 지급' }))
    await waitFor(() => expect(screen.getByText(/유저를 찾지 못했습니다/)).toBeInTheDocument())
    expect(screen.getByText('user_not_found')).toBeInTheDocument()
  })

  it('refund: partially used pack points to the force option', async () => {
    render(<RefundClient initialPaymentId="pi_test_1" />)
    failWith('partially_used (used=4/30)')
    fireEvent.click(screen.getByRole('button', { name: '환불 처리' }))
    await waitFor(() => expect(screen.getByText(/이미 4\/30 크레딧을 쓴 팩/)).toBeInTheDocument())
  })

  it('reconcile: stripe_not_configured', async () => {
    render(<ReconcileClient initialQuery="pi_test_2" />)
    failWith('stripe_not_configured', 500)
    fireEvent.click(screen.getByRole('button', { name: '점검 (확인만)' }))
    await waitFor(() => expect(screen.getByText(/Stripe 키가 설정되지 않아/)).toBeInTheDocument())
  })
})

describe('grant memo helper text', () => {
  it('says the memo is stored in the audit log, not hidden from every screen', () => {
    cleanup()
    render(<GrantCreditsClient />)
    expect(screen.getByText(/감사 로그\(\/admin\/audit\)에 저장/)).toBeInTheDocument()
    expect(screen.queryByText(/화면이나 사용자에겐 안 보임/)).toBeNull()
  })
})
