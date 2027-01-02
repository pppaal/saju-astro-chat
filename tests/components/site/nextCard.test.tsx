// The card after a free result (src/components/site/NextCard.tsx): today's card first, another one only
// while nobody has seen the place, each counted once as seen, and the pages keep their own ways and counts.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const track = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnelEvent', () => ({ trackFunnelEvent: track }))
const session = vi.hoisted(() => ({ status: 'unauthenticated' }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: session.status }) }))

import type { CardPlace } from '@/lib/sales/types'

type Parts = typeof import('@/components/site/NextCard')
let parts: Parts

/** What is below the screen, and what somebody scrolled to. */
let top = 2000
const eyes = new Set<{ box: Element; look: (ratio: number) => void }>()
const scrollTo = (ratio = 1) =>
  act(async () => {
    top = 300
    for (const eye of [...eyes]) eye.look(ratio)
  })

let reply: () => Promise<unknown>
const says = (cards: unknown) => () =>
  Promise.resolve({ ok: true, json: async () => ({ success: true, data: { cards } }) })
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 30))))

function Page({
  place = 'couple',
  locale = 'en',
  to = { couple: '/compatibility/counselor?persons=x', year: '/2027' },
  onPress,
}: {
  place?: CardPlace | null
  locale?: 'en' | 'ko'
  to?: Record<string, string>
  onPress?: (goal: string) => void
}) {
  const { card, watch, press } = parts.useNextCard(place, locale, to)
  return card ? (
    <parts.NextCard card={card} watch={watch} press={press} onPress={onPress} />
  ) : (
    <section ref={watch}>
      <a href="#today" onClick={press}>
        Today’s way
      </a>
    </section>
  )
}

const today = () => screen.queryByRole('link', { name: 'Today’s way' })
const counted = () => track.mock.calls.map(([type, { source }]) => `${type} ${source}`)

