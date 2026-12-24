import { readFileSync } from 'node:fs'
import path from 'node:path'
import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AuditClient from '@/app/admin/audit/AuditClient'
import { auditFailure, type AuditLog } from '@/app/admin/audit/auditDetails'
import { AUDIT_ACTION_LABELS } from '@/lib/admin/auditActions'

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

const log = (over: Record<string, unknown>) => ({
  createdAt: '2026-12-23T00:00:00.000Z',
  adminEmail: 'owner@example.test',
  targetType: 'social_draft',
  targetId: null,
  metadata: {},
  success: true,
  errorMessage: null,
  target: null,
  ...over,
})

describe('AuditClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('shows loading then renders audit log table and breakdown', async () => {
    fetchOnce({ data: AUDIT })
    render(<AuditClient />)

    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()

    await waitFor(() => expect(screen.getByText('무엇을 몇 번 했는지')).toBeInTheDocument())
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/admin/audit-log?days=30',
      expect.objectContaining({ cache: 'no-store' })
    )
    // Rows rendered with admin + action + success/fail badges.
    expect(screen.getAllByText('admin@x.com')).toHaveLength(2)
    expect(screen.getByText('성공')).toBeInTheDocument()
    expect(screen.getByText('실패')).toBeInTheDocument()
    expect(screen.getByText(/\+40/)).toBeInTheDocument()
    // 목록에 없는 옛 코드는 코드 대신 '기타 작업' 으로 — 표와 위쪽 묶음 둘 다.
    expect(screen.getAllByText('기타 작업')).toHaveLength(2)
    expect(screen.queryByText('refund')).not.toBeInTheDocument()
    expect(screen.queryByText('grant_credits')).not.toBeInTheDocument()
    // 모르는 까닭은 쉬운 말로 그렇다고 하고, 원래 글은 접어 둔다.
    expect(screen.getByText('까닭이 쉬운 말로 적혀 있지 않아요.')).toBeInTheDocument()
    expect(screen.getByText('bad').closest('details')).not.toHaveAttribute('open')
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
    // 실패 원문은 툴팁이 아니라 글자로, 접어서 남긴다
    expect(screen.getByText('db timeout').closest('details')).not.toHaveAttribute('open')
    expect(screen.getByText(/선물·사과 보상·테스트/)).toBeInTheDocument()
  })

  it('shows a Korean name for every action code there is, and never the code', async () => {
    const codes = Object.keys(AUDIT_ACTION_LABELS)
    fetchOnce({
      data: {
        rangeDays: 30,
        totalLogs: codes.length,
        actionBreakdown: codes.map((action) => ({ action, count: 1 })),
        recentLogs: codes.map((action) => log({ id: action, action })),
      },
    })
    const { container } = render(<AuditClient />)
    await waitFor(() => expect(screen.getByText('최근 기록')).toBeInTheDocument())
    for (const code of codes) {
      expect(screen.getAllByText(AUDIT_ACTION_LABELS[code]).length).toBeGreaterThan(0)
      expect(container.textContent).not.toContain(code)
    }
    expect(screen.queryByText('기타 작업')).not.toBeInTheDocument()
  })

  it('puts what was done to posts, pauses and alerts into words', async () => {
    fetchOnce({
      data: {
        rangeDays: 30,
        totalLogs: 7,
        actionBreakdown: [],
        recentLogs: [
          log({
            id: 'a',
            action: 'social.draft.publish_now',
            targetId: 'draft-1',
            metadata: { date: '2026-12-23', results: ['threads:ok', 'instagram:uncertain'] },
          }),
          log({
            id: 'b',
            action: 'social.draft.approve',
            targetId: 'draft-2',
            metadata: { date: '2026-12-22' },
            success: false,
            errorMessage: 'draft_save_failed',
          }),
          log({
            id: 'c',
            action: 'social.draft.generate',
            targetId: '2026-12-21',
            metadata: { created: 3 },
          }),
          log({
            id: 'd',
            action: 'social.pause.set',
            targetId: 'threads',
            metadata: { via: 'button', until: '2026-12-25T00:00:00.000Z', reason: '' },
          }),
          log({
            id: 'e',
            action: 'social.publish_card.confirm',
            targetId: 'card-1',
            metadata: {
              date: '2026-12-20',
              results: [{ platform: 'instagram', ok: false, skipped: 'not_configured' }],
            },
            success: false,
          }),
          log({
            id: 'f',
            action: 'push.test',
            targetType: 'push',
            metadata: { devices: 2, sent: 0, failed: 2 },
            success: false,
            errorMessage: 'not_delivered',
          }),
          log({
            id: 'g',
            action: 'social.agent.generate_drafts',
            targetId: '2026-12-19',
            metadata: { created: ['x', 'y'] },
          }),
        ],
      },
    })
    const { container } = render(<AuditClient />)
    await waitFor(() => expect(screen.getByText('최근 기록')).toBeInTheDocument())
    for (const text of [
      '12월 23일 글 · 쓰레드: 올렸어요 · 인스타그램: 올라갔는지 알 수 없어요',
      '12월 22일 글',
      '저장하지 못했어요.',
      '12월 21일 글 · 새 글 3개',
      '쓰레드 · 12/25 09:00까지 (한국 시간)',
      '12월 20일 글 · 인스타그램: 이 플랫폼은 연결돼 있지 않아요',
      '기기 2곳 가운데 0곳에 보냈어요',
      '알림을 받은 기기가 없어요.',
      '12월 19일 글 · 새 글 2개',
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument()
    }
    expect(container.textContent).not.toMatch(
      /draft_save_failed|not_delivered|not_configured|uncertain/
    )
  })

  it('says that nothing was written down in this range', async () => {
    fetchOnce({ data: { rangeDays: 30, totalLogs: 0, actionBreakdown: [], recentLogs: [] } })
    render(<AuditClient />)
    expect(await screen.findByText('최근 30일 동안 남은 기록이 없어요.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says a failed load is a failed load, and loads again on tap', async () => {
    mockFetch.mockRejectedValueOnce(new Error('audit boom'))
    render(<AuditClient />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('기록을 불러오지 못했어요.')
    expect(alert).not.toHaveTextContent('audit boom')
    expect(screen.queryByText(/남은 기록이 없어요/)).not.toBeInTheDocument()

    fetchOnce({ data: AUDIT })
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('최근 기록')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('re-fetches with a new range when a range button is clicked', async () => {
    fetchOnce({ data: AUDIT })
    render(<AuditClient />)
    await waitFor(() => expect(screen.getByText('무엇을 몇 번 했는지')).toBeInTheDocument())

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
    await waitFor(() => expect(screen.getByText('무엇을 몇 번 했는지')).toBeInTheDocument())

    fetchOnce({ data: AUDIT })
    fireEvent.click(screen.getByRole('button', { name: '새로고침' }))

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2))
  })
})

describe('auditFailure', () => {
  const why = (errorMessage: string | null, over: Record<string, unknown> = {}) =>
    auditFailure(
      log({
        id: 'x',
        action: 'social.agent.edit_draft',
        success: false,
        errorMessage,
        ...over,
      }) as AuditLog
    )

  /** 소셜 AI·확인 카드 코드에서 fail('…') 와 code: '…' 로 적는 까닭을 모두 모은다. */
  const written = ['handlers', 'editDraft', 'ownerDrafts', 'cards'].flatMap((file) => {
    const source = readFileSync(
      path.join(process.cwd(), `src/lib/social/agent/${file}.ts`),
      'utf-8'
    )
    return [...source.matchAll(/(?:\bfail\(\s*(?:\d+,\s*)?|\bcode: )'([a-z_]+)'/g)].map((m) => m[1])
  })

  it('has plain words for every reason the assistant and the cards can write down', () => {
    expect(written.length).toBeGreaterThan(50)
    const elsewhere = [
      // 도구 루프(loop.ts) · 멈춤(pause.ts) · 숫자 가져오기(insights.ts) · 숨긴 댓글 · 지급
      ...['invalid_input', 'internal', 'invalid_scope', 'state_unreadable', 'network_error'],
      ...['drafts_load_failed', 'metrics_save_failed', 'draft_save_failed', 'grant_failed'],
      ...['permission', 'token', 'rate_limit', 'transient', 'permanent'].map((k) => `meta_${k}`),
    ]
    for (const code of new Set([...written, ...elsewhere])) {
      const failure = why(code)
      expect(failure?.raw, code).toBeNull()
      expect(failure?.text, code).toMatch(/^[^a-z_]+\.$/)
      expect(failure?.text, code).not.toBe('까닭이 적혀 있지 않아요.')
    }
  })

  it('says of a refused weekly direction that it was not saved, and which rules it broke', () => {
    const direction = { action: 'social.direction.set', targetId: 'direction' }
    expect(why('not_english', direction)?.text).toBe(
      '저장하지 않았어요. 영어로만 써 주세요 (한글·한자·가나는 안 돼요).'
    )
    expect(why('too_long,banned:doom', direction)?.text).toBe(
      '저장하지 않았어요. 300자 이내로 써 주세요. 쓸 수 없는 표현이 있어요 (저주·재앙처럼 무서운 말).'
    )
    expect(why('write_failed', direction)?.text).toBe('저장하지 못했어요.')
    // 글을 올릴 때의 같은 코드는 올리지 않았다는 뜻이다.
    expect(why('not_english', { action: 'social.draft.publish_now' })?.text).toBe(
      '영어가 아닌 글자가 있어서 올리지 않았어요.'
    )
  })

  it('folds a reason it does not know instead of hiding it', () => {
    expect(why('something new')).toEqual({
      text: '까닭이 쉬운 말로 적혀 있지 않아요.',
      raw: 'something new',
    })
    expect(why(null)).toEqual({ text: '까닭이 적혀 있지 않아요.', raw: null })
  })
})
