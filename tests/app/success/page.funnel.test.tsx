/**
 * /success — 퍼널 계측(S0c). 크레딧이 실제로 도착했을 때(폴링이 잔액 증가를 확인) 한 번
 * checkout.credits_arrived {pack, surface} 를 센다. pack 은 URL 의 팩 id(목록 안일 때만),
 * surface 는 결제를 시작한 곳(체크아웃 표식). 같은 결제(세션 id)는 새로고침해도 한 번이고,
 * 세션 id 자체는 보내지 않는다. 표식은 마운트 때 꺼내져 취소 복귀로 세지 않는다.
 */
import React from 'react'
import { cleanup, render, waitFor } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'
import { CREDIT_PACKS } from '@/lib/config/pricing'

const search = vi.hoisted(() => ({ value: '' }))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: 'en', t: (path: string) => path }),
}))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search.value),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({
    data: { user: { email: 'me@user.com' } },
    status: 'authenticated',
    update: () => Promise.resolve(),
  }),
}))
vi.mock('@/components/ui/BackButton', () => ({ default: () => null }))
const mockTrackFunnel = vi.fn()
vi.mock('@/lib/metrics/trackFunnel', () => ({
  trackFunnel: (...a: unknown[]) => mockTrackFunnel(...a),
}))

import SuccessPage from '@/app/success/page'

const calls = (event: string) => mockTrackFunnel.mock.calls.filter((c) => c[0] === event)

function stubCredits(remaining: number) {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify({ success: true, data: { credits: { remaining } } }), {
          status: 200,
        })
    )
  )
}

beforeEach(() => {
  mockTrackFunnel.mockReset()
  window.sessionStorage.clear()
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('/success — checkout.credits_arrived', () => {
  it('도착하면 {pack, surface} 로 한 번 — 표식은 마운트 때 꺼내 지운다', async () => {
    window.sessionStorage.setItem(
      'dp_funnel_checkout',
      JSON.stringify({ pack: 'standard', surface: 'paywall', ts: Date.now() - 60_000 })
    )
    search.value = 'session_id=cs_test_funnel_1&pack=standard'
    stubCredits(CREDIT_PACKS.standard.credits)
    render(<SuccessPage />)
    await waitFor(() => expect(calls('checkout.credits_arrived')).toHaveLength(1))
    expect(calls('checkout.credits_arrived')[0]).toEqual([
      'checkout.credits_arrived',
      { pack: 'standard', surface: 'paywall' },
    ])
    expect(window.sessionStorage.getItem('dp_funnel_checkout')).toBeNull()
    // 세션 id 는 라벨로 가지 않는다.
    expect(JSON.stringify(mockTrackFunnel.mock.calls)).not.toContain('cs_test_funnel_1')
  })

  it('같은 결제는 새로고침(재마운트)해도 한 번', async () => {
    search.value = 'session_id=cs_test_funnel_2&pack=mini'
    stubCredits(CREDIT_PACKS.mini.credits)
    const first = render(<SuccessPage />)
    await waitFor(() => expect(calls('checkout.credits_arrived')).toHaveLength(1))
    first.unmount()
    render(<SuccessPage />)
    // 두 번째 마운트도 도착 화면까지 간다 — 그래도 세지 않는다.
    await waitFor(() =>
      expect(document.body.textContent).toContain(`+${CREDIT_PACKS.mini.credits} credits added!`)
    )
    expect(calls('checkout.credits_arrived')).toHaveLength(1)
  })

  it('표식이 없으면(다른 탭에서 결제 등) URL 의 팩만 라벨로', async () => {
    search.value = 'session_id=cs_test_funnel_3&pack=plus'
    stubCredits(CREDIT_PACKS.plus.credits)
    render(<SuccessPage />)
    await waitFor(() => expect(calls('checkout.credits_arrived')).toHaveLength(1))
    expect(calls('checkout.credits_arrived')[0]).toEqual([
      'checkout.credits_arrived',
      { pack: 'plus' },
    ])
  })
})