beforeEach(async () => {
  vi.resetModules()
  parts = await import('@/components/site/NextCard')
  await import('@/lib/sales/cards') // the words come later in a page; here they are ready
  sessionStorage.clear()
  session.status = 'unauthenticated'
  top = 2000
  eyes.clear()
  reply = says({ calendar: 'calendar_year', couple: 'couple_ask', daily: 'daily_three' })
  vi.stubGlobal(
    'fetch',
    vi.fn(() => reply())
  )
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ top, height: 200 }) as DOMRect
  )
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      eye?: { box: Element; look: (ratio: number) => void }
      constructor(
        private tell: (entries: { intersectionRatio: number }[]) => void,
        private how: { threshold?: number } = {}
      ) {}
      observe(box: Element) {
        if (this.how.threshold !== 0.5) return // the links of Next.js look too, for their own reasons
        this.eye = { box, look: (ratio) => this.tell([{ intersectionRatio: ratio }]) }
        eyes.add(this.eye)
      }
      unobserve() {}
      disconnect() {
        if (this.eye) eyes.delete(this.eye)
      }
    }
  )
})
afterEach(() => {
  cleanup()
  track.mockReset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('which card stands there', () => {
  it('shows today’s card at once, then the chosen one while the place is below the screen', async () => {
    render(<Page />)
    expect(today()).toBeTruthy()
    await settle()
    expect(today()).toBeNull()
    expect(
      screen.getByRole('region', { name: 'Have a question about the two of you?' })
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ask a question' }).getAttribute('href')).toBe(
      '/compatibility/counselor?persons=x'
    )
    expect(fetch).toHaveBeenCalledWith('/api/next-card', {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
  })

  it('never moves under somebody’s eyes: an answer that comes too late changes nothing', async () => {
    let come: (v: unknown) => void = () => {}
    reply = () => new Promise((done) => (come = done))
    render(<Page />)
    await scrollTo()
    top = 2000 // and back up again
    await act(async () => come(await says({ couple: 'couple_ask' })()))
    await settle()
    expect(today()).toBeTruthy()
    expect(counted()).toEqual(['next_card_shown couple_today'])
  })

  it('leaves a card alone that is on the screen but not half of it yet', async () => {
    top = 700
    render(<Page />)
    await settle()
    expect(today()).toBeTruthy()
    expect(counted()).toEqual([])
  })

  it.each([
    ['the store says today’s card', says({ couple: 'couple_today' })],
    ['a card nobody wrote', says({ couple: 'couple_sale' })],
    ['a card of another place', says({ couple: 'daily_three' })],
    ['nothing to read', says(undefined)],
    ['an error', () => Promise.resolve({ ok: false, json: async () => ({}) })],
    ['no connection', () => Promise.reject(new Error('offline'))],
  ])('keeps today’s card: %s', async (_case, answer) => {
    reply = answer
    render(<Page />)
    await settle()
    expect(today()).toBeTruthy()
  })

  it('keeps today’s card when the chosen one leads nowhere from this page', async () => {
    reply = says({ couple: 'couple_year' })
    render(<Page to={{ couple: '/c' }} />)
    await settle()
    expect(today()).toBeTruthy()
    await scrollTo()
    expect(counted()).toEqual(['next_card_shown couple_today'])
  })

  it('asks nothing and counts nothing where there is no lever', async () => {
    render(<Page place={null} />)
    await settle()
    await scrollTo()
    fireEvent.click(today()!)
    expect(fetch).not.toHaveBeenCalled()
    expect(counted()).toEqual([])
  })

  it('tells a guest about the free account and a member only the price', async () => {
    session.status = 'loading'
    const { rerender } = render(<Page />)
    await settle()
    expect(today()).toBeTruthy()
    session.status = 'authenticated'
    rerender(<Page />)
    await settle()
    expect(screen.getByText(/^Each question uses \d+ credits?\.$/)).toBeTruthy()
    cleanup()
    session.status = 'unauthenticated'
    render(<Page />)
    await settle()
    expect(screen.getByText(/You sign in for free to get the answer\./)).toBeTruthy()
  })

  it('has Korean words too', async () => {
    render(<Page locale="ko" />)
    await settle()
    expect(screen.getByRole('link', { name: '질문하기' })).toBeTruthy()
    expect(screen.getByRole('region', { name: '두 사람에 대해 궁금한 게 있나요?' })).toBeTruthy()
  })
})

describe('what is counted', () => {
  it('counts a card as seen when half of it is on the screen, once in a visit', async () => {
    const { unmount } = render(<Page />)
    await settle()
    expect(counted()).toEqual([])
    await scrollTo(0.2)
    expect(counted()).toEqual([])
    await scrollTo(0.5)
    expect(counted()).toEqual(['next_card_shown couple_ask'])
    unmount()

    top = 2000
    render(<Page />)
    await settle()
    await scrollTo()
    expect(counted()).toHaveLength(1)
  })

  it('still knows after a reload in the same tab, and keeps nothing but one short mark', async () => {
    render(<Page />)
    await settle()
    await scrollTo()
    cleanup()
    vi.resetModules()
    parts = await import('@/components/site/NextCard')
    await import('@/lib/sales/cards')
    top = 2000
    render(<Page />)
    await settle()
    await scrollTo()
    expect(counted()).toEqual(['next_card_shown couple_ask'])
    expect(Object.keys({ ...sessionStorage })).toEqual(['dp-funnel-once'])
    expect(JSON.parse(sessionStorage.getItem('dp-funnel-once')!)).toHaveLength(1)
    expect(localStorage).toHaveLength(0)
  })

  it('counts a press, and the card as seen with it when the browser has not said so', async () => {
    const onPress = vi.fn()
    render(<Page onPress={onPress} />)
    await settle()
    fireEvent.click(screen.getByRole('link', { name: 'Ask a question' }))
    expect(counted()).toEqual(['next_card_shown couple_ask', 'next_card_pressed couple_ask'])
    expect(onPress).toHaveBeenCalledWith('couple')
  })

  it('counts today’s card in the same way', async () => {
    reply = says({ couple: 'couple_today' })
    render(<Page />)
    await settle()
    await scrollTo()
    fireEvent.click(today()!)
    expect(counted()).toEqual(['next_card_shown couple_today', 'next_card_pressed couple_today'])
  })
})

describe('the way to the year', () => {
  it('names only our site to the next page, and asks for nothing before it is pressed', async () => {
    reply = says({ couple: 'couple_year' })
    render(<Page />)
    await settle()
    const link = screen.getByRole('link', { name: 'See your free preview' })
    expect(link.getAttribute('href')).toBe('/2027')
    expect(link.getAttribute('referrerpolicy')).toBe('origin')
  })
})
