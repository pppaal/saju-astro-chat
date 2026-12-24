/** /faq: true answers, live links, both languages, and search engines read what people read. */
import { cleanup } from '@testing-library/react'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import FaqPage from '@/app/faq/page'
import { faqWords } from '@/app/faq/words'
import { answerText, type AnswerBlock } from '@/components/site/Answer'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { BONUS_CREDIT_EXPIRATION_MONTHS, CREDIT_PACKS } from '@/lib/config/pricing'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'
import { FREE_TOOL_PATHS } from '@/lib/free/freeToolPaths'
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
vi.mock('next/navigation', () => ({ usePathname: vi.fn(() => '/faq') }))
vi.mock('next-auth/react', () => ({
  useSession: vi.fn(() => ({ data: null, status: 'unauthenticated' })),
  signIn: vi.fn(),
  signOut: vi.fn(),
  getProviders: vi.fn(async () => ({})),
}))

const show = async () => showPage(await FaqPage()).querySelector('main') as HTMLElement

/** What the page answers, by the name of the question. */
const answers = async (): Promise<Record<string, string>> =>
  Object.fromEntries(
    questionsOnPage(await show()).map(({ question, answer }) => [question, answer])
  )

/** Every word of the files in a folder, to check that a screen still says what the FAQ says it does. */
const wordsIn = (folder: string) =>
  readdirSync(join(process.cwd(), folder), { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => readFileSync(join(process.cwd(), folder, file), 'utf8'))
    .join('\n')

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('/faq', () => {
  it('tells search engines every question, word for word as the page shows it', async () => {
    const page = await show()
    const forSearch = questionsForSearchEngines(page)
    expect(forSearch).toEqual(questionsOnPage(page))
    const names = forSearch.map(({ question }) => question)
    expect(new Set(names).size).toBe(names.length)
    // The four that search engines know from before.
    expect(names).toEqual(
      expect.arrayContaining([
        'How accurate is DestinyPal?',
        'What is the Destiny Counselor?',
        'Is my data secure?',
        'What payment methods are accepted?',
      ])
    )
  })

  it('leads to pages that exist, and each topic to its questions', async () => {
    const page = await show()
    const hrefs = linksIn(page)
    expect(deadLinks(hrefs)).toEqual([])
    expect(hrefs).toEqual(
      expect.arrayContaining(['/calendar', '/pricing', '/policy/refund', '/policy/privacy'])
    )
    expect(hrefs.at(-1)).toBe('/contact')
    const topics = hrefs.filter((href) => href.startsWith('#'))
    expect(topics.length).toBeGreaterThan(1)
    for (const topic of topics) expect(page.querySelector(`${topic} details`), topic).toBeTruthy()
  })

  it('states the credit costs, prices and expiry the code uses', async () => {
    const say = await answers()
    const { counselorTurn, compatibilityTurn, tarotReading, tarotFollowup, yearReport } =
      CREDIT_COSTS

    expect(say['What is the Destiny Counselor?']).toContain(`uses ${counselorTurn} credit.`)
    expect(say['How does compatibility work?']).toContain(`for ${compatibilityTurn} credit each`)
    expect(say['How does a tarot reading work?']).toContain(
      `for ${tarotFollowup} credit a question`
    )
    expect(say['What is the 2027 calendar?']).toContain(`costs ${yearReport} credits, once`)
    expect(say['How do credits work?']).toBe(
      [
        'Credits pay for these:',
        `A question to a counselor: ${counselorTurn} credit;`,
        `A tarot reading: ${tarotReading.small} or ${tarotReading.large} credits;`,
        `A question about that reading: ${tarotFollowup} credit;`,
        `Your whole 2027 calendar: ${yearReport} credits.`,
        `A tarot reading costs ${tarotReading.large} credits when you draw ${tarotReading.largeSpreadMinCards} cards or more.`,
        'You see the price before you draw.',
      ].join(' ')
    )
    for (const { credits, pricing, firstPurchaseOnly } of Object.values(CREDIT_PACKS)) {
      const line = `${credits} credits: $${pricing.usd}`
      if (firstPurchaseOnly) expect(say['How much do credits cost?']).not.toContain(line)
      else expect(say['How much do credits cost?']).toContain(line)
    }
    expect(say['How long do credits last?']).toContain(
      `Credits you buy last ${BONUS_CREDIT_EXPIRATION_MONTHS} months.`
    )
    expect(say['How long do credits last?']).toContain(
      `The ${SIGNUP_BONUS_CREDITS} free credits you get when you join last ${SIGNUP_BONUS_VALID_DAYS} days.`
    )
  })

  it('names every free page, and calls nothing free that is not', async () => {
    const page = await show()
    const free = [...page.querySelectorAll('details')].find(
      (details) =>
        details.querySelector('summary')?.textContent === 'What can I use without paying?'
    ) as HTMLElement
    expect(linksIn(free).sort()).toEqual([...FREE_TOOL_PATHS].sort())
    expect(page.textContent).not.toMatch(/all reports are free|extended yearly|fully refundable/i)
  })

  it('gives the refund rules of the refund policy', async () => {
    const say = (await answers())['Can I get a refund?']
    const policy = readFileSync(join(process.cwd(), 'src/app/policy/refund/page.tsx'), 'utf8')
    expect(policy).toContain('within 7 days of purchase')
    expect(say).toContain('in the last 7 days and haven’t used any of its credits')
    expect(policy).toContain('~3.5% + ₩300')
    expect(say).toContain('about 3.5% plus 300 Korean won')
    expect(policy).toContain('5-10 business days')
    expect(say).toContain('in 5 to 10 business days')
  })

  it('says what is kept, and what stays when an account is deleted', async () => {
    const say = await answers()
    const code = (file: string) => readFileSync(join(process.cwd(), file), 'utf8')

    expect(code('src/lib/db/dataRetention.ts')).toContain('natalCacheDays: 180')
    expect(say['Is my data secure?']).toContain('without a name for up to six months')
    expect(code('src/lib/tarot/shareLink.ts')).toContain('SHARE_TTL_SECONDS = 90 * 24 * 60 * 60')
    expect(say['How do I delete my account?']).toContain('keep working for up to 90 days')
    // The day the deletion takes the photo along, this answer loses its last sentence.
    expect(code('src/app/api/me/account/route.ts')).not.toMatch(/vercel\/blob|photo/i)
    expect(say['How do I delete my account?']).toContain('If you uploaded a photo, write to us')
  })

  it('names buttons and headings the way the screens do', async () => {
    const say = await answers()
    const onScreen: [question: string, names: string[], folder: string][] = [
      ['Can I get a refund?', ['Purchase history', 'Refund'], 'src/app/profile'],
      ['How do I delete my account?', ['Delete account'], 'src/app/profile'],
      ['Can I see my earlier readings?', ['Past chats'], 'src/components/destiny-map'],
    ]
    for (const [question, names, folder] of onScreen) {
      const words = wordsIn(folder)
      for (const name of names) {
        expect(say[question]).toContain(name)
        expect(words.includes(name), `${folder} says ${name}`).toBe(true)
      }
    }
  })

  it('knows no password: Google, and a code by email only when that is switched on', async () => {
    const answer = (await answers())['How do I reset my password?']
    expect(answer).toContain('There’s no DestinyPal password. You sign in with Google.')
    expect(answer).not.toContain('email')
    const withCode = faqWords('en', { yearOpen: true, emailCode: true })
    expect(JSON.stringify(withCode)).toContain('with Google, or with a code we email you')
  })

  it('does not claim a Korean site while the product ships English-only', async () => {
    expect((await answers())['Is DestinyPal available in my language?']).toMatch(
      /^The site is in English\. You can ask the counselors in another language/
    )
  })

  it('does not name the 2027 pages while they are switched off', async () => {
    expect(linksIn(await show())).toContain('/2027')
    cleanup()
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    const page = await show()
    expect(page.textContent).not.toContain('2027')
    expect(linksIn(page)).not.toContain('/2027')
  })

  it('says the same in Korean: same topics, questions and links', () => {
    const on = { yearOpen: true, emailCode: true }
    const [en, ko] = [faqWords('en', on), faqWords('ko', on)]
    const links = (answer: readonly AnswerBlock[]) =>
      answer
        .flat()
        .flatMap((text) => text.match(/\]\([^)]+\)/g) ?? [])
        .sort()

    expect(ko.groups.map(({ id, questions }) => [id, questions.length])).toEqual(
      en.groups.map(({ id, questions }) => [id, questions.length])
    )
    const [enQuestions, koQuestions] = [en, ko].map(({ groups }) =>
      groups.flatMap(({ questions }) => questions)
    )
    enQuestions.forEach(({ title, answer }, i) => {
      expect(links(koQuestions[i].answer), title).toEqual(links(answer))
      expect(koQuestions[i].title).toMatch(/[가-힣]/)
      expect(answerText(koQuestions[i].answer)).toMatch(/[가-힣]/)
    })
    expect(JSON.stringify(en)).not.toMatch(/[가-힣]/)
  })
})
