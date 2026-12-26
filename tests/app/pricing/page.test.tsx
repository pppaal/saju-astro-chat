/** /pricing as the server sends it: plain headings, and every question with its answer without a script. */
import { cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PricingPage from '@/app/pricing/page'
import { PRICING_WORDS } from '@/app/pricing/words'
import enMisc from '@/i18n/locales/en/misc.json'
import koMisc from '@/i18n/locales/ko/misc.json'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'
import { questionsOnPage, showPage } from '../../helpers/sitePage'

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({ get: () => undefined })),
}))
vi.mock('next/navigation', () => ({ usePathname: vi.fn(() => '/pricing') }))
vi.mock('next-auth/react', () => ({
  useSession: vi.fn(() => ({ data: null, status: 'unauthenticated', update: vi.fn() })),
  signIn: vi.fn(),
  signOut: vi.fn(),
  getProviders: vi.fn(async () => ({})),
}))

vi.mock('@/contexts/LoginModalContext', () => ({ useRequireLogin: () => vi.fn() }))

const show = async () => showPage(await PricingPage()).querySelector('main') as HTMLElement

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('/pricing', () => {
  it('answers its eight questions in the page itself, closed until somebody asks', async () => {
    const page = await show()
    const { faqs } = enMisc.pricing
    const expected = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
      question: faqs[`q${n}` as keyof typeof faqs],
      answer: faqs[`a${n}` as keyof typeof faqs]
        .replace('{perQuestion}', String(CREDIT_COSTS.counselorTurn))
        .replace('{signupCredits}', String(SIGNUP_BONUS_CREDITS))
        .replace('{signupDays}', String(SIGNUP_BONUS_VALID_DAYS)),
    }))
    expected[0].answer += ` ${PRICING_WORDS.en.credits.year}`
    expect(questionsOnPage(page)).toEqual(expected)
    expect(page.querySelectorAll('details[open]')).toHaveLength(0)
  })

  it('says what a question costs and how big the free start is, and leaves no number open', async () => {
    const page = await show()
    expect(page.textContent).toContain('uses 3 credits, for a full, detailed answer.')
    expect(page.textContent).toContain('The 6 free sign-up credits are valid for 90 days')
    expect(page.textContent).not.toMatch(/[{}]/)
  })

  it('names the 25 credits of the 2027 calendar, and only while it is on sale', async () => {
    const { counselorTurn, tarotReading, yearReport } = CREDIT_COSTS
    const [first] = questionsOnPage(await show())
    expect(first.answer).toContain(`uses ${counselorTurn} credits, for`)
    expect(first.answer).toContain(`${tarotReading.small} credit (1–3 cards)`)
    expect(first.answer).toContain(`${tarotReading.large} credits (5–7 cards)`)
    expect(first.answer).toContain(`2027 calendar costs ${yearReport} credits`)
    cleanup()
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    expect((await show()).textContent).not.toContain('2027')
  })

  it('speaks like the other pages: a heading is a sentence, not A Row Of Capitals', async () => {
    const page = await show()
    const names = new Set(['I', 'DestinyPal', 'Sun', 'Moon', 'Swiss', 'Ephemeris', 'Western', 'AI'])
    const headings = [...page.querySelectorAll('h1, h2, h3')]
      .map((heading) => heading.textContent ?? '')
      .filter((text) => !/ Pack$/.test(text))
    expect(headings.length).toBeGreaterThan(15)
    for (const heading of headings) {
      const [, ...rest] = heading.split(/[\s,]+/)
      const capitals = rest.filter((word) => /^[A-Z]/.test(word) && !names.has(word))
      expect(capitals, heading).toEqual([])
    }
  })

  it('says what the code does: fixed rules, tables for the sky, and the AI only for the words', () => {
    const { why } = PRICING_WORDS.en
    const all = JSON.stringify(PRICING_WORDS)
    expect(why.lead).toContain('Our code works out your charts and the dates first.')
    // docs/SOLAR_TIME_CONVENTION.md: mean solar time is used, true solar time is not.
    expect(all).not.toMatch(/true solar|진태양시|deterministic|결정론|engine|엔진/i)
  })

  it('has both languages for every word', () => {
    expect(Object.keys(koMisc.pricing)).toEqual(Object.keys(enMisc.pricing))
    const shape = (value: unknown): unknown =>
      Array.isArray(value)
        ? value.map(shape)
        : value && typeof value === 'object'
          ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]))
          : typeof value
    expect(shape(PRICING_WORDS.ko)).toEqual(shape(PRICING_WORDS.en))
  })
})
