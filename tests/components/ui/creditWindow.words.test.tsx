/**
 * The window for too few credits says only what is true.
 *
 * It is opened here in every way it is opened on the site: by each answer with which a route refuses an action
 * (tests/fixtures/creditRefusals.ts, checked against the real routes), by a screen that reports the refusal a
 * second time, by a screen that has silenced the signal, and by the note about the last free question. Real
 * provider, real window, real apiFetch, real texts; only the network and the router are played.
 */

import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import misc from '@/i18n/locales/en/misc.json'
import { CREDIT_REFUSALS, type CreditRefusal } from '../../fixtures/creditRefusals'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

// The site fetches the window's code when it opens. Here it is there from the start: no test waits for it.
import '@/components/ui/CreditDepletedModal'

// The dictionary is loaded anew for every test; on a busy computer that takes longer than the usual second.
configure({ asyncUtilTimeout: 10_000 })

const starter = CREDIT_PACKS.starter
/** The button that buys the first-purchase pack. */
const BUY = `Get it for $${starter.pricing.usd.toFixed(2)}`

let refusal: { status: number; body: string | null }
let eligibility: () => Promise<Response> | Response
let fetchMock: ReturnType<typeof vi.fn>

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function mayBuyStarter(eligible: boolean) {
  const { id, credits, pricing } = starter
  const pack = eligible ? { id, credits, krw: pricing.krw, usd: pricing.usd } : null
  return () => json({ success: true, data: { eligible, pack } })
}

function events(): Array<Record<string, unknown>> {
  return fetchMock.mock.calls
    .filter((c) => c[0] === '/api/track/event')
    .map((c) => JSON.parse(String((c[1] as RequestInit).body)))
}

const askedForStarter = () =>
  fetchMock.mock.calls.filter((c) => c[0] === '/api/me/starter-eligibility').length

/** What the visitor can read in the window, blanks folded. */
const words = () => (screen.getByRole('dialog').textContent ?? '').replace(/\s+/g, ' ')

/** The title, with which a screen reader announces the window. */
const title = () =>
  document.getElementById(screen.getByRole('dialog').getAttribute('aria-labelledby') ?? '')
    ?.textContent

const packName = (id: string) =>
  id === 'starter' ? 'Starter pack' : (misc.pricing.creditPackNames as Record<string, string>)[id]

type Doors = {
  request: (url: string, silent?: boolean) => Promise<Response>
  depleted: (numbers?: unknown) => void
  low: (remaining: number) => void
  check: (remaining: number) => boolean
}

/** The app around the window. Loaded per test, because the language switch is read when it loads. */
async function site(locale: 'en' | 'ko' = 'en'): Promise<Doors> {
  vi.resetModules()
  if (locale === 'ko') {
    vi.doMock('@/i18n/localeSwitch', async (importOriginal) => {
      const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
      return { ...m, ...m.createLocalePolicy(true) }
    })
  }
  const { I18nProvider, useI18n } = await import('@/i18n/I18nProvider')
  const { CreditModalProvider, useCreditModal } = await import('@/contexts/CreditModalContext')
  const { apiFetch } = await import('@/lib/api/ApiClient')
  const doors = {} as Doors
  function Page() {
    const { t } = useI18n()
    const credit = useCreditModal()
    doors.request = (url, silent) =>
      apiFetch(url, { method: 'POST', ...(silent ? { suppressAuthModal: true } : {}) })
    doors.depleted = credit.showDepleted as Doors['depleted']
    doors.low = credit.showLowCredits
    doors.check = credit.checkAndShowModal
    return <span data-testid="dict">{t('credits.seeAllPacks')}</span>
  }
  render(
    <I18nProvider initialLocale={locale}>
      <CreditModalProvider>
        <Page />
      </CreditModalProvider>
    </I18nProvider>
  )
  const ready = locale === 'ko' ? '모든 팩 보기' : 'See all packs'
  await waitFor(() => expect(screen.getByTestId('dict').textContent).toBe(ready))
  return doors
}

