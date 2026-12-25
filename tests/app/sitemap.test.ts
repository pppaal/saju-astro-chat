/**
 * The list of pages for search engines, with Korean switched on: every page is there twice, as /… and as
 * /ko/…, and both point to each other. How it looks today (English only) is checked in
 * tests/app/ownAddress.guard.test.ts, against the pages themselves.
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})
import sitemap from '@/app/sitemap'

const BASE = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

describe('sitemap with Korean switched on', () => {
  const entries = sitemap()
  const urls = new Set(entries.map((e) => e.url))

  it('holds the home page in both languages', () => {
    expect(urls.has(BASE)).toBe(true)
    expect(urls.has(`${BASE}/ko`)).toBe(true)
  })

  it.each([
    '/2027',
    '/calendar',
    '/calendar/how',
    '/calendar/preview',
    '/compatibility/counselor',
    '/compatibility/free',
    '/destiny',
    '/destiny-counselor',
    '/free',
    '/integrated-report',
    '/pricing',
    '/tarot/daily',
  ])('holds %s in both languages', (path) => {
    expect(urls.has(`${BASE}${path}`)).toBe(true)
    expect(urls.has(`${BASE}/ko${path}`)).toBe(true)
  })

  it('every entry names both languages, with two different addresses', () => {
    for (const { url, alternates } of entries) {
      const langs = alternates?.languages as Record<string, string> | undefined
      expect(langs?.en, url).toBeTruthy()
      expect(langs?.ko, url).toContain('/ko')
      expect(langs?.en, url).not.toBe(langs?.ko)
    }
  })

  it('holds the 78 tarot cards, once per language', () => {
    expect(urls.has(`${BASE}/tarot/cards/the-fool`)).toBe(true)
    expect(entries.filter((e) => e.url.includes('/tarot/cards/'))).toHaveLength(156)
  })

  it('leaves /2027 out while its sale is switched off', () => {
    vi.stubEnv('YEAR_REPORT_2027', 'off')
    const off = new Set(sitemap().map((e) => e.url))
    vi.unstubAllEnvs()
    expect(off.has(`${BASE}/2027`)).toBe(false)
    expect(off.has(`${BASE}/calendar`)).toBe(true)
  })

  it('holds no address twice', () => {
    expect(urls.size).toBe(entries.length)
  })
})
