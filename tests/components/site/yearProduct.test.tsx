/**
 * What /2027 sells has two forms (TWO_REPORTS). Every page that names it says the right one:
 * About, the FAQ, the prices, the list of free things and the next step. For a report somebody shared
 * see tests/app/shared and tests/app/api/share.
 */
import { cleanup } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  usePathname: () => '/about',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({ get: () => undefined })),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: null, status: 'unauthenticated' }),
}))
vi.mock('@/app/pricing/PricingPageClient', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn() }))

import { aboutWords } from '@/app/about/words'
import { faqWords } from '@/app/faq/words'
import FreeFunnelHub from '@/app/free/page'
import PricingPage from '@/app/pricing/page'
import { NextStep } from '@/components/site/NextStep'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { showPage } from '../../helpers/sitePage'

const LOCALES = ['en', 'ko'] as const
const words = () =>
  LOCALES.map((locale) =>
    JSON.stringify([
      aboutWords(locale, true),
      faqWords(locale, { yearOpen: true, emailCode: false }),
    ])
  )
const pages = async () => {
  const out: string[] = []
  for (const page of [
    await PricingPage(),
    await FreeFunnelHub(),
    ...LOCALES.map((locale) => <NextStep key={locale} topic="year" locale={locale} />),
  ]) {
    out.push(showPage(page).textContent ?? '')
    cleanup()
  }
  return out
}

/** The words of the 2027 calendar: true only while that is what is sold. */
const CALENDAR = /key weeks|marked days|2027 calendar|2027 달력|2027년 달력|중요한 주|중요한 몇 주/

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('what /2027 sells', () => {
  it('is the calendar while the switch is off', async () => {
    vi.stubEnv('TWO_REPORTS', '')
    for (const text of [...words(), ...(await pages())]) expect(text).toMatch(CALENDAR)
  })

  it('is the report with the switch on, for the same price', async () => {
    vi.stubEnv('TWO_REPORTS', 'on')
    const said = [...words(), ...(await pages())]
    for (const text of said) expect(text).not.toMatch(CALENDAR)
    const all = said.join('\n')
    expect(all).toContain('Your whole 2027 report')
    expect(all).toContain('나의 2027 리포트 전체')
    expect(all).toContain(`The whole 2027 report costs ${CREDIT_COSTS.yearReport} credits.`)
  })

  it('is named nowhere while /2027 is closed, whatever the switch says', async () => {
    vi.stubEnv('TWO_REPORTS', 'on')
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    for (const text of await pages()) expect(text).not.toContain('2027')
  })
})
