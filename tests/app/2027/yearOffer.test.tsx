// The line at the top of the free 2027 result (place year_top of the sales AI): written words, numbers only
// from the price lists, a jump to the buy card, and nothing when it is not chosen or cannot be bought.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { YEAR_REPORT_PRICE_CREDITS } from '@/lib/destiny/yearReport/config'

const track = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnelEvent', () => ({ trackFunnelEvent: track }))

import { YearOffer } from '@/app/2027/YearOffer'
import { packCoverLine, smallestGridPackCovering } from '@/app/2027/packCover'
import { yearOfferWords } from '@/app/2027/yearLandingCopy'
import { resetFunnelOnceForTests } from '@/lib/metrics/funnelOnce'

let top = 2000
let look: ((ratio: number) => void) | null = null
let reply: () => Promise<unknown>
const says = (year_top: unknown) => () =>
  Promise.resolve({
    ok: true,
    json: async () => ({ success: true, data: { cards: { year_top } } }),
  })
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 20))))
const show = (over: Partial<Parameters<typeof YearOffer>[0]> = {}) =>
  render(<YearOffer lang="en" year={2027} price={YEAR_REPORT_PRICE_CREDITS} {...over} />)
const line = () => screen.queryByTestId('year-offer')
const counted = () => track.mock.calls.map(([type, { source }]) => `${type} ${source}`)

beforeEach(() => {
  resetFunnelOnceForTests()
  top = 2000
  look = null
  reply = says('year_price')
  vi.stubGlobal(
    'fetch',
    vi.fn(() => reply())
  )
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ top, height: 60 }) as DOMRect
  )
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: (entries: { intersectionRatio: number }[]) => void) {
        look = (ratio) => tell([{ intersectionRatio: ratio }])
      }
      observe() {}
      disconnect() {
        look = null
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

describe('the words of the line', () => {
  it('say what the full report is and what it costs, with the numbers of the price lists', () => {
    const pack = smallestGridPackCovering(YEAR_REPORT_PRICE_CREDITS)!
    expect(Object.values(CREDIT_PACKS)).toContain(pack)
    for (const lang of ['en', 'ko'] as const) {
      const words = yearOfferWords(lang, 2027, YEAR_REPORT_PRICE_CREDITS)!
      const said = `${words.what} ${words.cost}`
      expect(words.cost).toContain(packCoverLine(lang, YEAR_REPORT_PRICE_CREDITS)!)
      const money = lang === 'en' ? pack.pricing.usd.toFixed(2) : pack.pricing.krw.toLocaleString()
      const numbers = said.replace(money, '').match(/\d+/g)!.map(Number)
      expect(numbers).toEqual([2027, YEAR_REPORT_PRICE_CREDITS, pack.credits])
      expect(said).toContain(money)
      expect(said).not.toMatch(/[!—]|hurry|only|today|limited|sale|discount|unlock|마감|한정|할인/i)
      expect(/[가-힣]/.test(said)).toBe(lang === 'ko')
    }
  })

  it('are none when no pack covers the price: a line must name something that can be bought', () => {
    const most = Math.max(...Object.values(CREDIT_PACKS).map((pack) => pack.credits))
    expect(yearOfferWords('en', 2027, most + 1)).toBeNull()
  })
})

describe('when the line stands there', () => {
  it('comes when it is chosen, while its place is still below the screen, and jumps to the buy card', async () => {
    show()
    expect(line()).toBeNull()
    await settle()
    expect(line()).toHaveTextContent(packCoverLine('en', YEAR_REPORT_PRICE_CREDITS)!)
    expect(screen.getByRole('link', { name: 'See what you get' })).toHaveAttribute(
      'href',
      '#yr-buy'
    )
    expect(fetch).toHaveBeenCalledWith('/api/next-card', {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
  })

  it('never pushes the page down before somebody’s eyes', async () => {
    top = 400
    show()
    await settle()
    expect(line()).toBeNull()
    top = -300
    cleanup()
    show()
    await settle()
    expect(line()).toBeNull()
    expect(counted()).toEqual([])
  })

  it.each([
    ['no line is chosen', says('year_none')],
    ['an example nobody wrote yet', says('year_inside')],
    ['a word this page does not know', says('year_sale')],
    ['an older answer without this place', says(undefined)],
    ['an error', () => Promise.resolve({ ok: false, json: async () => ({}) })],
    ['no connection', () => Promise.reject(new Error('offline'))],
  ])('is not there: %s', async (_case, answer) => {
    reply = answer
    show()
    await settle()
    expect(line()).toBeNull()
  })

  it('asks for nothing when the price cannot be covered by a pack', async () => {
    show({ price: 100_000 })
    await settle()
    expect(fetch).not.toHaveBeenCalled()
    expect(line()).toBeNull()
  })
})

describe('what is counted', () => {
  it('counts the line as seen once and as pressed, with its own id', async () => {
    show()
    await settle()
    expect(counted()).toEqual([])
    await act(async () => look!(0.2))
    expect(counted()).toEqual([])
    await act(async () => look!(1))
    expect(counted()).toEqual(['next_card_shown year_price'])
    fireEvent.click(screen.getByRole('link', { name: 'See what you get' }))
    expect(counted()).toEqual(['next_card_shown year_price', 'next_card_pressed year_price'])
  })
})
