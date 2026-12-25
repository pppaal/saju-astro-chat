/**
 * The window for too few credits: everything around a purchase stays as it was.
 *
 * What the window says may change, what it does may not: the request that starts the purchase of the
 * first-purchase pack, who is offered that pack (the server decides), its price, what is written into and read
 * from the browser's storage, and the events of the funnel. Real provider, real window, real apiFetch; only the
 * network and the router are played.
 */

import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CREDIT_PACKS } from '@/lib/config/pricing'

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/destiny-counselor',
  useSearchParams: () => new URLSearchParams(),
}))

import { I18nProvider, useI18n } from '@/i18n/I18nProvider'
import { CreditModalProvider, useCreditModal } from '@/contexts/CreditModalContext'
import { apiFetch } from '@/lib/api/ApiClient'
// The site fetches the window's code when it opens. Here it is there from the start: no test waits for it.
import '@/components/ui/CreditDepletedModal'

// The dictionary is loaded once per file; on a busy computer that takes longer than the usual second.
configure({ asyncUtilTimeout: 10_000 })

const starter = CREDIT_PACKS.starter
/** The button that buys the first-purchase pack, with the price of the price list. */
const BUY = `Get it for $${starter.pricing.usd.toFixed(2)}`
const HERE = '/destiny-counselor?name=Dana&question=What%20now'

/** What the server says to a question when the account is empty. */
const REFUSAL = {
  error: 'insufficient_credits',
  message: 'no_credits',
  required: 1,
  remaining: 0,
}

let eligible: boolean
let checkoutAnswer: () => Response
let fetchMock: ReturnType<typeof vi.fn>
let storage: unknown[][]

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function sentTo(url: string): RequestInit[] {
  return fetchMock.mock.calls.filter((c) => c[0] === url).map((c) => c[1] as RequestInit)
}

function events(): Array<Record<string, unknown>> {
  return sentTo('/api/track/event').map((init) => JSON.parse(String(init.body)))
}

function Probe() {
  const { t } = useI18n()
  const credit = useCreditModal()
  return (
    <div>
      <span data-testid="dict">{t('credits.seeAllPacks')}</span>
      <button onClick={() => void apiFetch('/api/counselor/realtime', { method: 'POST' })}>
        ask
      </button>
      <button onClick={() => credit.showLowCredits(1)}>last one</button>
    </div>
  )
}

async function open(button: 'ask' | 'last one') {
  render(
    <I18nProvider initialLocale="en">
      <CreditModalProvider>
        <Probe />
      </CreditModalProvider>
    </I18nProvider>
  )
  await waitFor(() => expect(screen.getByTestId('dict').textContent).toBe('See all packs'))
  fireEvent.click(screen.getByText(button))
  await screen.findByRole('dialog')
}

const starterButton = () => screen.findByRole('button', { name: BUY })

/** The pages that the window led to. Which place on the page is another matter (creditWindow.toPack.test.tsx). */
const wentTo = () => push.mock.calls.map(([address]) => String(address).split('#')[0])

