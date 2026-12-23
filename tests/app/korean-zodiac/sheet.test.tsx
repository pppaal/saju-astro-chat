/** The sheet to print for a class or a library: right days, all twelve animals, nothing for sale. */
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/korean-zodiac/sheet',
  useSearchParams: () => new URLSearchParams(),
}))

import ZodiacYearSheetPage, { generateMetadata } from '@/app/korean-zodiac/sheet/page'
import KoreanZodiacPage from '@/app/korean-zodiac/page'
import { ANIMAL_NAMES } from '@/lib/zodiacYear/animals'
import { yearFacts } from '@/lib/zodiacYear/facts'
import { HUB_PATH, SEARCH_PATHS, SHEET_PATH } from '@/lib/zodiacYear/paths'
import { YEAR_ANIMALS } from '@/lib/zodiacYear/types'
import { WORDS } from '@/lib/zodiacYear/words'
import { SOURCES } from '@/lib/zodiacYear/words/shared'

const open = (page: React.ReactElement) =>
  new DOMParser().parseFromString(renderToStaticMarkup(page), 'text/html').querySelector('main')!
const tidy = (text: string | null) => (text ?? '').replace(/[\s\u00a0]+/g, ' ').trim()

const main = open(await ZodiacYearSheetPage())
const text = tidy(main.textContent)

describe('the sheet to print', () => {
  it('is only true for a year that starts on two days', () => {
    for (const year of Object.keys(WORDS).map(Number)) {
      const { china, korea } = yearFacts(year)
      expect(china.first, `${year}: write another sheet`).not.toBe(korea.first)
    }
  })

  it('gives both days and the reason', () => {
    const { china, korea } = yearFacts(2027)
    const days = [...main.querySelectorAll('time')].map((one) => one.getAttribute('datetime'))
    expect(days).toEqual([china.first, korea.first])
    expect(text).toContain('new on Saturday at 11:56 p.m. in Beijing')
    expect(text).toContain('12:56 a.m. and already Sunday')
    expect(text).toContain('1944, 1954, 1958, 1966, 1988, 1997 and 2028')
  })

  it('has a place for each of the twelve, with every birth year up to now', () => {
    const places = [...main.querySelectorAll('ul > li')]
    expect(places.map((one) => one.querySelector('strong')!.textContent)).toEqual(
      YEAR_ANIMALS.map((animal) => ANIMAL_NAMES[animal].en)
    )
    const years = places.flatMap((one) => one.querySelector('p')!.textContent!.split(', '))
    expect(years.map(Number).sort()).toEqual(Array.from({ length: 92 }, (_, i) => 1936 + i))
  })

  it('waits for no picture, or it would be missing on paper', () => {
    expect(main.querySelectorAll('img')).toHaveLength(13)
    expect(main.querySelectorAll('img[loading="lazy"]')).toHaveLength(0)
  })

  it('prints on white, although the root layout writes a dark ground into <html style>', () => {
    const css = readFileSync('src/components/zodiacYear/printSheet.module.css', 'utf8')
    expect(css.slice(css.indexOf('@media print'))).toMatch(
      /:root:has\(\.sheet\) \{\s*color-scheme: light !important;\s*background-color: transparent !important;/
    )
  })

  it('sells nothing: the only links are the hub and the sources', () => {
    const links = [...main.querySelectorAll('a')].map((one) => one.getAttribute('href'))
    expect(links).toEqual([SOURCES.lunarNewYear.href, SOURCES.seollal.href, HUB_PATH])
    expect(text).toContain('destinypal.com/korean-zodiac')
    expect(text).not.toMatch(/[\u3130-\u318f\u4e00-\u9fff\uac00-\ud7af]/)
  })

  it('is a page of its own for search engines, and the hub leads to it', async () => {
    const { title, description, alternates, robots } = await generateMetadata()
    expect(String(title).length).toBeLessThanOrEqual(60)
    expect(description!.length).toBeLessThanOrEqual(155)
    expect(new URL(String(alternates!.canonical)).pathname).toBe(SHEET_PATH)
    expect(robots).not.toMatchObject({ index: false })
    expect(SEARCH_PATHS).toContain(SHEET_PATH)
    expect(open(await KoreanZodiacPage()).querySelector(`a[href="${SHEET_PATH}"]`)).not.toBeNull()
  })
})
