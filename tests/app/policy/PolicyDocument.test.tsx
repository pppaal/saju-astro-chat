/** The policies: every legal word is on the page, every section keeps its address, every link leads somewhere. */
import { cleanup } from '@testing-library/react'
import type { ReactElement, ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PolicyDocument, { type PolicyDocumentProps } from '@/app/policy/_components/PolicyDocument'
import { readPolicyText, splitLabel } from '@/app/policy/_components/policyText'
import * as privacyLayout from '@/app/policy/privacy/layout'
import PrivacyPage from '@/app/policy/privacy/page'
import * as refundLayout from '@/app/policy/refund/layout'
import RefundPage from '@/app/policy/refund/page'
import * as termsLayout from '@/app/policy/terms/layout'
import TermsPage from '@/app/policy/terms/page'
import { SUPPORT_EMAIL } from '@/lib/config/contact'
import { deadLinks, linksIn, showPage } from '../../helpers/sitePage'

const site = vi.hoisted(() => ({ locale: 'en' as 'en' | 'ko' }))

// Korean is switched off on the site. It is on here, so that both texts are checked.
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...original, ...original.createLocalePolicy(true) }
})
vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers({ 'x-locale': site.locale })),
  cookies: vi.fn(),
}))
vi.mock('next/navigation', () => ({ usePathname: vi.fn(() => '/policy/terms') }))
vi.mock('next-auth/react', () => ({
  useSession: vi.fn(() => ({ data: null, status: 'unauthenticated' })),
  signIn: vi.fn(),
  signOut: vi.fn(),
  getProviders: vi.fn(async () => ({})),
}))

/** Links from outside point at these addresses, so they stay as they are. */
const POLICIES = {
  terms: {
    page: TermsPage,
    layout: termsLayout,
    titles: { en: 'Terms of Service', ko: '이용약관' },
    since: '2026-05-27',
    ids: 'agreement definitions eligibility service acceptable-use ip billing disclaimer third-party conduct privacy termination changes dispute indemnification misc contact',
  },
  privacy: {
    page: PrivacyPage,
    layout: privacyLayout,
    titles: { en: 'Privacy Policy', ko: '개인정보처리방침' },
    since: '2026-12-25',
    ids: 'overview information-we-collect how-we-collect how-we-use retention ai-provider-copies sharing international-transfers rights cookies security children controller-and-complaints adsense changes',
  },
  refund: {
    page: RefundPage,
    layout: refundLayout,
    titles: { en: 'Refund and Payment Policy', ko: '환불 및 결제 정책' },
    since: '2026-05-27',
    ids: 'overview credit-pack-purchases ai-reading-no-refunds exceptions chargebacks termination price-changes consumer-rights contact',
  },
}
type Name = keyof typeof POLICIES
const names = Object.keys(POLICIES) as Name[]
const everyPage = names.flatMap((name) =>
  (['en', 'ko'] as const).map((locale) => ({ name, locale }))
)

const propsOf = (name: Name) => (POLICIES[name].page() as ReactElement<PolicyDocumentProps>).props

async function show(name: Name, locale: 'en' | 'ko' = 'en') {
  site.locale = locale
  const page = showPage(await PolicyDocument(propsOf(name)))
  return page.querySelector('main') as HTMLElement
}

/** The legal text without what only gives it a shape: white space and the stars around bold words. */
const bare = (text: string | null) => (text ?? '').replace(/\*\*|\s+/g, '')

/** A piece of the page as it stands in the source: with the marks in front of the points of a list. */
function asWritten(node: Node, mark?: string): string {
  if (!(node instanceof Element) || !node.matches('ul, ol, li')) return node.textContent ?? ''
  if (node.matches('li')) {
    return mark + [...node.childNodes].map((child) => asWritten(child, '•')).join('')
  }
  return [...node.children]
    .map((li, i) => asWritten(li, node.matches('ol') ? `${i + 1}.` : (mark ?? '-')))
    .join('')
}

/** Everything under a headline, up to the next one. The last line of the page stands on its own. */
function under(headline: Element): string {
  const pieces: Element[] = []
  let next = headline.nextElementSibling
  for (; next && next.tagName !== 'H2'; next = next.nextElementSibling) pieces.push(next)
  if (!next) pieces.pop()
  return pieces.map((piece) => asWritten(piece)).join('')
}

const headlines = (main: HTMLElement) => [...main.querySelectorAll('h2[id]')]

afterEach(() => {
  cleanup()
  site.locale = 'en'
})

