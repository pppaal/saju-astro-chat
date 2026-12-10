/**
 * /success 페이지 — 크레딧 도착 표시 뒤, 방금 지급된 실결제 행(/api/me/purchases)이 있을 때만
 * GA4 purchase 를 1회 보낸다(행 id 당·세션 id 당). 값은 ?pack= 의 pricing.ts 정가(USD),
 * transaction_id 는 Stripe 세션 id. 손으로 친 /success URL 은 잔액이 충분해도 보내지 않는다.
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

type Row = { id: string; createdAt: string; amount: number; source: string }
let purchaseRows: Row[] = []
const justNow = () => new Date(Date.now() - 20_000).toISOString()

function purchasesResponse() {
  return new Response(JSON.stringify({ data: { purchases: purchaseRows } }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

beforeEach(() => {
  search = `session_id=${SID}&pack=standard`
  window.localStorage.clear()
  purchaseRows = [
    {
      id: 'bcp_1',
      createdAt: justNow(),
      amount: CREDIT_PACKS.standard.credits,
      source: 'purchase',
    },
  ]
  fetchMock = vi.fn(async (url: unknown) =>
    String(url).includes('/api/me/credits')
      ? creditsResponse(CREDIT_PACKS.standard.credits + 5)
      : String(url).includes('/api/me/purchases')
        ? purchasesResponse()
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

const purchaseLookups = () =>
  fetchMock.mock.calls.filter((c) => String(c[0]).includes('/api/me/purchases')).length

describe('/success GA4 purchase', () => {
  it('sends one purchase with the pack USD price once a fresh purchase row is confirmed', async () => {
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

  it('sends nothing for a hand-typed /success URL when no fresh purchase row exists', async () => {
    // 잔액은 이미 팩 크레딧 이상(첫 조회에서 바로 'arrived') — 하지만 실결제 기록이 없다.
    purchaseRows = [
      // 오래된 실결제(30분 밖)와 다른 팩·다른 출처 행은 근거가 되지 않는다.
      {
        id: 'bcp_old',
        createdAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
        amount: CREDIT_PACKS.standard.credits,
        source: 'purchase',
      },
      {
        id: 'bcp_mini',
        createdAt: justNow(),
        amount: CREDIT_PACKS.mini.credits,
        source: 'purchase',
      },
      {
        id: 'bcp_ref',
        createdAt: justNow(),
        amount: CREDIT_PACKS.standard.credits,
        source: 'referral',
      },
    ]
    render(<SuccessPage />)
    await waitFor(() => expect(purchaseLookups()).toBeGreaterThanOrEqual(1))
    await new Promise((r) => setTimeout(r, 30))
    expect(purchaseCalls()).toHaveLength(0)
  })

  it('does not count the same real purchase again under a made-up session id', async () => {
    const first = render(<SuccessPage />)
    await waitFor(() => expect(purchaseCalls()).toHaveLength(1))
    first.unmount()
    search = `session_id=cs_live_MadeUpMadeUp123&pack=standard`
    render(<SuccessPage />)
    await waitFor(() => expect(purchaseLookups()).toBeGreaterThanOrEqual(2))
    await new Promise((r) => setTimeout(r, 30))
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
