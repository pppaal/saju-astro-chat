/**
 * /success 페이지 — 크레딧 도착이 확인된 뒤에만 GA4 purchase 를 1회 보낸다.
 * 값은 ?pack= 의 pricing.ts 정가(USD), transaction_id 는 Stripe 세션 id.
 */
import React from 'react'
import { render, waitFor, cleanup } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CREDIT_PACKS } from '@/lib/config/pricing'

const SID = 'cs_test_a1B2c3D4e5F6g7H8'
let search = `session_id=${SID}&pack=standard`

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/success',
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({
    status: 'authenticated',
    data: { user: { email: 'synth@example.test' } },
    update: vi.fn(async () => null),
  }),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ t: (k: string) => k, locale: 'en' }),
}))

import SuccessPage from '@/app/success/page'

let fetchMock: ReturnType<typeof vi.fn>
let gtag: ReturnType<typeof vi.fn>

function creditsResponse(remaining: number) {
  return new Response(JSON.stringify({ data: { credits: { remaining } } }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

beforeEach(() => {
  search = `session_id=${SID}&pack=standard`
  window.localStorage.clear()
  fetchMock = vi.fn(async (url: unknown) =>
    String(url).includes('/api/me/credits')
      ? creditsResponse(CREDIT_PACKS.standard.credits + 5)
      : new Response('{}')
  )
  vi.stubGlobal('fetch', fetchMock)
  gtag = vi.fn()
  ;(window as unknown as { gtag?: unknown }).gtag = gtag
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  delete (window as unknown as { gtag?: unknown }).gtag
})

function purchaseCalls() {
  return gtag.mock.calls.filter((c) => c[0] === 'event' && c[1] === 'purchase')
}

describe('/success GA4 purchase', () => {
  it('sends one purchase with the pack USD price once credits have arrived', async () => {
    render(<SuccessPage />)
    await waitFor(() => expect(purchaseCalls()).toHaveLength(1))
    const params = purchaseCalls()[0][2] as Record<string, unknown>
    expect(params).toMatchObject({
      transaction_id: SID,
      value: CREDIT_PACKS.standard.pricing.usd,
      currency: 'USD',
    })
    expect(JSON.stringify(params)).not.toContain('synth@example.test')
  })

  it('does not send twice for the same session id (reload)', async () => {
    const first = render(<SuccessPage />)
    await waitFor(() => expect(purchaseCalls()).toHaveLength(1))
    first.unmount()
    render(<SuccessPage />)
    // 두 번째 마운트도 도착 확인까지 간다 — 크레딧 조회가 다시 돈 뒤에도 1회 그대로.
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.filter((c) => String(c[0]).includes('/api/me/credits')).length
      ).toBeGreaterThanOrEqual(2)
    )
    await new Promise((r) => setTimeout(r, 20))
    expect(purchaseCalls()).toHaveLength(1)
  })

  it('sends nothing for an unknown pack', async () => {
    search = `session_id=${SID}&pack=gold`
    render(<SuccessPage />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(purchaseCalls()).toHaveLength(0)
  })
})