describe('the policies', () => {
  it.each(everyPage)('$name in $locale says every word of its text, in order', async (page) => {
    const { name, locale } = page
    const main = await show(name, locale)
    const { sections, effectiveDate } = propsOf(name)

    expect(main.querySelector('h1')).toHaveTextContent(POLICIES[name].titles[locale])
    headlines(main).forEach((headline, i) => {
      const { title, titleKo, body, bodyKo } = sections[i]
      expect(headline.textContent).toBe(locale === 'ko' ? titleKo : title)
      expect(bare(under(headline))).toBe(bare(locale === 'ko' ? bodyKo : body))
    })
    expect(main.querySelector('article > div:last-child > p:last-child')).toHaveTextContent(
      `${locale === 'ko' ? '부칙' : 'Addendum'}: ${effectiveDate}`
    )
  })

  it.each(names)('%s keeps the address of every section', async (name) => {
    const ids = headlines(await show(name)).map(({ id }) => id)
    expect(ids).toEqual(POLICIES[name].ids.split(' '))
  })

  it.each(everyPage)(
    '$name in $locale lists what it holds, beside and above the text',
    async (page) => {
      const main = await show(page.name, page.locale)
      const want = headlines(main).map(({ id, textContent }) => [`#${id}`, textContent])
      const lists = [...main.querySelectorAll('nav')].map((nav) =>
        [...nav.querySelectorAll('a')].map((a) => [a.getAttribute('href'), a.textContent])
      )
      expect(lists).toEqual([want, want])
    }
  )

  it.each(names)('%s hides nothing but that list', async (name) => {
    const folds = [...(await show(name)).querySelectorAll('details')]
    expect(folds.map((fold) => fold.parentElement?.tagName)).toEqual(['NAV'])
  })

  it.each(everyPage)('$name in $locale says from when it counts and whom to ask', async (page) => {
    const main = await show(page.name, page.locale)
    const date = `${page.locale === 'ko' ? '시행일' : 'Effective date'}: ${POLICIES[page.name].since}`
    expect(main.querySelector('h1')?.parentElement).toHaveTextContent(date)
    expect(main.querySelector('h1')?.parentElement?.querySelector('a')).toHaveAttribute(
      'href',
      `mailto:${SUPPORT_EMAIL}`
    )
  })

  it.each(everyPage)('$name in $locale has no dead link', async ({ name, locale }) => {
    expect(deadLinks(linksIn(await show(name, locale)))).toEqual([])
  })

  it('turns the addresses in the text into links, and only the address', async () => {
    const terms = linksIn(await show('terms'))
    expect(terms).toContain('https://destinypal.com/policy/privacy')
    expect(terms).toContain('https://www.google.com/settings/ads')
    cleanup()
    const refund = linksIn(await show('refund', 'ko'))
    expect(refund).toEqual(expect.arrayContaining(['/contact', '/policy/privacy', '/policy/terms']))
    expect(refund.filter((href) => href.startsWith('mailto:'))).toEqual(
      refund.filter((href) => href === `mailto:${SUPPORT_EMAIL}`)
    )
  })

  it('refund starts with the three lines most people look for', async () => {
    for (const locale of ['en', 'ko'] as const) {
      const card = (await show('refund', locale)).querySelector('article > div') as HTMLElement
      expect(card.querySelector('h2')).toHaveTextContent(
        locale === 'ko' ? '빠른 요약' : 'Quick summary'
      )
      expect([...card.querySelectorAll('li')].map((li) => li.textContent)).toEqual(
        propsOf('refund').quickSummary?.[locale]
      )
      cleanup()
    }
  })

  it.each(names)('%s tells search engines the same address twice', async (name) => {
    const { layout } = POLICIES[name]
    const address = `${process.env.NEXT_PUBLIC_BASE_URL}/policy/${name}`
    const { alternates } = await layout.generateMetadata()
    expect(alternates?.canonical).toBe(address)

    const page = showPage(layout.default({ children: null as ReactNode }))
    const data = JSON.parse(page.querySelector('script')?.textContent ?? '{}')
    expect(data).toMatchObject({ '@type': 'WebPage', url: address })
  })
})

describe('readPolicyText', () => {
  it('finds headlines, paragraphs, lists and smaller lists', () => {
    const text = [
      'First line.',
      'Second line.',
      '',
      'A) A part:',
      '- one, including:',
      '  • small one',
      '  • small two',
      '  and the end of one.',
      '- two',
      '  goes on.',
      '',
      'Operator (Act §13)',
      '- three',
      '',
      '1. first',
      '2. second',
    ].join('\n')
    expect(readPolicyText(text)).toEqual([
      { kind: 'text', text: 'First line.' },
      { kind: 'text', text: 'Second line.' },
      { kind: 'headline', text: 'A) A part:' },
      {
        kind: 'list',
        numbered: false,
        points: [
          ['one, including:', ['small one', 'small two'], 'and the end of one.'],
          ['two goes on.'],
        ],
      },
      { kind: 'headline', text: 'Operator (Act §13)' },
      { kind: 'list', numbered: false, points: [['three']] },
      { kind: 'list', numbered: true, points: [['first'], ['second']] },
    ])
  })
})

describe('splitLabel', () => {
  it.each([
    ['Refund method: original card', 'Refund method:'],
    ['EU Representative (GDPR Art.27): none', 'EU Representative (GDPR Art.27):'],
    ['Other rules:', 'Other rules:'],
  ])('%s opens with a label', (text, label) => {
    expect(splitLabel(text)).toEqual([label, text.slice(label.length)])
  })

  it.each([
    'No label here.',
    'A sentence. Then one with a colon: here',
    'Features (for example: this one) are free.',
    'https://destinypal.com is the address: yes',
    'If your account is closed because of a broken rule, this holds:',
  ])('%s does not', (text) => {
    expect(splitLabel(text)).toEqual(['', text])
  })
})
