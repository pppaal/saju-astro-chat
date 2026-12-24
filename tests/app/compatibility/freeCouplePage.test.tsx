/** /compatibility/free as a whole: what stands there before anybody types, in both languages. */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FreeCompatibilityPage, { generateMetadata } from '@/app/compatibility/free/page'
import { EXAMPLE } from '@/components/compatibility/couple/example'
import { COUPLE_WORDS } from '@/components/compatibility/couple/words'
import { inviteCardSrc } from '@/lib/compatibility/couplePicture/fields'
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

const readInviter = vi.hoisted(() => vi.fn())
vi.mock('@/app/api/compatibility/couple/links', () => ({ readInviter }))

const address = (invite?: string | string[]) => ({ searchParams: Promise.resolve({ invite }) })
const show = async (invite?: string | string[]) =>
  showPage(await FreeCompatibilityPage(address(invite)))

beforeEach(() => {
  locale.now = 'en'
  readInviter.mockReset()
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

describe('/compatibility/free from an invite', () => {
  const PERSON = {
    name: 'Maya',
    birthDate: '1993-03-14',
    birthTime: '08:20',
    place: { label: 'Boston', latitude: 42.36, longitude: -71.06, timeZone: 'America/New_York' },
  }
  const h1 = (page: HTMLElement) => page.querySelector('h1')?.textContent

  it('names the sender at once, asks for one birthday and tells nothing else about the sender', async () => {
    readInviter.mockResolvedValue({ person: PERSON, kind: 'dating' })
    const props = (await FreeCompatibilityPage(address('abcd1234'))).props
    expect(JSON.stringify(props.landing)).toBe(
      '{"invited":{"token":"abcd1234","name":"Maya","kind":"dating"},"opening":null}'
    )
    const page = await show('abcd1234')
    expect(h1(page)).toBe('Maya is in. Add your birthday.')
    expect(page.textContent).not.toContain('Their birthday')
    expect(page.innerHTML).not.toMatch(/1993|08:20|Boston/)
  })

  it('says that a link is gone, above the whole form', async () => {
    readInviter.mockResolvedValue(null)
    const page = await show('abcd1234')
    expect(page.querySelector('[role=alert]')?.textContent).toMatch(/^That link no longer works\./)
    expect(page.textContent).toContain('Their birthday')
    // Something that was never a link of ours is not even looked up.
    readInviter.mockClear()
    expect((await show('a b')).querySelector('[role=alert]')).toBeTruthy()
    expect(readInviter).not.toHaveBeenCalled()
  })

  it('leaves the question to the browser when the store does not answer', async () => {
    readInviter.mockRejectedValue(new Error('no answer'))
    const { landing } = (await FreeCompatibilityPage(address('abcd1234'))).props
    expect(landing).toEqual({ invited: null, opening: 'open' })
  })

  it('stays out of search engines and looks like itself in a chat, unlike the page itself', async () => {
    readInviter.mockResolvedValue({ person: PERSON, kind: 'dating' })
    const meta = await generateMetadata(address('abcd1234'))
    const seen = { title: 'Maya is in. Add your birthday.' }
    expect(meta).toMatchObject({
      title: { absolute: seen.title },
      robots: { index: false },
      openGraph: seen,
      twitter: { card: 'summary_large_image', ...seen },
    })
    expect(JSON.stringify(meta)).not.toMatch(/1993|08:20|Boston|dating/i)
    expect(await generateMetadata(address())).toEqual({})
  })

  it.each([
    ['is gone', async () => null],
    ['cannot be looked up', async () => Promise.reject(new Error('no answer'))],
  ])('has a preview without a name when the link %s', async (_what, answer) => {
    readInviter.mockImplementation(answer)
    const { title } = await generateMetadata(address('abcd1234'))
    expect(title).toEqual({ absolute: 'One birthday is in. Add yours.' })
  })

  it.each(['en', 'ko'] as const)('has a picture for a chat that is really there (%s)', (lang) => {
    const file = readFileSync(path.join(process.cwd(), 'public', inviteCardSrc(lang)))
    expect(file.subarray(1, 4).toString()).toBe('PNG')
    expect([file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual([1200, 630])
  })
})

it('no waiting screen of its own stands before the page: robots without scripts read only that', () => {
  const file = path.join(process.cwd(), 'src/app/compatibility/free/loading.tsx')
  expect(existsSync(file)).toBe(false)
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
