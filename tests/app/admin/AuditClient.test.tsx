import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AuditClient from '@/app/admin/audit/AuditClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function fetchOnce(body: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })
}

const AUDIT = {
  rangeDays: 30,
  totalLogs: 2,
  actionBreakdown: [
    { action: 'grant_credits', count: 5 },
    { action: 'refund', count: 1 },
  ],
  recentLogs: [
    {
      id: 'l1',
      createdAt: '2026-06-20T00:00:00.000Z',
      adminEmail: 'admin@x.com',
      action: 'grant_credits',
      targetType: 'user',
      targetId: 'u1',
      metadata: { amount: 40, source: 'bonus', targetEmail: 'u@x.com' },
      success: true,
      errorMessage: null,
    },
    {
      id: 'l2',
      createdAt: '2026-06-21T00:00:00.000Z',
      adminEmail: 'admin@x.com',
      action: 'refund',
      targetType: 'purchase',
      targetId: 'p1',
      metadata: { refundAmount: 50000, rejectionReason: 'bad' },
      success: false,
      errorMessage: 'failed badly',
    },
  ],
}

describe('AuditClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('shows loading then renders audit log table and breakdown', async () => {
    fetchOnce({ data: AUDIT })
    render(<AuditClient />)

    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()

    await waitFor(() => expect(screen.getByText('액션별 건수')).toBeInTheDocument())
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/admin/audit-log?days=30',
      expect.objectContaining({ cache: 'no-store' })
    )
    // Rows rendered with admin + action + success/fail badges.
    expect(screen.getAllByText('admin@x.com')).toHaveLength(2)
    expect(screen.getByText('성공')).toBeInTheDocument()
    expect(screen.getByText('실패')).toBeInTheDocument()
    // summarizeMeta output present.
    expect(screen.getByText(/\+40/)).toBeInTheDocument()
    expect(screen.getByText(/거부: bad/)).toBeInTheDocument()
  })

  it('labels actions in Korean, shows refunds without a won sign and names the buyer', async () => {
    fetchOnce({
      data: {
        rangeDays: 30,
        totalLogs: 3,
        actionBreakdown: [
          { action: 'refund_credit_pack', count: 1 },
          { action: 'reconcile_purchase', count: 1 },
        ],
        recentLogs: [
          {
            id: 'r1',
            createdAt: '2026-06-21T00:00:00.000Z',
            adminEmail: 'owner@example.test',
            action: 'refund_credit_pack',
            targetType: 'bonus_credit_purchase',
            targetId: 'pi_seed_0131',
            metadata: {
              originalAmount: 999,
              refundAmount: 940,
              feeWithheld: 59,
              creditsRevoked: 26,
            },
            success: true,
            errorMessage: null,
            target: { userId: 'u35', userEmail: 'user35@example.test', packCredits: 30 },
          },
          {
            id: 'c1',
            createdAt: '2026-06-20T00:00:00.000Z',
            adminEmail: 'owner@example.test',
            action: 'reconcile_purchase',
            targetType: 'bonus_credit_purchase',
            targetId: 'pi_seed_0135',
            metadata: { userId: 'u81', pack: 'standard', credits: 30, sessionId: 'cs_1' },
            success: true,
            errorMessage: null,
            target: null,
          },
          {
            id: 'g1',
            createdAt: '2026-06-19T00:00:00.000Z',
            adminEmail: 'owner@example.test',
            action: 'grant_credits',
            targetType: 'user',
            targetId: 'u07',
            metadata: { amount: 10, source: 'gift' },
            success: false,
            errorMessage: 'db timeout',
          },
        ],
      },
    })
    render(<AuditClient />)
    await waitFor(() => expect(screen.getByText('최근 기록')).toBeInTheDocument())

    expect(screen.getAllByText('팩 환불').length).toBeGreaterThan(0)
    expect(screen.getAllByText('결제 복구').length).toBeGreaterThan(0)
    expect(screen.getByText('크레딧 지급')).toBeInTheDocument()
    // 통화 미기록 → 원화로 단정하지 않는다
    expect(screen.queryByText(/940원/)).not.toBeInTheDocument()
    expect(
      screen.getByText(
        /30크레딧 팩 · 환불 940 \(최소 단위\) \/ 결제 999 \(최소 단위\) · 회수 26크레딧 · user35@example.test/
      )
    ).toBeInTheDocument()
    // 복구 행: 팩·크레딧
    expect(screen.getByText(/standard 팩 · \+30/)).toBeInTheDocument()
    expect(screen.getByText('pi_seed_0131')).toBeInTheDocument()
    // 유저 링크
    const links = screen
      .getAllByRole('link', { name: '유저 보기' })
      .map((a) => a.getAttribute('href'))
    expect(links).toEqual(['/admin/users?q=u35', '/admin/users?q=u81', '/admin/users?q=u07'])
    // 실패 사유가 툴팁이 아니라 글자로 보인다
    expect(screen.getByText('db timeout')).toBeInTheDocument()
  })

  it('shows a phone alert as its sentence and says when no phone got it', async () => {
    const alert = (id: string, success: boolean, errorMessage: string | null) => ({
      id,
      createdAt: '2026-06-21T00:00:00.000Z',
      adminEmail: 'DestinyPal',
      action: 'admin_alert',
      targetType: 'phone_alert',
      targetId: 'paid_no_credit',
      metadata: { cases: ['pi_1'] },
      success,
      errorMessage,
    })
    fetchOnce({
      data: {
        rangeDays: 30,
        totalLogs: 2,
        actionBreakdown: [{ action: 'admin_alert', count: 2 }],
        recentLogs: [alert('a1', true, null), alert('a2', false, '알림을 받을 기기가 없어요.')],
      },
    })
    render(<AuditClient />)
    await waitFor(() =>
      expect(screen.getAllByText(/돈을 냈는데 크레딧을 못 받은 손님이 있어요/)).toHaveLength(2)
    )
    expect(screen.getAllByText('폰 알림')).toHaveLength(3)
    expect(screen.getByText('알림을 받을 기기가 없어요.')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '화면 열기' })[0]).toHaveAttribute(
      'href',
      '/admin/reconcile?q=pi_1'
    )
  })

  it('gives every payment of one alert its own link, because the repair page takes one', async () => {
    fetchOnce({
      data: {
        rangeDays: 30,
        totalLogs: 1,
        actionBreakdown: [],
        recentLogs: [
          {
            id: 'a1',
            createdAt: '2026-06-21T00:00:00.000Z',
            adminEmail: 'DestinyPal',
            action: 'admin_alert',
            targetType: 'phone_alert',
            targetId: 'paid_no_credit',
            metadata: { cases: ['pi_1', 'pi_2', 'pi_3'] },
            success: true,
            errorMessage: null,
          },
        ],
      },
    })
    render(<AuditClient />)
    await waitFor(() => expect(screen.getByText(/여러 건 있어요/)).toBeInTheDocument())
    expect(
      screen.getAllByRole('link', { name: /^결제 \d 열기$/ }).map((a) => a.getAttribute('href'))
    ).toEqual(['pi_1', 'pi_2', 'pi_3'].map((id) => `/admin/reconcile?q=${id}`))
  })

  it('renders empty state when no logs', async () => {
    fetchOnce({ data: { rangeDays: 30, totalLogs: 0, actionBreakdown: [], recentLogs: [] } })
    render(<AuditClient />)

    await waitFor(() => expect(screen.getByText('기록 없음')).toBeInTheDocument())
  })

  it('renders an error banner on failure', async () => {
    fetchOnce({ error: { message: '감사로그 실패' } }, 500)
    render(<AuditClient />)

    await waitFor(() => expect(screen.getByText('감사로그 실패')).toBeInTheDocument())
  })

  it('renders an error banner when fetch rejects', async () => {
    mockFetch.mockRejectedValueOnce(new Error('audit boom'))
    render(<AuditClient />)

    await waitFor(() => expect(screen.getByText('audit boom')).toBeInTheDocument())
  })

  it('re-fetches with a new range when a range button is clicked', async () => {
    fetchOnce({ data: AUDIT })
    render(<AuditClient />)
    await waitFor(() => expect(screen.getByText('액션별 건수')).toBeInTheDocument())

    fetchOnce({ data: AUDIT })
    fireEvent.click(screen.getByRole('button', { name: '90일' }))

    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/admin/audit-log?days=90',
        expect.objectContaining({ cache: 'no-store' })
      )
    )
  })

  it('re-fetches on refresh', async () => {
    fetchOnce({ data: AUDIT })
    render(<AuditClient />)
    await waitFor(() => expect(screen.getByText('액션별 건수')).toBeInTheDocument())

    fetchOnce({ data: AUDIT })
    fireEvent.click(screen.getByRole('button', { name: '새로고침' }))

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2))
  })
})
