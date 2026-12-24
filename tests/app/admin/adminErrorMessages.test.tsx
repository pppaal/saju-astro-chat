/**
 * 지급·환불·결제 복구 화면 — 영문 오류 코드 대신 쉬운 한국어와 다음 할 일을 보여주고,
 * 코드나 원문 오류는 화면에 내지 않는다. 답을 못 받았으면 "다시 누르세요"라고 하지 않는다.
 */
import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { askAdmin, describeAdminError } from '@/app/admin/adminErrorMessages'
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

/** 화면에 보이면 안 되는 것 — 영문 코드(밑줄 있는 말)·원문 오류 조각·HTTP 번호. */
const CODE = /[a-z]+_[a-z]+|prisma|HTTP|Error|undefined/

describe('describeAdminError', () => {
  it('says known codes in plain Korean, without the code', () => {
    const partly = describeAdminError({ error: { message: 'partially_used (used=4/30)' } }, 400)
    expect(partly).toContain('4/30')
    expect(partly).toContain('강제 환불')
    expect(partly).not.toMatch(CODE)
    expect(describeAdminError({ error: { message: 'refund_window_expired' } })).toContain('7일')
    expect(describeAdminError({ error: { message: 'stripe_refund_failed' } })).toContain(
      '유저 검색에서 크레딧이 그대로 있는지'
    )
  })

  it('keeps a Korean sentence of the server, and says the rest by what happened', () => {
    expect(describeAdminError({ error: { message: '점검 실패' } })).toBe('점검 실패')
    expect(describeAdminError({}, 429)).toContain('잠시 뒤')
    expect(describeAdminError(null, 401)).toContain('로그인')
    expect(describeAdminError(null, 500)).toBe('서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.')
  })

  it('never shows raw database text, codes it does not know, or a page address', () => {
    for (const message of [
      'Invalid `prisma.pageView.findMany()` invocation:\n\nThe column does not exist',
      'some_new_code',
      '방문 기록 오류: https://db.example.test/x?token=abc',
      'Internal server error',
    ]) {
      expect(describeAdminError({ error: { message } }, 500)).toBe(
        '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.'
      )
    }
  })
})

describe('askAdmin', () => {
  beforeEach(() => mockFetch.mockReset())

  it('gives the data of a good answer', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ data: [1] }) })
    expect(await askAdmin('/api/admin/x')).toEqual({ ok: true, data: [1] })
  })

  it('knows when the server explained the failure and when the outcome is not known', async () => {
    failWith('stripe_refund_failed', 500)
    expect(await askAdmin('/x')).toMatchObject({ ok: false, unknown: false })
    failWith('Internal server error', 500)
    expect(await askAdmin('/x')).toMatchObject({ ok: false, unknown: true })
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 504,
      json: async () => {
        throw new Error('not json')
      },
    })
    expect(await askAdmin('/x')).toMatchObject({ ok: false, unknown: true })
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const lost = await askAdmin('/x')
    expect(lost).toMatchObject({ ok: false, unknown: true })
    expect(lost.ok ? '' : lost.message).toContain('인터넷 연결')
  })

  it('does not call a success without a readable answer a success', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error('not json')
      },
    })
    expect(await askAdmin('/x')).toMatchObject({ ok: false, unknown: true })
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
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('가입한 유저가 없어요')
    expect(alert.textContent).not.toMatch(CODE)
  })

  it('refund: partially used pack points to the force option', async () => {
    render(<RefundClient initialPaymentId="pi_test_1" />)
    failWith('partially_used (used=4/30)')
    fireEvent.click(screen.getByRole('button', { name: '환불 처리' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('이미 크레딧을 쓴 팩이에요(4/30)')
    expect(alert.textContent).not.toMatch(CODE)
  })

  it('reconcile: stripe_not_configured', async () => {
    render(<ReconcileClient initialQuery="pi_test_2" />)
    failWith('stripe_not_configured', 500)
    fireEvent.click(screen.getByRole('button', { name: '점검 (확인만)' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Stripe 연결 설정이 빠져 있어서')
    expect(alert.textContent).not.toMatch(CODE)
  })

  it('grant and refund: no answer means check first, not press again', async () => {
    render(<GrantCreditsClient initialUserId="user07@example.test" />)
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    fireEvent.click(screen.getByRole('button', { name: '크레딧 지급' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('크레딧이 이미 들어갔을 수 있어요')
    // 넣은 내용은 그대로 남는다.
    expect(screen.getByDisplayValue('user07@example.test')).toBeInTheDocument()

    cleanup()
    render(<RefundClient initialPaymentId="pi_test_1" />)
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    fireEvent.click(screen.getByRole('button', { name: '환불 처리' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('환불이 이미 됐을 수 있어요')
    expect(alert).toHaveTextContent('Stripe에서 이 결제를 먼저 확인')
    expect(screen.getByDisplayValue('pi_test_1')).toBeInTheDocument()
  })
})

describe('grant memo helper text', () => {
  it('says the memo is stored in the audit log, not hidden from every screen', () => {
    cleanup()
    render(<GrantCreditsClient />)
    expect(screen.getByText(/감사로그에 남아서 관리자만 봐요/)).toBeInTheDocument()
    expect(screen.queryByText(/화면이나 사용자에겐 안 보임/)).toBeNull()
  })
})
