/** /about: true numbers, live links, both languages, and search engines read what people read. */
import { cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AboutPage from '@/app/about/page'
import { aboutWords } from '@/app/about/words'
import { answerText } from '@/components/site/Answer'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'
import {
  deadLinks,
  linksIn,
  questionsForSearchEngines,
  questionsOnPage,
  showPage,
} from '../../helpers/sitePage'

// What /2027 sells while TWO_REPORTS is off, whatever the shell says.
delete process.env.TWO_REPORTS

vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))
vi.mock('next/navigation', () => ({ usePathname: vi.fn(() => '/about') }))
vi.mock('next-auth/react', () => ({
  useSession: vi.fn(() => ({ data: null, status: 'unauthenticated' })),
  signIn: vi.fn(),
  signOut: vi.fn(),
  getProviders: vi.fn(async () => ({})),
}))

const show = async () => showPage(await AboutPage())

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('/about', () => {
  it('tells search engines the same four questions as before, in the words the page shows', async () => {
    const page = await show()
    const forSearch = questionsForSearchEngines(page)
    expect(forSearch.map(({ question }) => question)).toEqual([
      'What is DestinyPal?',
      'Does DestinyPal predict the future?',
      'What languages does DestinyPal support?',
      'Is my birth data kept private?',
    ])
    const [first, ...folded] = forSearch
    expect(page.querySelector('h1')?.textContent).toBe(first.question)
    expect(page.querySelector('h1 + p')?.textContent).toBe(first.answer)
    const seen = questionsOnPage(page)
    for (const question of folded) expect(seen).toContainEqual(question)
  })

  it('leads to pages that exist, and to the free calendar first', async () => {
    const hrefs = linksIn((await show()).querySelector('main') as HTMLElement)
    expect(hrefs[0]).toBe('/calendar')
    expect(hrefs).toEqual(
      expect.arrayContaining(['/pricing', '/policy/privacy', '/contact', '/faq'])
    )
    expect(deadLinks(hrefs)).toEqual([])
  })

  it('names the prices the code charges', async () => {
    const text = (await show()).textContent
    const { counselorTurn, tarotReading, tarotFollowup, yearReport } = CREDIT_COSTS
    const { mini } = CREDIT_PACKS
    expect(text).toContain(`A question to a counselor${counselorTurn} credit`)
    expect(text).toContain(`A tarot reading${tarotReading.small} or ${tarotReading.large} credits`)
    expect(text).toContain(`A question about that reading${tarotFollowup} credit`)
    expect(text).toContain(`Your whole 2027 calendar${yearReport} credits`)
    expect(text).toContain(
      `${SIGNUP_BONUS_CREDITS} free credits when you join, good for ${SIGNUP_BONUS_VALID_DAYS} days`
    )
    expect(text).toContain(`${mini.credits} credits cost $${mini.pricing.usd}`)
  })

  it('does not name the 2027 pages while they are switched off', async () => {
    expect(linksIn(await show())).toContain('/2027')
    cleanup()
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    const page = await show()
    expect(page.querySelector('main')?.textContent).not.toContain('2027')
    expect(linksIn(page)).not.toContain('/2027')
  })

  it('says the same in Korean: same rows, prices, questions and links', () => {
    const en = aboutWords('en', true)
    const ko = aboutWords('ko', true)
    const numbers = (price: string) => price.match(/\d+/g)
    const links = (answer: readonly (string | readonly string[])[]) =>
      answer.flat().flatMap((text) => text.match(/\]\([^)]+\)/g) ?? [])

    expect(ko.how.steps.map(({ art }) => art)).toEqual(en.how.steps.map(({ art }) => art))
    expect(ko.costs.prices.map(({ href }) => href)).toEqual(en.costs.prices.map(({ href }) => href))
    expect(ko.costs.prices.map(({ price }) => numbers(price))).toEqual(
      en.costs.prices.map(({ price }) => numbers(price))
    )
    const questions = Object.keys(en.before.questions) as (keyof typeof en.before.questions)[]
    expect(Object.keys(ko.before.questions)).toEqual(questions)
    for (const key of questions) {
      expect(links(ko.before.questions[key].answer)).toEqual(links(en.before.questions[key].answer))
      expect(answerText(ko.before.questions[key].answer)).toMatch(/[가-힣]/)
    }
    expect(JSON.stringify(en)).not.toMatch(/[가-힣]/)
  })
})