async function refuse(doors: Doors, r: CreditRefusal) {
  refusal = { status: 402, body: JSON.stringify(r.body) }
  await act(async () => {
    await doors.request(r.url)
  })
  await opened()
}

/** The window is drawn once it has decided what to offer. */
const opened = () => screen.findByRole('dialog')

beforeEach(() => {
  refusal = { status: 402, body: null }
  eligibility = mayBuyStarter(true)
  document.cookie = 'locale=; max-age=0; path=/'
  window.localStorage.removeItem('locale')
  fetchMock = vi.fn(async (url: string) => {
    if (url === '/api/me/starter-eligibility') return eligibility()
    if (url === '/api/track/event') return json({})
    return new Response(refusal.body, {
      status: refusal.status,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.doUnmock('@/i18n/localeSwitch')
  document.cookie = 'locale=; max-age=0; path=/'
})

const credits = (n: number) => (n === 1 ? '1 credit' : `${n} credits`)
const WAYS = Object.entries(CREDIT_REFUSALS) as Array<[string, CreditRefusal]>

describe('every refusal of a route', () => {
  it.each(WAYS)(
    '%s: the window says what it takes, and the balance only if it is known',
    async (_, r) => {
      await refuse(await site(), r)
      const text = words()
      expect(text).toContain(`This takes ${credits(r.required)}`)
      if (r.knowsBalance) {
        expect(text).toContain(`You have ${r.balance}.`)
      } else {
        // Nobody has read the balance: not a word about how many are left.
        expect(text).not.toMatch(/You have \d/)
        expect(text).not.toContain('Credits left')
        expect(text).toContain('No credits were used')
      }
      const empty = r.knowsBalance && r.balance === 0
      expect(title()).toBe(empty ? "You're out of credits" : 'Not enough credits')
      expect(text).not.toMatch(/used all your credits/i)
      expect(text).not.toMatch(/[{}]|undefined|NaN/)
    }
  )

  it.each(WAYS)(
    '%s: the pack on offer closes the gap and is the smallest that does',
    async (_, r) => {
      const missing = r.required - (r.knowsBalance ? r.balance : 0)
      for (const eligible of [true, false]) {
        eligibility = mayBuyStarter(eligible)
        await refuse(await site(), r)
        const text = words()
        const open = Object.values(CREDIT_PACKS)
          .filter((p) => !p.firstPurchaseOnly || eligible)
          .filter((p) => p.credits >= missing)
          .sort((a, b) => a.credits - b.credits)[0]
        expect(text).toContain(packName(open.id))
        expect(text).toContain(`${open.credits} credits`)
        expect(text).toContain(`$${open.pricing.usd.toFixed(2)}`)
        for (const other of Object.values(CREDIT_PACKS)) {
          if (other.id !== open.id) expect(text).not.toContain(`$${other.pricing.usd.toFixed(2)}`)
        }
        expect(screen.queryByRole('button', { name: BUY }) !== null).toBe(open.id === 'starter')
        cleanup()
      }
    }
  )
})

describe('the 2027 report with the five credits of a new member', () => {
  it('says 25 and 5, and offers no pack that would not open it', async () => {
    await refuse(await site(), CREDIT_REFUSALS.yearReportChecked)
    const text = words()
    expect(text).toContain('This takes 25 credits. You have 5.')
    expect(text).not.toMatch(/\b0\b/)
    expect(text).not.toContain('Starter pack')
    expect(text).not.toContain('first purchase')
    // Not shown, so not counted as shown, and the server is not asked for it.
    expect(askedForStarter()).toBe(0)
    expect(events().map((e) => e.type)).toEqual(['credits_depleted_shown'])
  })

  it('tells somebody who listens to the page the same: the numbers belong to the window', async () => {
    await refuse(await site(), CREDIT_REFUSALS.yearReportChecked)
    expect(screen.getByRole('dialog', { name: 'Not enough credits' })).toHaveAccessibleDescription(
      'This takes 25 credits. You have 5.'
    )
  })
})

describe('a refusal that is told twice', () => {
  it('keeps the numbers when the screen adds its own call without them', async () => {
    const doors = await site()
    await refuse(doors, CREDIT_REFUSALS.yearReportChecked)
    act(() => doors.depleted())
    expect(words()).toContain('This takes 25 credits. You have 5.')
  })

  it('keeps them when both calls come in one go', async () => {
    const doors = await site()
    refusal = { status: 402, body: JSON.stringify(CREDIT_REFUSALS.counselorChecked.body) }
    await act(async () => {
      await doors.request('/api/counselor/realtime').then(() => doors.depleted())
    })
    await opened()
    expect(words()).toContain(
      `This takes ${credits(CREDIT_REFUSALS.counselorChecked.required)}. You have 0.`
    )
  })

  it('takes newer numbers', async () => {
    const doors = await site()
    await refuse(doors, CREDIT_REFUSALS.yearReportChecked)
    await refuse(doors, CREDIT_REFUSALS.tarotStartChecked)
    expect(words()).toContain('This takes 2 credits. You have 1.')
  })

  it('forgets them once the window was closed', async () => {
    const doors = await site()
    await refuse(doors, CREDIT_REFUSALS.yearReportChecked)
    fireEvent.click(screen.getByRole('button', { name: 'Later' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    act(() => doors.depleted())
    await opened()
    expect(words()).not.toMatch(/25|You have \d/)
  })
})

describe('a screen that shows the refusal itself', () => {
  it('hands the answer over and the window reads the numbers in it', async () => {
    const doors = await site()
    refusal = { status: 402, body: JSON.stringify(CREDIT_REFUSALS.tarotDrawChecked.body) }
    await act(async () => {
      const res = await doors.request('/api/tarot', true)
      expect(screen.queryByRole('dialog')).toBeNull()
      doors.depleted(await res.json())
    })
    await opened()
    expect(words()).toContain('This takes 2 credits. You have 1.')
  })
})

describe('a number that nobody knows', () => {
  it.each([
    ['no body', null],
    ['an empty body', ''],
    ['a page instead of an answer', '<html>Payment required</html>'],
    ['an answer without numbers', '{"error":"insufficient_credits"}'],
    ['words where the numbers should be', '{"required":"many","remaining":"none"}'],
  ])('%s: the window opens and names no number and no pack', async (_, body) => {
    const doors = await site()
    refusal = { status: 402, body }
    await act(async () => {
      await doors.request('/api/anything')
    })
    await opened()
    const text = words()
    expect(title()).toBe('Not enough credits')
    expect(text).toContain('This needs more credits than you have')
    expect(text).toContain('No credits were used')
    expect(text).not.toMatch(/\d/)
    expect(screen.getByRole('button', { name: /Buy credits/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: BUY })).toBeNull()
  })

  it('a balance alone: nothing is claimed about what it takes, and no pack is called enough', async () => {
    const doors = await site()
    refusal = { status: 402, body: '{"error":"x","remaining":3}' }
    await act(async () => {
      await doors.request('/api/anything')
    })
    await opened()
    const text = words()
    expect(title()).toBe('Not enough credits')
    expect(text).not.toMatch(/This takes|Enough for this/)
    expect(askedForStarter()).toBe(0)
  })
})

describe('an empty account', () => {
  it('is called empty when the caller says so', async () => {
    const doors = await site()
    let shown = false
    act(() => {
      shown = doors.check(0)
    })
    expect(shown).toBe(true)
    await opened()
    expect(title()).toBe("You're out of credits")
  })
})

describe('the note about the last free question', () => {
  it('opens the calm window: one left, nothing refused, the first pack on offer', async () => {
    const doors = await site()
    act(() => doors.low(1))
    await opened()
    expect(screen.getByRole('button', { name: BUY })).toBeTruthy()
    const text = words()
    expect(title()).toBe('You have 1 credit left')
    expect(text).toContain('You can keep going with what you have')
    expect(text).not.toContain('This takes')
    expect(text).not.toContain('Not enough')
  })
})

describe('the answer about the first-purchase pack', () => {
  it('while it is awaited nothing is drawn, so nothing moves under a finger', async () => {
    let give!: (r: Response) => void
    eligibility = () => new Promise<Response>((resolve) => (give = resolve))
    const doors = await site()
    refusal = { status: 402, body: JSON.stringify(CREDIT_REFUSALS.counselorChecked.body) }
    await act(async () => {
      await doors.request('/api/counselor/realtime')
    })
    await waitFor(() => expect(askedForStarter()).toBe(1))
    expect(screen.queryByRole('dialog')).toBeNull()
    await act(async () => give(mayBuyStarter(true)()))
    expect(await screen.findByRole('button', { name: BUY })).toBeTruthy()
  })

  it.each([
    ['the answer is an error', () => json({ error: 'x' }, 500)],
    ['the answer is not JSON', () => new Response('<html>')],
    ['there is no connection', () => Promise.reject(new Error('offline'))],
  ])('%s: the smallest pack of the price page is offered instead', async (_, answer) => {
    eligibility = answer as () => Promise<Response>
    await refuse(await site(), CREDIT_REFUSALS.counselorChecked)
    expect(words()).toContain(`${CREDIT_PACKS.mini.credits} credits`)
    expect(events().map((e) => e.type)).toEqual(['credits_depleted_shown'])
  })

  it.each([
    ['yes', true, 'starter'],
    ['no', false, 'mini'],
  ] as const)(
    'no answer for a while: a pack that is enough is named, and a late "%s" has the last word',
    async (_, eligible, pack) => {
      let give!: (r: Response) => void
      eligibility = () => new Promise<Response>((resolve) => (give = resolve))
      const doors = await site()
      vi.useFakeTimers({ shouldAdvanceTime: true })
      refusal = { status: 402, body: JSON.stringify(CREDIT_REFUSALS.counselorChecked.body) }
      await act(async () => {
        await doors.request('/api/counselor/realtime')
      })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000)
      })
      expect(words()).toContain(`${CREDIT_PACKS.mini.credits} credits`)
      expect(events().map((e) => e.type)).toEqual(['credits_depleted_shown'])
      await act(async () => give(mayBuyStarter(eligible)()))
      expect(words()).toContain(`${CREDIT_PACKS[pack].credits} credits`)
      expect(screen.queryByRole('button', { name: BUY }) !== null).toBe(eligible)
      // One pack at a time.
      const prices = words().match(/\$\d+\.\d\d/g)
      expect(prices).toEqual([`$${CREDIT_PACKS[pack].pricing.usd.toFixed(2)}`])
    }
  )
})

describe('Korean, for the day the switch is turned', () => {
  it('says the same in Korean, with prices in won', async () => {
    eligibility = mayBuyStarter(false)
    await refuse(await site('ko'), CREDIT_REFUSALS.yearReportChecked)
    const text = words()
    expect(title()).toBe('크레딧이 모자라요')
    expect(text).toContain('크레딧 25개가 필요해요')
    expect(text).toContain('5개')
    expect(text).toContain(`₩${CREDIT_PACKS.standard.pricing.krw.toLocaleString('ko-KR')}`)
    expect(text).not.toMatch(/This|credits|\$|[{}]/)
  })

  it('names no number that nobody knows', async () => {
    const doors = await site('ko')
    await act(async () => {
      await doors.request('/api/anything')
    })
    await opened()
    expect(words()).not.toMatch(/\d/)
    expect(words()).toContain('크레딧은 쓰지 않았어요')
  })
})
