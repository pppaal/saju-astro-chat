/** The report on paper, made by the page itself for made-up people: every fact is there, in good order. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ReportView, type ReportViewProps } from '@/components/report/paper/ReportView'
import { ToastProvider } from '@/components/ui/Toast'
import { I18nProvider } from '@/i18n/I18nProvider'
import { firstSentence, KNOWN_AREAS } from '@/lib/report/facts/themeFacts'
import { openReport } from '../../../app/integrated-report/openReport'
import { axe } from '../../../a11y/axe-helper'

// Korean is switched off for visitors. Its words have to be right all the same.
vi.mock('@/i18n/localeSwitch', async (original) => {
  const real = await original<typeof import('@/i18n/localeSwitch')>()
  return { ...real, ...real.createLocalePolicy(true) }
})
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/integrated-report',
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null }),
  signIn: vi.fn(),
}))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn(), recordTiming: vi.fn() }))

const NOW = new Date('2026-12-23T17:00:00Z')
const MIA = {
  name: 'Mia',
  date: '1992-04-08',
  time: '09:30',
  gender: 'female',
  place: 'Austin, Texas',
  lat: '30.2672',
  lng: '-97.7431',
  tz: 'America/Chicago',
  lang: 'en',
}
/** Neither time nor place nor name. The zone is the one of the phone. */
const SAM = {
  date: '1988-11-22',
  tu: '1',
  gender: 'male',
  tz: 'America/New_York',
  lang: 'en',
}
/** A planet in one of the 12 areas of life, which takes a birth time and a city to know. */
const PLACED = /Placidus|, \d+(?:st|nd|rd|th) house|matters of/
/** Thirteen years old at NOW. */
const AVA = { ...MIA, name: 'Ava', date: '2013-12-30' }

function propsOf(node: ReactNode): ReportViewProps | null {
  if (Array.isArray(node)) return node.map(propsOf).find(Boolean) ?? null
  if (!isValidElement(node)) return null
  const el = node as ReactElement<{ children?: ReactNode }>
  return el.type === ReportView
    ? (el.props as unknown as ReportViewProps)
    : propsOf(el.props.children)
}

async function show(who: Record<string, string>, change?: (data: ReportViewProps['data']) => void) {
  const props = propsOf(await openReport(who)) as ReportViewProps
  change?.(props.data)
  const view = render(
    <I18nProvider initialLocale={props.lang}>
      <ToastProvider>
        <ReportView {...props} />
      </ToastProvider>
    </I18nProvider>
  )
  return { ...view, ...props, text: textOf(view.container) }
}
/** The words of the page, without header and footer and without the marks that only keep a line together. */
const textOf = (page: HTMLElement) =>
  page.querySelector('main')?.textContent?.replace(/\u2060/g, '') ?? ''
const headings = (level: number) =>
  screen.getAllByRole('heading', { level }).map((h) => h.textContent?.replace(/\u2060/g, ''))

