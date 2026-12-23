/**
 * The window for too few credits, for people who use the page without a mouse.
 *
 * The focus stays where they put it when the answer about the first-purchase pack comes late, and after the window
 * is closed they are back at the button or the text box from which it came, not at the top of the page.
 *
 * Real provider and real window; only the network and the router are played.
 */

import React, { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CREDIT_PACKS } from '@/lib/config/pricing'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/destiny-counselor',
  useSearchParams: () => new URLSearchParams(),
}))

import { CreditModalProvider, useCreditModal } from '@/contexts/CreditModalContext'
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
let touch: boolean

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** A page like ours: what sends the request is switched off while it runs, and a browser then takes the focus off it. */
function Page() {
  const credit = useCreditModal()
  const [busy, setBusy] = useState(false)
  const send = async (from: HTMLElement) => {
    from.blur()
    setBusy(true)
    await apiFetch('/api/anything', { method: 'POST' })
    setBusy(false)
  }
  return (
    <>
      <button disabled={busy} onClick={(e) => void send(e.currentTarget)}>
        Unlock
      </button>
      <textarea
        aria-label="Question"
        disabled={busy}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void send(e.currentTarget)
        }}
      />
      <button onClick={() => credit.showLowCredits(1)}>See options</button>
    </>
  )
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

async function closeWithEscape() {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

beforeEach(() => {
  touch = false
  refusal = { error: 'x', required: 25, remaining: 5 }
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({ matches: query.includes('coarse') && touch, media: query }))
  )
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

describe('after the window is closed', () => {
  it('the focus is back on the button that was switched off while its request ran', async () => {
    page()
    act(() => button('Unlock').focus())
    fireEvent.click(button('Unlock'))
    await screen.findByRole('dialog')
    expect(document.activeElement).toBe(button(/Buy credits/))
    await closeWithEscape()
    expect(document.activeElement).toBe(button('Unlock'))
  })

  it.each([
    ['with a keyboard, the focus is back in the text box', false],
    ['on a touch screen the text box stays alone, or the keyboard would jump up', true],
  ])('%s', async (_, touchScreen) => {
    touch = touchScreen
    page()
    const box = screen.getByRole('textbox')
    act(() => box.focus())
    fireEvent.keyDown(box, { key: 'Enter' })
    await screen.findByRole('dialog')
    await closeWithEscape()
    if (touchScreen) expect(document.activeElement).not.toBe(box)
    else expect(document.activeElement).toBe(box)
  })

  it('a button that stayed switched on gets it back as always', async () => {
    page()
    act(() => button('Unlock').focus())
    act(() => button('See options').focus())
    fireEvent.click(button('See options'))
    await screen.findByRole('dialog', { name: 'You have 1 credit left' })
    await closeWithEscape()
    expect(document.activeElement).toBe(button('See options'))
  })
})
