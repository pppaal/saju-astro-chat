/** The ways to the yearly pages: one line on our older pages, and the list that search engines read. */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/fortune',
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error('404')
  },
  permanentRedirect: (to: string) => {
    throw new Error(`forever to ${to}`)
  },
}))
vi.mock('@/app/fortune/fortuneToday', () => ({
  fortuneToday: async () => ({
    now: new Date('2027-01-08T17:00:00Z'),
    locale: 'en',
    zone: { timeZone: 'America/New_York', source: 'default' },
    ymd: { y: 2027, m: 1, d: 8 },
  }),
}))

import PairPage from '@/app/compatibility/zodiac/[pair]/page'
import DailyAnimalPage from '@/app/fortune/[animal]/page'
import DailyPage from '@/app/fortune/page'
import sitemap from '@/app/sitemap'
import { YearLinks } from '@/components/zodiacYear/YearLinks'
import { blogPosts } from '@/data/blog-posts'
import { yearFacts } from '@/lib/zodiacYear/facts'
import { dayText, timeText } from '@/lib/zodiacYear/format'
import { HUB_PATH, IN_SEARCH, SHEET_PATH, TABLE_PATH, animalPath } from '@/lib/zodiacYear/paths'
import { zodiacYearPages } from '@/lib/zodiacYear/sitemap'
import { YEAR_ANIMALS } from '@/lib/zodiacYear/types'

/** The links to the yearly pages on a page, as "address: words". */
function ways(page: React.ReactElement): string[] {
  const doc = new DOMParser().parseFromString(renderToStaticMarkup(page), 'text/html')
  return [...doc.querySelectorAll(`a[href^="${HUB_PATH}"]`)].map(
    (link) => `${link.getAttribute('href')}: ${link.textContent}`
  )
}

describe('one line on the older pages', () => {
  it('a daily page leads to the year of its animal', async () => {
    const open = (animal: string) => DailyAnimalPage({ params: Promise.resolve({ animal }) })
    expect(ways(await open('rabbit'))).toEqual([
      '/korean-zodiac/rabbit: The Rabbit in 2027, month by month',
    ])
    // The daily page says Sheep, the yearly one Goat.
    expect(ways(await open('sheep'))).toEqual([
      '/korean-zodiac/goat: The Goat (Sheep) in 2027, month by month',
    ])
  })

  it('the page with all twelve leads to the hub', async () => {
    expect(ways(await DailyPage())).toEqual([
      '/korean-zodiac: Year of the Goat 2027: all twelve animals, month by month',
    ])
  })

  it('a pair leads to both animals, two of a kind to one', async () => {
    const open = (pair: string) => PairPage({ params: Promise.resolve({ pair }) })
    expect(ways(await open('ox-sheep'))).toEqual([
      '/korean-zodiac/ox: The Ox in 2027',
      '/korean-zodiac/goat: The Goat (Sheep) in 2027',
    ])
    expect(ways(await open('dog-dog'))).toEqual([
      '/korean-zodiac/dog: The Dog in 2027, month by month',
    ])
  })

  it('is gone when the year is over and the next one isn’t written', () => {
    const on = (day: string) => <YearLinks of={['rat']} locale="en" now={new Date(day)} />
    expect(ways(on('2028-02-04T07:30:00Z'))).toHaveLength(1)
    expect(ways(on('2028-02-04T07:32:00Z'))).toHaveLength(0)
  })

  it('leads to the hub from a page that names no animal we know', () => {
    const now = new Date('2027-01-08T17:00:00Z')
    expect(ways(<YearLinks of={['unicorn']} locale="en" now={now} />)[0]).toContain(`${HUB_PATH}: `)
  })
})

describe('the list for search engines', () => {
  const base = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
  const listed = new Map(sitemap().map(({ url, lastModified }) => [url, lastModified]))

  it('has the hub, the sheet and the animals that may be found, with the day of their last change', () => {
    const pages = zodiacYearPages(new Date('2027-01-08T17:00:00Z'))
    expect(pages.map(({ path }) => path)).toEqual([
      HUB_PATH,
      SHEET_PATH,
      ...IN_SEARCH.map(animalPath),
    ])
    for (const { path, day } of pages) expect(listed.get(`${base}${path}`)).toBe(day)
  })

  it('has no page that asks not to be found', () => {
    const waiting = YEAR_ANIMALS.filter((animal) => !IN_SEARCH.includes(animal)).map(animalPath)
    for (const path of [...waiting, TABLE_PATH]) expect(listed.has(`${base}${path}`)).toBe(false)
  })
})

describe('sentences in our articles', () => {
  const article = (slug: string) => blogPosts.find((post) => post.slug === slug)!

  it('the saju guide gives the start of the year that the engine gives', () => {
    const { startsSaju, china } = yearFacts(2027)
    const { content, contentKo } = article('what-is-saju-four-pillars-destiny')
    const [day, time] = [
      dayText(startsSaju.newYork.day, 'en', { weekday: true }),
      timeText(startsSaju.newYork, 'en'),
    ].map((words) => words.replace('\u00a0', ' '))
    expect(content).toContain(`begins on ${day}, at ${time} in New York`)
    const days = Date.parse(china.first) - Date.parse(startsSaju.newYork.day)
    expect(days / 86_400_000).toBe(3)
    expect(content).toContain('three days before Lunar New Year')
    expect(contentKo).toContain('2월 3일 수요일 저녁 8시 46분')
    expect(contentKo).toContain('음력설(2월 6일)보다 사흘')
  })

  it.each([
    ['what-is-saju-four-pillars-destiny', HUB_PATH],
    ['free-saju-reading-guide', `${HUB_PATH}#find`],
    ['destiny-map-life-blueprint-guide', HUB_PATH],
    ['jeongmi-day-pillar-fire-goat', animalPath('goat')],
  ])('%s leads to the year in both languages', (slug, path) => {
    const { content, contentKo } = article(slug)
    expect(content).toContain(`](${path})`)
    expect(contentKo).toContain(`](${path})`)
  })

  it('of the sixty day pillars only the Fire Goat is also the pair of 2027', () => {
    const pillars = blogPosts.filter(({ slug }) => slug.includes('-day-pillar-'))
    expect(pillars).toHaveLength(60)
    const withYear = pillars.filter(({ content }) => content.includes('2027'))
    expect(withYear.map(({ slug }) => slug)).toEqual(['jeongmi-day-pillar-fire-goat'])
  })
})