beforeEach(() => {
  // Only the clock: the page asks it whether somebody is under fourteen.
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the report', () => {
  it('starts with the person, goes on with the life and ends with where it comes from', async () => {
    const { container } = await show(MIA)
    expect(headings(1)).toEqual(['Your report'])
    const [type, ...others] = headings(2)
    expect(type).toMatch(/^Your type: \S/)
    expect(others).toEqual([
      'In short',
      'Your life, theme by theme',
      'How to live with it',
      'Want to talk it through?',
      'Where this comes from',
      'Invite a friend',
    ])
    expect(screen.getByText('Born April 8, 1992, 9:30 AM')).toBeVisible()
    // Folded, apart from the first theme: the page is short, and nothing is missing.
    const open = [...container.querySelectorAll('details')].filter((d) => d.open)
    expect(open.map((d) => d.querySelector('summary')?.textContent)).toEqual(['Who you are'])
    expect((await axe(container)).violations).toEqual([])
  })

  it('leaves no fact out', async () => {
    const { text, data, cross } = await show(MIA)
    const { hour, day, month, year } = data.saju.pillars
    for (const { stem, branch } of [hour, day, month, year]) expect(text).toContain(stem + branch)
    const { planets, houses, aspects } = data.astro
    expect(planets.length).toBeGreaterThanOrEqual(10)
    expect(houses).toHaveLength(12)
    // Each angle once, with its number.
    expect(text.match(/\d\.\d°/g)).toHaveLength(aspects.length)
    // Every sentence of every reading, folded or not, with typographic quotes.
    const plain = (words: string) =>
      words.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/ · /g, ', ').replace(/\s+/g, '')
    for (const row of cross.rows) {
      expect(KNOWN_AREAS).toContain(row.key)
      const { first, rest } = firstSentence(row.reason)
      expect(plain(text), row.key).toContain(plain(first))
      expect(plain(text), row.key).toContain(plain(rest))
    }
  })

  it('shows no engineer words, no small pictures and no Chinese sign without its sound', async () => {
    const { text } = await show(MIA)
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(text).not.toMatch(/undefined|null|NaN|\[object/)
    expect(text).not.toMatch(/[가-힣]/)
    expect(text).not.toMatch(/\([\p{Script=Han}\s]+\)/u)
  })

  it('prints nothing the visitor did not type, and says what an unknown time leaves out', async () => {
    const { text, container } = await show(SAM)
    expect(text).not.toMatch(/Seoul|Client/)
    expect(screen.getByText('Born November 22, 1988')).toBeVisible()
    expect(text).toContain('Not known')
    // The hour pillar, the rising sign and the areas of life hang on the minute.
    expect(text).toContain('We left out what needs your birth time')
    expect(text).toContain('The hour pillar needs your birth time.')
    expect(text.match(/This sign needs your birth time/g)).toHaveLength(2)
    expect(text).toContain('Which planet stands in which area needs your birth time and place.')
    expect(text).not.toMatch(PLACED)
    expect((await axe(container)).violations).toEqual([])
  })

  it('needs a city for the areas of life, even when the birth time is known', async () => {
    const { text } = await show(MIA)
    expect(text).toMatch(PLACED)
    cleanup()

    const { date, time, gender, tz, lang } = MIA
    const nowhere = (await show({ date, time, gender, tz, lang })).text
    expect(nowhere).toContain('Born April 8, 1992, 9:30 AM')
    expect(nowhere).toContain('Which planet stands in which area needs your birth time and place.')
    expect(nowhere).not.toMatch(PLACED)
  })

  it('names both signs of a planet that changed its sign on a day without an hour', async () => {
    const signs: Record<string, object> = {
      Sun: { from: 'Sco', to: 'Sag', at: '08:05' },
      Moon: { from: 'Ari', to: 'Tau', at: '15:10' },
    }
    const { text } = await show(SAM, ({ astro }) => {
      for (const planet of astro.planets) Object.assign(planet, { signs: signs[planet.name] })
    })
    expect(text).toContain('your Sun and Moon changed sign on the day you were born')
    expect(text).toContain('Scorpio or Sagittarius')
    expect(text).toContain('Aries or Taurus')
    expect(text).toMatch(/Your Moon moved from Aries to Taurus at about 3:10 PM .*born after, as/)
    expect(text).not.toContain('your Moon comes through as')

    cleanup()
    expect((await show(SAM)).text).not.toMatch(/changed sign|settles which/)
  })

  it('says nothing about love or money to somebody under fourteen', async () => {
    await show(AVA)
    const themes = headings(4)
    expect(themes).toContain('Identity')
    expect(themes).not.toContain('Love and attraction')
    expect(themes).not.toContain('Money')
  })

  it('has a way to correct the birthday, and tells nobody the address before it is used', async () => {
    const { query } = await show(MIA)
    const change = screen.getByRole('link', { name: 'Change the birthday' })
    expect(change).toHaveAttribute('href', `/integrated-report?edit=1&${query}`)
    expect(query).toContain('date=1992-04-08')
  })

  it('takes the chart of this page along to the counselor', async () => {
    await show(MIA)
    const ask = screen.getByRole('link', { name: 'Ask the counselor' })
    expect(ask.getAttribute('href')).toContain('/destiny-counselor')
    ask.addEventListener('click', (event) => event.preventDefault())
    fireEvent.click(ask)
    expect(JSON.stringify({ ...sessionStorage }) + ask.getAttribute('href')).toContain('1992-04-08')
  })

  it('speaks Korean from the first line to the last', async () => {
    const { text } = await show({ ...MIA, name: '미아', place: '오스틴', lang: 'ko' })
    expect(headings(2)[1]).toMatch(/[가-힣]/)
    // Names of places and of the house method stay as they are.
    const left = text.replace(/America\/Chicago|Placidus|DestinyPal|ASC|MC/g, '')
    expect(left.match(/[A-Za-z]{4,}/g) ?? []).toEqual([])
  })
})