beforeEach(() => {
  push.mockReset()
  eligible = true
  checkoutAnswer = () => json({ data: { url: '#checkout' } })
  window.history.replaceState(null, '', HERE)
  fetchMock = vi.fn(async (url: string) => {
    if (url === '/api/counselor/realtime') return json(REFUSAL, 402)
    if (url === '/api/checkout') return checkoutAnswer()
    if (url === '/api/me/starter-eligibility') {
      const { id, credits, pricing } = starter
      const pack = eligible ? { id, credits, krw: pricing.krw, usd: pricing.usd } : null
      return json({ success: true, data: { eligible, pack } })
    }
    return json({})
  })
  vi.stubGlobal('fetch', fetchMock)

  // Every touch of the browser's storage while the window is used.
  storage = []
  const proto = Object.getPrototypeOf(window.localStorage) as Record<string, unknown>
  for (const name of ['setItem', 'getItem', 'removeItem']) {
    const real = proto[name] as (...args: unknown[]) => unknown
    vi.spyOn(proto as never, name as never).mockImplementation(function (
      this: unknown,
      ...args: unknown[]
    ) {
      storage.push([name, ...args])
      return real.apply(this, args)
    } as never)
  }
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the purchase of the first-purchase pack', () => {
  it('sends the same request, keeps the way back and reports the same events', async () => {
    await open('ask')
    const button = await starterButton()
    storage.length = 0
    await act(async () => {
      fireEvent.click(button)
    })
    await waitFor(() => expect(window.location.hash).toBe('#checkout'))

    expect(sentTo('/api/checkout')).toEqual([
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ creditPack: 'starter' }),
      },
    ])
    expect(storage).toEqual([['setItem', 'checkout_return_url', HERE]])
    const path = '/destiny-counselor'
    expect(events()).toEqual([
      { type: 'credits_depleted_shown', path },
      { type: 'starter_offer_shown', path, source: 'modal_depleted', pack: 'starter' },
      { type: 'starter_offer_clicked', path, source: 'modal', pack: 'starter' },
      { type: 'checkout_started', path, source: 'modal', pack: 'starter' },
    ])
    expect(push).not.toHaveBeenCalled()
  })

  it('shows the price of the price list', async () => {
    await open('ask')
    await starterButton()
    expect(document.body.textContent).toContain(`${starter.credits} credits`)
  })

  it('is offered only when the server says that this account may buy it', async () => {
    eligible = false
    await open('ask')
    await waitFor(() => expect(sentTo('/api/me/starter-eligibility')).toHaveLength(1))
    await screen.findByRole('button', { name: /Buy credits/ })
    expect(screen.queryByRole('button', { name: BUY })).toBeNull()
    expect(events()).toEqual([{ type: 'credits_depleted_shown', path: '/destiny-counselor' }])
  })

  it.each(['ask', 'last one'] as const)(
    'is offered however long the answer of the server takes (%s)',
    async (button) => {
      let answer = () => {}
      const server = fetchMock.getMockImplementation()!
      fetchMock.mockImplementation(async (url: string) => {
        if (url === '/api/me/starter-eligibility') {
          await new Promise<void>((resolve) => (answer = resolve))
        }
        return server(url)
      })
      vi.useFakeTimers({ shouldAdvanceTime: true })
      await open(button)
      await act(async () => void (await vi.advanceTimersByTimeAsync(5000)))
      expect(screen.queryByRole('button', { name: BUY })).toBeNull()
      await act(async () => answer())
      await starterButton()
      expect(events().filter((e) => e.type === 'starter_offer_shown')).toHaveLength(1)
    }
  )

  it('falls back to the price page when the checkout gives no address', async () => {
    checkoutAnswer = () => json({ error: 'starter_already_purchased' }, 409)
    await open('ask')
    const button = await starterButton()
    await act(async () => {
      fireEvent.click(button)
    })
    await waitFor(() => expect(push).toHaveBeenCalledWith('/pricing'))
    expect(events().map((e) => e.type)).not.toContain('checkout_started')
  })

  it('is offered with the last credit too, and the funnel knows which window it was', async () => {
    await open('last one')
    await starterButton()
    expect(events()).toEqual([
      {
        type: 'starter_offer_shown',
        path: '/destiny-counselor',
        source: 'modal_low',
        pack: 'starter',
      },
    ])
  })
})

describe('the way to the price page', () => {
  it('writes the way back, closes the window and starts no purchase', async () => {
    eligible = false
    await open('ask')
    const button = await screen.findByRole('button', { name: /Buy credits/ })
    storage.length = 0
    fireEvent.click(button)
    expect(wentTo()).toEqual(['/pricing'])
    expect(storage).toEqual([['setItem', 'checkout_return_url', HERE]])
    expect(sentTo('/api/checkout')).toHaveLength(0)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it.each(['/pricing', '/success?session_id=x'])(
    'does not remember %s as the way back',
    async (path) => {
      eligible = false
      window.history.replaceState(null, '', path)
      await open('ask')
      const button = await screen.findByRole('button', { name: /Buy credits/ })
      storage.length = 0
      fireEvent.click(button)
      expect(wentTo()).toEqual(['/pricing'])
      expect(storage).toEqual([])
    }
  )

  it.each(['Later'])('"%s" writes nothing and buys nothing', async (name) => {
    await open('ask')
    await starterButton()
    storage.length = 0
    fireEvent.click(screen.getByRole('button', { name }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(storage).toEqual([])
    expect(sentTo('/api/checkout')).toHaveLength(0)
    expect(push).not.toHaveBeenCalled()
  })

  it('opening the window touches no storage', async () => {
    await open('last one')
    await starterButton()
    fireEvent.click(screen.getByRole('button', { name: 'Later' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    storage.length = 0
    fireEvent.click(screen.getByText('last one'))
    await starterButton()
    expect(storage).toEqual([])
  })
})
