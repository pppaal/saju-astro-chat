/**
 * 웹훅 모니터 — 확인 필요(결제했는데 크레딧 미지급 후보·분쟁·선도착 환불),
 * 처리 대상 기준 성공률, 실패 상태(실패/중단됨)와 결제 복구 링크를 보여준다.
 */
import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import WebhooksClient from '@/app/admin/webhooks/WebhooksClient'
import ReconcileClient from '@/app/admin/reconcile/ReconcileClient'

vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const payload = {
  rangeDays: 7,
  total: 40,
  failed: 3,
  successRate: 92.5,
  handledTotal: 38,
  handledFailed: 3,
  handledSuccessRate: 92.1,
  ignored: 2,
  disputes: 1,
  retriedOk: 5,
  attention: {
    paidNoCredit: 1,
    paidNoCreditUnverified: 1,
    paidNoCreditResolved: 2,
    pendingRevocations: [
      {
        paymentIntentId: 'pi_test_pending',
        refundAmountMinor: 999,
        currency: 'usd',
        createdAt: '2026-12-09T01:00:00.000Z',
      },
    ],
  },
  byType: [
    { type: 'charge.dispute.created', total: 1, failed: 0, handled: false, dispute: true },
    { type: 'checkout.session.completed', total: 36, failed: 1, handled: true, dispute: false },
    { type: 'customer.created', total: 1, failed: 0, handled: false, dispute: false },
  ],
  recentFailures: [
    {
      id: 'f1',
      eventId: 'evt_checkout_fail',
      type: 'checkout.session.completed',
      processedAt: '2026-12-09T00:00:00.000Z',
      errorMsg: "P1001: Can't reach database server",
      status: 'failed',
      reason: 'DB 연결 실패 — 일시 장애. Stripe 재시도로 복구될 수 있음',
      needsReconcile: true,
    },
    {
      id: 'f2',
      eventId: 'evt_refund_stuck',
      type: 'charge.refunded',
      processedAt: '2026-12-08T00:00:00.000Z',
      errorMsg: null,
      status: 'stuck',
      reason: null,
      needsReconcile: false,
    },
  ],
}

describe('WebhooksClient', () => {
  beforeEach(() => {
    cleanup()
    mockFetch.mockReset()
    mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: payload }) })
  })

  it('shows the needs-attention box with reconcile links and the dispute warning', async () => {
    render(<WebhooksClient />)
    await waitFor(() => expect(screen.getByText('확인 필요')).toBeInTheDocument())
    const candidates = screen.getByText(/결제 완료 웹훅 실패 · 확인 필요 후보 1건/)
    // 결제 ID 기록 전 실패는 이미 복구됐을 수 있다고 알리고, 복구된 건은 뺐다고 말한다.
    expect(candidates.textContent).toContain('이미 복구된 건이 섞여 있을 수 있음')
    expect(candidates.textContent).toContain('그 뒤 크레딧이 들어간 2건은 뺐습니다')
    expect(screen.getByText(/분쟁\(차지백\) 이벤트 1건/)).toBeInTheDocument()
    const pending = screen.getByText('pi_test_pending').closest('a')
    expect(pending?.getAttribute('href')).toBe('/admin/reconcile?q=pi_test_pending')
    expect(screen.getByText(/\$9\.99/)).toBeInTheDocument()
  })

  it('uses the handled-type success rate and labels ignored and dispute types', async () => {
    render(<WebhooksClient />)
    await waitFor(() => expect(screen.getByText('92.1%')).toBeInTheDocument())
    expect(screen.getByText(/처리 안 하는 타입 2건 포함/)).toBeInTheDocument()
    expect(screen.getByText('분쟁 · 직접 대응')).toBeInTheDocument()
    expect(screen.getByText('처리 안 함(무시)')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument() // 재시도 후 성공
  })

  it('labels failure status, explains the error and links to reconcile and Stripe', async () => {
    render(<WebhooksClient />)
    await waitFor(() => expect(screen.getByText('중단됨')).toBeInTheDocument())
    expect(screen.getByText(/DB 연결 실패 — 일시 장애/)).toBeInTheDocument()
    expect(screen.getByText(/오류 기록 없이 멈춤/)).toBeInTheDocument()
    expect(screen.getByText('결제 복구에서 점검 →').closest('a')?.getAttribute('href')).toBe(
      '/admin/reconcile'
    )
    expect(screen.getByText('evt_checkout_fail').closest('a')?.getAttribute('href')).toBe(
      'https://dashboard.stripe.com/events/evt_checkout_fail'
    )
  })

  it('reconcile page prefills the query passed from the attention link', () => {
    render(<ReconcileClient initialQuery="pi_test_pending" />)
    expect(screen.getByDisplayValue('pi_test_pending')).toBeInTheDocument()
  })
})
