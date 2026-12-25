/**
 * From the window for too few credits to the pack that it names.
 *
 * The window offers one pack that is enough. Its card and "Buy credits" both lead to that pack on the price page:
 * the page finds it in its own address, brings it to the middle of the screen, marks it and puts the focus on its
 * name, so that the next stop of the Tab key is its own button. Without a named pack the page opens as always.
 *
 * Real window, real price page, real texts; only the network and the router are played.
 */

import React, { type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import type { CreditNumbers } from '@/lib/credits/shortfall'
import misc from '@/i18n/locales/en/misc.json'

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/2027',
  useSearchParams: () => new URLSearchParams(),
}))

import PricingPageClient from '@/app/pricing/PricingPageClient'
import { SSR_PRICING_KEYS } from '@/app/pricing/pricingCopyKeys'
import { ToastProvider } from '@/components/ui/Toast'
import { CreditModalProvider, useCreditModal } from '@/contexts/CreditModalContext'
import { LoginModalProvider } from '@/contexts/LoginModalContext'
import { I18nProvider } from '@/i18n/I18nProvider'
// The site fetches the window's code when it opens. Here it is there from the start: no test waits for it.
import '@/components/ui/CreditDepletedModal'

// The dictionary is loaded once per file; on a busy computer that takes longer than the usual second.
configure({ asyncUtilTimeout: 10_000 })

const packName = (id: string) =>
  (misc.pricing.creditPackNames as Record<string, string>)[id] ?? 'Starter pack'
const GRID = Object.values(CREDIT_PACKS).filter((pack) => !pack.firstPurchaseOnly)

let mayBuyStarter: boolean
let scrolled: Array<{ to: Element; how: unknown }>

function app(page: ReactNode) {
  return render(
    <I18nProvider initialLocale="en">
      <ToastProvider>
        <LoginModalProvider>
          <CreditModalProvider>{page}</CreditModalProvider>
        </LoginModalProvider>
      </ToastProvider>
    </I18nProvider>
  )
}

function Refusal({ numbers }: { numbers?: CreditNumbers }) {
  const credit = useCreditModal()
  return <button onClick={() => credit.showDepleted(numbers)}>ask</button>
}

/** Opens the window with the numbers of a refusal, presses a button or the pack in it and gives back where it leads. */
async function leadsTo(name: string, numbers?: CreditNumbers): Promise<string> {
  localStorage.clear()
  app(<Refusal numbers={numbers} />)
  fireEvent.click(screen.getByText('ask'))
  await screen.findByRole('dialog')
  const way = screen.queryByRole('link', { name }) ?? screen.getByRole('button', { name })
  fireEvent.click(way)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(localStorage.getItem('checkout_return_url')).toBe('/2027')
  const link = way.getAttribute('href')
  expect(push).toHaveBeenCalledTimes(link ? 0 : 1)
  return link ?? String(push.mock.calls[0][0])
}

async function pricePageAt(address: string) {
  cleanup()
  window.history.replaceState(null, '', address)
  app(<PricingPageClient initialLocale="en" initialCopy={SSR_PRICING_KEYS.map(() => '')} />)
  await screen.findByRole('heading', { name: packName('mini') })
}

/** The cards or rows that the page marks as the pack somebody came for. */
const marked = () =>
  Array.from(document.querySelectorAll('*')).filter((el) =>
    /offered/i.test(el.getAttribute('class') ?? '')
  )

beforeEach(() => {
  push.mockReset()
  mayBuyStarter = false
  scrolled = []
  window.history.replaceState(null, '', '/2027')
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element, how) {
    scrolled.push({ to: this, how })
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const { id, credits, pricing } = CREDIT_PACKS.starter
      const pack = mayBuyStarter ? { id, credits, krw: pricing.krw, usd: pricing.usd } : null
      const body =
        url === '/api/me/starter-eligibility'
          ? { success: true, data: { eligible: mayBuyStarter, pack } }
          : {}
      return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
    })
  )
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the pack that the window names', () => {
  it.each(['Standard Pack', 'Buy credits'])(
    '"%s" leads to it, and the price page marks it',
    async (button) => {
      await pricePageAt(await leadsTo(button, { required: 25, remaining: 5 }))
      expect(marked()).toHaveLength(1)
      expect(marked()[0].querySelector('h3')?.textContent).toBe('Standard Pack')
      expect(marked()[0].querySelector('[data-testid="buy-pack-standard"]')).not.toBeNull()
      const name = document.activeElement
      expect(name?.textContent).toBe('Standard Pack')
      expect(scrolled).toHaveLength(1)
      expect(scrolled[0].to).toBe(name)
      expect(scrolled[0].how).toMatchObject({ block: 'center' })
    }
  )

  it.each(GRID.map((pack) => [pack.id, pack] as const))(
    'every pack of the price page can be found: %s',
    async (id, pack) => {
      await pricePageAt(await leadsTo('Buy credits', { required: pack.credits, remaining: 0 }))
      expect(marked().map((el) => el.querySelector('h3')?.textContent)).toEqual([packName(id)])
    }
  )
})

describe('no pack is named', () => {
  it('the numbers are not known: "Buy credits" opens the price page as always', async () => {
    expect(await leadsTo('Buy credits')).toBe('/pricing')
  })

  it('the first-purchase pack is on offer: "See all packs" marks none of the others', async () => {
    mayBuyStarter = true
    expect(await leadsTo('See all packs', { required: 1, remaining: 0 })).toBe('/pricing')
  })

  it.each(['/pricing', '/pricing#faq', '/pricing#pack-starter', '/pricing#pack-', '/pricing#%'])(
    '%s marks nothing and moves nothing',
    async (address) => {
      await pricePageAt(address)
      expect(marked()).toEqual([])
      expect(scrolled).toEqual([])
      expect(document.activeElement).toBe(document.body)
    }
  )
})
