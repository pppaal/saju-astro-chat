/**
 * The window for too few credits, for people who use the page without a mouse.
 *
 * The focus stays where they put it when the answer about the first-purchase pack comes late.
 *
 * Real provider and real window; only the network and the router are played.
 */

import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, configure, fireEvent, render, screen } from '@testing-library/react'
import { CREDIT_PACKS } from '@/lib/config/pricing'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/destiny-counselor',
  useSearchParams: () => new URLSearchParams(),
}))

import { CreditModalProvider } from '@/contexts/CreditModalContext'
import { I18nProvider } from '@/i18n/I18nProvider'
import { apiFetch } from '@/lib/api/ApiClient'

// The dictionary is loaded once per file; on a busy computer that takes longer than the usual second.
configure({ asyncUtilTimeout: 10_000 })

const { id, credits, pricing } = CREDIT_PACKS.starter
const STARTER = { id, credits, krw: pricing.krw, usd: pricing.usd }
const BUY_STARTER = `$${pricing.usd.toFixed(2)} Start now`

/** Gives the server's answer to "may this account buy the first-purchase pack?". */
let answer: (mayBuy: boolean) => void
let refusal: Record<string, unknown>

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function Page() {
  return <button onClick={() => void apiFetch('/api/anything', { method: 'POST' })}>Unlock</button>
}

function page() {
  render(
    <I18nProvider initialLocale="en">
      <CreditModalProvider>
        <Page />
      </CreditModalProvider>
    </I18nProvider>
  )
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  refusal = { error: 'x', required: 25, remaining: 5 }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/anything') return json(refusal, 402)
      if (url === '/api/me/starter-eligibility') {
        const mayBuy = await new Promise<boolean>((resolve) => (answer = resolve))
        return json({ success: true, data: { eligible: mayBuy, pack: mayBuy ? STARTER : null } })
      }
      return json({})
    })
  )
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the answer about the first-purchase pack comes while somebody uses the window', () => {
  async function openWaiting() {
    refusal = { error: 'x', required: 1, remaining: 0 }
    vi.useFakeTimers({ shouldAdvanceTime: true })
    page()
    await act(async () => void fireEvent.click(button('Unlock')))
    await screen.findByRole('dialog')
    expect(document.activeElement).toBe(button(/Buy credits/))
  }

  it('the focus goes along to its button while it is still on "Buy credits"', async () => {
    await openWaiting()
    await act(async () => answer(true))
    expect(document.activeElement).toBe(await screen.findByRole('button', { name: BUY_STARTER }))
  })

  it.each(['Later', 'Close'])('the focus stays on "%s"', async (name) => {
    await openWaiting()
    act(() => button(name).focus())
    await act(async () => answer(true))
    await screen.findByRole('button', { name: BUY_STARTER })
    expect(document.activeElement).toBe(button(name))
  })

  it('the focus is not lost with the card that makes room for it', async () => {
    await openWaiting()
    await act(async () => void (await vi.advanceTimersByTimeAsync(2000)))
    act(() => button(/Mini Pack/).focus())
    await act(async () => answer(true))
    expect(document.activeElement).toBe(await screen.findByRole('button', { name: BUY_STARTER }))
  })
})
