/** /compatibility/free as a whole: what stands there before anybody types, in both languages. */
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FreeCompatibilityPage from '@/app/compatibility/free/page'
import { EXAMPLE } from '@/components/compatibility/couple/example'
import { COUPLE_WORDS } from '@/components/compatibility/couple/words'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'
import { REFEREE_CREDITS, REFERRER_CREDITS } from '@/lib/referral/rewards'
import { deadLinks, linksIn, questionsOnPage, showPage } from '../../helpers/sitePage'

const locale = vi.hoisted(() => ({ now: 'en' as 'en' | 'ko' }))
vi.mock('@/components/seo/SEO', () => ({ getServerLocale: async () => locale.now }))
vi.mock('next/navigation', () => ({ usePathname: () => '/compatibility/free' }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: null, status: 'unauthenticated' }),
  signIn: vi.fn(),
  signOut: vi.fn(),
  getProviders: vi.fn(async () => ({})),
}))

const show = async () => showPage(await FreeCompatibilityPage())

beforeEach(() => {
  locale.now = 'en'
})
afterEach(cleanup)

describe('/compatibility/free', () => {
  it('starts with the form and shows a piece of a report before anybody types', async () => {
    const page = await show()
    const main = page.querySelector('main') as HTMLElement
    expect([...main.querySelectorAll('h1')].map((h1) => h1.textContent)).toEqual([
      'Korean compatibility test by birthday',
    ])
    expect(main.textContent).toContain('Free, no sign-up.')
    expect(main.textContent).toContain(EXAMPLE.lead.text.en)
    expect(main.textContent).toContain('Example, two made-up people')
    // The form comes first, the example after it.
    const form = main.querySelector('input') as HTMLElement
    const example = [...main.querySelectorAll('h3')].find(
      (h3) => h3.textContent === EXAMPLE.lead.text.en
    ) as HTMLElement
    expect(form.compareDocumentPosition(example)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('promises no score and nothing about the future of two people', async () => {
    const text = (await show()).textContent ?? ''
    expect(text).not.toMatch(/\d+ ?%|percent|soulmate|meant to be|destin(y|ed) (match|to)/i)
    const last = questionsOnPage(document).find(({ question }) => question.includes('last'))
    expect(last?.answer).toMatch(/^No,/)
  })

  it('leads to pages that exist', async () => {
    const main = (await show()).querySelector('main') as HTMLElement
    expect(deadLinks(linksIn(main))).toEqual([])
  })

  it('is whole in Korean, too', async () => {
    locale.now = 'ko'
    const main = (await show()).querySelector('main') as HTMLElement
    expect(main.querySelector('h1')?.textContent).toBe('생일로 보는 무료 궁합')
    expect(COUPLE_WORDS.ko.questions).toHaveLength(COUPLE_WORDS.en.questions.length)
    expect(questionsOnPage(main).map(({ question }) => question)).toEqual(
      expect.arrayContaining(COUPLE_WORDS.ko.questions.map(({ title }) => title))
    )
    // Nothing but the brand and the date mask is left in Latin letters.
    const english = (main.textContent ?? '').match(/[A-Za-z]{3,}/g) ?? []
    expect(new Set(english)).toEqual(new Set(['YYYY']))
  })
})

describe('the numbers in the words', () => {
  it('are the ones the code charges and gives', () => {
    for (const words of [COUPLE_WORDS.en, COUPLE_WORDS.ko]) {
      expect(words.counselorPrice).toContain(String(SIGNUP_BONUS_CREDITS))
      expect(words.credits.rule).toContain(String(REFERRER_CREDITS))
      expect(words.credits.rule).toContain(String(REFEREE_CREDITS))
    }
    expect(CREDIT_COSTS.compatibilityTurn).toBe(1)
    expect(COUPLE_WORDS.en.counselorPrice).toMatch(/one credit/)
    expect(COUPLE_WORDS.ko.counselorPrice).toMatch(/1크레딧/)
  })

  it('and nobody uses an old name for a credit', () => {
    expect(JSON.stringify(COUPLE_WORDS)).not.toMatch(/token|coin|토큰|코인/i)
  })
})
