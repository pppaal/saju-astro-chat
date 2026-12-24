/**
 * 웹훅 모니터 — 확인 필요(결제했는데 크레딧 미지급 후보·분쟁·선도착 환불),
 * 처리 대상 기준 성공률, 실패 상태(실패/중단됨)와 결제 복구 링크를 보여준다.
 */
import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent, within } from '@testing-library/react'
import WebhooksClient from '@/app/admin/webhooks/WebhooksClient'
import ReconcileClient from '@/app/admin/reconcile/ReconcileClient'
import { explainWebhookError } from '@/lib/admin/stripeEvents'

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
      reason: explainWebhookError("P1001: Can't reach database server"),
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
    const candidates = screen.getByText(/고객이 결제했는데 크레딧이 안 들어갔을 수 있는 알림이 1건/)
    // 무엇을 하면 되는지: 화면에 정말 있는 것(알림 번호, 결제 점검·복구)만 가리킨다.
    expect(candidates.textContent).toContain('알림 번호를 누르면')
    expect(screen.getByRole('columnheader', { name: '알림 번호' })).toBeInTheDocument()
    expect(within(candidates).getByRole('link', { name: '결제 점검·복구' })).toHaveAttribute(
      'href',
      '/admin/reconcile'
    )
    // 결제 ID 기록 전 실패는 이미 복구됐을 수 있다고 알리고, 복구된 건은 뺐다고 말한다.
    expect(candidates.textContent).toContain('1건은 결제 ID가 남아 있지 않아서')
    expect(candidates.textContent).toContain('크레딧이 들어간 2건은 세지 않았어요')
    expect(screen.getByText(/돈을 돌려 달라고 한 일\(분쟁\)의 알림이 1건/)).toBeInTheDocument()
    const pending = screen.getByText('pi_test_pending').closest('a')
    expect(pending?.getAttribute('href')).toBe('/admin/reconcile?q=pi_test_pending')
    expect(screen.getByText(/\$9\.99/)).toBeInTheDocument()
  })

  it('uses the handled-type success rate and labels ignored and dispute types', async () => {
    render(<WebhooksClient />)
    await waitFor(() => expect(screen.getByText('92.1%')).toBeInTheDocument())
    expect(screen.getByText(/쓰지 않는 알림 2건 포함/)).toBeInTheDocument()
    expect(screen.getByText('분쟁 · 직접 대응')).toBeInTheDocument()
    expect(screen.getByText('쓰지 않는 알림')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument() // 재시도 후 성공
  })

  it('labels failure status, explains the error and links to reconcile and Stripe', async () => {
    render(<WebhooksClient />)
    await waitFor(() => expect(screen.getByText('중단됨')).toBeInTheDocument())
    expect(screen.getByText(/저장하는 곳과 잠깐 연결되지 않았어요/)).toBeInTheDocument()
    expect(screen.queryByText(/DB/)).not.toBeInTheDocument()
    expect(screen.getByText(/처리하다가 멈췄어요/)).toBeInTheDocument()
    expect(screen.getByText('결제 복구에서 점검 →').closest('a')?.getAttribute('href')).toBe(
      '/admin/reconcile'
    )
    expect(screen.getByText('evt_checkout_fail').closest('a')?.getAttribute('href')).toBe(
      'https://dashboard.stripe.com/events/evt_checkout_fail'
    )
  })

  it('names the kinds in Korean and keeps the original English text folded', async () => {
    render(<WebhooksClient />)
    await waitFor(() => expect(screen.getByText('분쟁 시작')).toBeInTheDocument())
    expect(screen.getAllByText('결제 완료')).toHaveLength(2) // 종류 표 + 실패 표
    expect(screen.getByText('환불')).toBeInTheDocument()
    expect(screen.queryByText('checkout.session.completed')).not.toBeInTheDocument()

    const raw = screen.getByText("P1001: Can't reach database server")
    const fold = raw.closest('details')
    expect(fold).not.toBeNull()
    expect(fold).not.toHaveAttribute('open')
    expect(within(fold as HTMLElement).getByText('고칠 때 필요한 원래 글')).toBeInTheDocument()
  })

  it('reconcile page prefills the query passed from the attention link', () => {
    render(<ReconcileClient initialQuery="pi_test_pending" />)
    expect(screen.getByDisplayValue('pi_test_pending')).toBeInTheDocument()
  })
})

