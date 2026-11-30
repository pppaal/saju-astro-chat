/**
 * 크레딧 소진 모달(페이월) — 퍼널 계측(S0c). 결제 흐름(스타터 원클릭 · /pricing 이동 ·
 * 반환 URL)은 그대로이고, 비콘만 붙었다:
 *  - 열릴 때마다 paywall.shown {surface} 한 번(어느 화면에서 떴는지만),
 *  - 열림마다 결말 하나 — starter_clicked / pack_clicked / dismissed(✕ · 나중에 · Esc · 바깥),
 *  - 스타터가 Stripe URL 을 받아 떠날 때 checkout.started {starter, paywall}.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import React from 'react'
import { CREDIT_PACKS } from '@/lib/config/pricing'

const mockTrackFunnel = vi.fn()
vi.mock('@/lib/metrics/trackFunnel', () => ({
  trackFunnel: (...a: unknown[]) => mockTrackFunnel(...a),
}))
const mockPush = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn() }),
  usePathname: () => '/destiny-counselor',
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: 'en', t: (_k: string, fallback?: string) => fallback ?? _k }),
}))

import CreditDepletedModal from '@/components/ui/CreditDepletedModal'

const STARTER = CREDIT_PACKS.starter
const realLocation = window.location

function stubFetch(eligible: boolean, checkoutUrl: string | null = null) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).includes('/api/me/starter-eligibility')) {
        const pack = eligible
          ? {
              id: 'starter',
              credits: STARTER.credits,
              currency: 'USD',
              amount: STARTER.pricing.usd,
              krw: STARTER.pricing.krw,
              usd: STARTER.pricing.usd,
            }
          : null
        return new Response(JSON.stringify({ success: true, data: { eligible, pack } }), {
          status: 200,
        })
      }
      if (String(url).includes('/api/checkout')) {
        return new Response(JSON.stringify({ success: true, data: { url: checkoutUrl } }), {
          status: 200,
        })
      }
      return new Response('{}', { status: 404 })
    })
  )
}

function Harness({ initialOpen = true }: { initialOpen?: boolean }) {
  const [open, setOpen] = React.useState(initialOpen)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        reopen
      </button>
      <CreditDepletedModal isOpen={open} onClose={() => setOpen(false)} />
    </>
  )
}

const calls = (event: string) => mockTrackFunnel.mock.calls.filter((c) => c[0] === event)

beforeEach(() => {
  mockTrackFunnel.mockReset()
  mockPush.mockReset()
  window.sessionStorage.clear()
  window.localStorage.clear()
  // 결제 리다이렉트(window.location.href = …)를 jsdom 내비게이션 없이 받는다.
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { pathname: '/destiny-counselor', search: '?q=x', href: 'http://localhost/' },
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
})

describe('CreditDepletedModal — 퍼널 계측 (S0c)', () => {
  it('열릴 때 paywall.shown {surface} 한 번 — 경로에서 정한 표면만 보낸다', async () => {
    stubFetch(false)
    render(<Harness />)
    await screen.findByRole('dialog')
    expect(calls('paywall.shown')).toEqual([['paywall.shown', { surface: 'counselor' }]])
  })

  it('나중에 → paywall.dismissed, 다시 열면 shown 이 또 한 번', async () => {
    stubFetch(false)
    render(<Harness />)
    fireEvent.click(await screen.findByRole('button', { name: 'Later' }))
    expect(calls('paywall.dismissed')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'reopen' }))
    await waitFor(() => expect(calls('paywall.shown')).toHaveLength(2))
  })

  it('✕ · Esc 도 dismissed — 열림 하나에 한 번만', async () => {
    stubFetch(false)
    render(<Harness />)
    const close = await screen.findByRole('button', { name: 'Close' })
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    // 닫히는 애니메이션 중 두 번째 클릭은 세지 않는다.
    fireEvent.click(close)
    expect(calls('paywall.dismissed')).toHaveLength(1)
  })

  it('크레딧 구매(→ /pricing) 는 paywall.pack_clicked — dismissed 아님', async () => {
    stubFetch(false)
    render(<Harness />)
    fireEvent.click(await screen.findByRole('button', { name: /Buy credits/ }))
    expect(calls('paywall.pack_clicked')).toEqual([['paywall.pack_clicked']])
    expect(calls('paywall.dismissed')).toHaveLength(0)
    expect(mockPush).toHaveBeenCalledWith('/pricing')
  })

  it('스타터 원클릭 → starter_clicked, URL 을 받으면 checkout.started {starter, paywall}', async () => {
    stubFetch(true, 'https://stripe.test/starter')
    render(<Harness />)
    fireEvent.click(await screen.findByRole('button', { name: /Start now/ }))
    expect(calls('paywall.starter_clicked')).toHaveLength(1)
    await waitFor(() => expect(window.location.href).toBe('https://stripe.test/starter'))
    expect(calls('checkout.started')).toEqual([
      ['checkout.started', { pack: 'starter', surface: 'paywall' }],
    ])
    // 취소 복귀 감지용 표식(팩 · 표면 · 시각만).
    const marker = JSON.parse(window.sessionStorage.getItem('dp_funnel_checkout') ?? '{}')
    expect(marker).toMatchObject({ pack: 'starter', surface: 'paywall' })
    expect(Object.keys(marker).sort()).toEqual(['pack', 'surface', 'ts'])
  })

  it('스타터 체크아웃이 URL 없이 끝나면 checkout.started 없이 /pricing 폴백', async () => {
    stubFetch(true, null)
    render(<Harness />)
    fireEvent.click(await screen.findByRole('button', { name: /Start now/ }))
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/pricing'))
    expect(calls('checkout.started')).toHaveLength(0)
    // 폴백 이동은 사용자가 고른 팩 선택이 아니다.
    expect(calls('paywall.pack_clicked')).toHaveLength(0)
  })
})
