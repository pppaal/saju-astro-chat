/**
 * LastFreeQuestionNotice — 답이 끝난 뒤(busy=false, 답 개수 증가)에만 확인하고, 크레딧 1 +
 * 스타터 자격일 때만 보인다. 누르면 기존 크레딧 모달('부족' 모드)을 연다.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import React from 'react'

const session = { status: 'authenticated' as string }
vi.mock('next-auth/react', () => ({ useSession: () => session }))
const showLowCredits = vi.fn()
vi.mock('@/contexts/CreditModalContext', () => ({
  useOptionalCreditModal: () => ({
    showLowCredits,
    showDepleted: vi.fn(),
    checkAndShowModal: vi.fn(),
  }),
}))
const trackFunnelEvent = vi.fn()
vi.mock('@/lib/metrics/trackFunnelEvent', () => ({
  trackFunnelEvent: (...a: unknown[]) => trackFunnelEvent(...a),
}))

import LastFreeQuestionNotice from '@/components/counselor/LastFreeQuestionNotice'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'

const STARTER = { id: 'starter', credits: 8, usd: 1.99, krw: 2900 }

function mockApi(remaining: number, eligible: boolean) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url === '/api/me/credits') {
      return new Response(JSON.stringify({ success: true, data: { credits: { remaining } } }))
    }
    if (url === '/api/me/starter-eligibility') {
      return new Response(
        JSON.stringify({ success: true, data: { eligible, pack: eligible ? STARTER : null } })
      )
    }
    return new Response('{}', { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const props = { lang: 'en' as const, questionCost: CREDIT_COSTS.counselorTurn }
const tick = () => new Promise((r) => setTimeout(r, 10))

beforeEach(() => {
  vi.clearAllMocks()
  session.status = 'authenticated'
})
afterEach(() => vi.unstubAllGlobals())

describe('LastFreeQuestionNotice', () => {
  it('shows after an answer when one question is left and the user never purchased', async () => {
    mockApi(4, true)
    const { rerender } = render(<LastFreeQuestionNotice {...props} busy answerCount={0} />)
    rerender(<LastFreeQuestionNotice {...props} busy={false} answerCount={1} />)
    const notice = await screen.findByTestId('last-free-question-notice')
    expect(notice.textContent).toBe('1 free question left · first purchase: 8 credits for $1.99')
    expect(trackFunnelEvent).toHaveBeenCalledWith('last_free_notice_shown', {
      source: 'low_notice',
      pack: 'starter',
    })

    fireEvent.click(notice)
    expect(showLowCredits).toHaveBeenCalledWith(4)
    expect(trackFunnelEvent).toHaveBeenCalledWith('last_free_notice_clicked', {
      source: 'low_notice',
      pack: 'starter',
    })
    // 안내는 starter_offer_* 를 쓰지 않는다 — 열린 모달이 자기 노출·클릭을 따로 센다
    // (같은 유형이면 안내 → 모달 → 결제 한 여정이 노출 2·클릭 2 로 잡혔다).
    const types = vi.mocked(trackFunnelEvent).mock.calls.map((c) => c[0])
    expect(types).not.toContain('starter_offer_shown')
    expect(types).not.toContain('starter_offer_clicked')
  })

  it('hides while the next answer is being written', async () => {
    mockApi(3, true)
    const { rerender } = render(<LastFreeQuestionNotice {...props} busy={false} answerCount={1} />)
    await screen.findByTestId('last-free-question-notice')
    rerender(<LastFreeQuestionNotice {...props} busy answerCount={1} />)
    expect(screen.queryByTestId('last-free-question-notice')).toBeNull()
  })

  it('does not ask for starter eligibility while two questions are left', async () => {
    const fetchMock = mockApi(6, true)
    render(<LastFreeQuestionNotice {...props} busy={false} answerCount={1} />)
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/me/credits', expect.anything())
    )
    await tick()
    expect(fetchMock).not.toHaveBeenCalledWith('/api/me/starter-eligibility', expect.anything())
    expect(screen.queryByTestId('last-free-question-notice')).toBeNull()
  })

  it('stays hidden for a past buyer (not starter-eligible)', async () => {
    const fetchMock = mockApi(3, false)
    render(<LastFreeQuestionNotice {...props} busy={false} answerCount={1} />)
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/me/starter-eligibility', expect.anything())
    )
    await tick()
    expect(screen.queryByTestId('last-free-question-notice')).toBeNull()
  })

  it('does nothing for guests', async () => {
    session.status = 'unauthenticated'
    const fetchMock = mockApi(3, true)
    render(<LastFreeQuestionNotice {...props} busy={false} answerCount={2} />)
    await tick()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not claim "1 question" when the credits left do not pay for one', async () => {
    mockApi(2, true)
    render(<LastFreeQuestionNotice {...props} busy={false} answerCount={1} />)
    await tick()
    expect(screen.queryByTestId('last-free-question-notice')).toBeNull()
  })
})