describe('WebhooksClient — no success rate without notices', () => {
  const NOTHING = {
    ...payload,
    total: 0,
    failed: 0,
    successRate: null,
    handledTotal: 0,
    handledFailed: 0,
    handledSuccessRate: null,
    ignored: 0,
    disputes: 0,
    retriedOk: 0,
    attention: {
      paidNoCredit: 0,
      paidNoCreditUnverified: 0,
      paidNoCreditResolved: 0,
      pendingRevocations: [],
    },
    byType: [],
    recentFailures: [],
  }
  const answer = (data: unknown) =>
    mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ data }) })

  beforeEach(() => {
    cleanup()
    mockFetch.mockReset()
  })

  it('says that no payment notice has come yet, with no rate and nothing green', async () => {
    answer(NOTHING)
    const { container } = render(<WebhooksClient />)
    await waitFor(() => expect(screen.getByText('아직 결제 알림이 없어요.')).toBeInTheDocument())
    expect(container.textContent).not.toContain('%')
    expect(screen.queryByText('성공률')).not.toBeInTheDocument()
    expect(screen.queryByText('실패한 결제 알림이 없어요.')).not.toBeInTheDocument()
    expect(container.querySelector('[class*="emerald"]')).toBeNull()
    expect(screen.getByRole('link', { name: '결제 점검·복구' })).toHaveAttribute(
      'href',
      '/admin/reconcile'
    )
  })

  it('does not show "100%" even if the answer still says 100 with no notice', async () => {
    answer({ ...NOTHING, successRate: 100, handledSuccessRate: 100 })
    const { container } = render(<WebhooksClient />)
    await waitFor(() => expect(screen.getByText('아직 결제 알림이 없어요.')).toBeInTheDocument())
    expect(container.textContent).not.toContain('100%')
  })

  it('keeps what needs attention on screen when no notice came in the range', async () => {
    answer({ ...NOTHING, attention: payload.attention })
    render(<WebhooksClient />)
    await waitFor(() => expect(screen.getByText('확인 필요')).toBeInTheDocument())
    expect(screen.getByText('pi_test_pending')).toBeInTheDocument()
    expect(screen.getByText('아직 결제 알림이 없어요.')).toBeInTheDocument()
  })

  it('has no rate when only kinds arrived that the site does not handle', async () => {
    answer({
      ...NOTHING,
      total: 3,
      successRate: 100,
      ignored: 3,
      byType: [{ type: 'customer.created', total: 3, failed: 0, handled: false, dispute: false }],
    })
    const { container } = render(<WebhooksClient />)
    await waitFor(() => expect(screen.getByText('성공률')).toBeInTheDocument())
    expect(
      screen.getByText(/아직 없어요\. 결제나 환불 알림이 와야 셀 수 있어요/)
    ).toBeInTheDocument()
    expect(container.textContent).not.toContain('%')
  })

  it('says a failed load is a failed load, and loads again on tap', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ success: false, error: { message: 'Internal server error' } }),
    })
    const { container } = render(<WebhooksClient />)
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect(screen.getByRole('alert')).toHaveTextContent('결제 알림을 불러오지 못했어요.')
    expect(container.textContent).not.toContain('Internal server error')
    expect(screen.queryByText('아직 결제 알림이 없어요.')).not.toBeInTheDocument()
    expect(screen.queryByText('불러오는 중…')).not.toBeInTheDocument()

    answer(payload)
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    await waitFor(() => expect(screen.getByText('92.1%')).toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
