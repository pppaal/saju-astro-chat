/**
 * Page data (JSON-LD): the block that search engines and AI answers read next to the text.
 * It may only say what the page shows, and one name must mean one thing on every page.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateJsonLd, SERVICE_FAQS } from '@/components/seo/SEO'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import {
  COMPANY_DESCRIPTION,
  HOME_DESCRIPTION,
  HOME_TITLE,
  SITE_NAME,
  SITE_OTHER_NAMES,
} from '@/lib/seo/siteText'

type Json = Record<string, unknown>
const BASE = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
const read = (file: string) => readFileSync(path.resolve(process.cwd(), file), 'utf8')

afterEach(() => vi.unstubAllEnvs())

describe('the name', () => {
  const site = generateJsonLd({ type: 'WebSite' }) as Json
  const company = generateJsonLd({ type: 'Organization' }) as Json

  it('is written with and without a space, the same for the site and for the company', () => {
    expect(site.name).toBe('DestinyPal')
    expect(company.name).toBe('DestinyPal')
    expect(SITE_OTHER_NAMES).toContain('Destiny Pal')
    expect(site.alternateName).toEqual(SITE_OTHER_NAMES)
    expect(company.alternateName).toEqual(SITE_OTHER_NAMES)
  })

  it('stands with a space in the sentences that people read in search results', () => {
    expect(HOME_TITLE.en).toContain('DestinyPal')
    expect(HOME_DESCRIPTION.en).toContain('Destiny Pal')
    expect(COMPANY_DESCRIPTION.en).toContain('Destiny Pal')
    // Once is enough. More of it would be stuffing.
    for (const text of [HOME_DESCRIPTION.en, COMPANY_DESCRIPTION.en]) {
      expect(text.match(/Destiny Pal/g)).toHaveLength(1)
    }
  })

  it('comes with the sentence about us once, though both blocks stand on every page', () => {
    expect(company.description).toBe(COMPANY_DESCRIPTION.en)
    expect(site).not.toHaveProperty('description')
  })

  it('fits the space that search results give', () => {
    expect(HOME_TITLE.en.length).toBeLessThanOrEqual(60)
    expect(HOME_DESCRIPTION.en.length).toBeLessThanOrEqual(155)
  })

  it('has one fixed address for the site and one for the company', () => {
    expect(site['@id']).toBe(`${BASE}/#website`)
    expect(company['@id']).toBe(`${BASE}/#organization`)
    expect(site.publisher).toEqual({ '@id': company['@id'] })
    const about = generateJsonLd({ type: 'AboutPage', name: 'About', url: `${BASE}/about` }) as Json
    expect(about.mainEntity).toEqual({ '@id': company['@id'] })
    expect((about.isPartOf as Json)['@id']).toBe(site['@id'])
  })
})

describe('our profiles', () => {
  const links = () => (generateJsonLd({ type: 'Organization' }) as { sameAs?: string[] }).sameAs

  it('are left out while none is set', () => {
    vi.stubEnv('SOCIAL_IG_HANDLE', '')
    vi.stubEnv('NEXT_PUBLIC_INSTAGRAM_URL', '')
    expect(links()).toBeUndefined()
  })

  it('come from the handle the owner set for the story pictures, once', () => {
    vi.stubEnv('SOCIAL_IG_HANDLE', '@our.handle')
    expect(links()).toEqual(['https://www.instagram.com/our.handle/'])
    vi.stubEnv('NEXT_PUBLIC_INSTAGRAM_URL', 'https://www.instagram.com/our.handle/')
    vi.stubEnv('NEXT_PUBLIC_X_URL', ' ')
    expect(links()).toEqual(['https://www.instagram.com/our.handle/'])
  })

  it('no name on X is written by hand: only the setting decides', () => {
    expect(read('src/app/layout.tsx')).not.toMatch(/@destinypal/i)
  })
})

describe('articles', () => {
  const article = generateJsonLd({
    type: 'Article',
    name: 'A guide',
    // Two pages still hand this in. It must not turn the company into a person.
    author: { name: 'DestinyPal', url: BASE },
  }) as Json

  it('name the company as author, never a made-up person', () => {
    expect(article.author).toEqual({
      '@type': 'Organization',
      '@id': `${BASE}/#organization`,
      name: SITE_NAME,
      url: `${BASE}/about`,
    })
    expect(JSON.stringify(article)).not.toMatch(/Person|Anonymous/)
  })

  it('the trail holds one whole address per step, however the page hands it in', () => {
    const trail = generateJsonLd({
      type: 'BreadcrumbList',
      breadcrumbs: [
        { name: 'Home', url: '' },
        { name: 'Blog', url: `${BASE}/blog` },
        { name: 'Cards', url: '/tarot/cards' },
      ],
    }) as { itemListElement: Array<{ item: string }> }
    expect(trail.itemListElement.map((step) => step.item)).toEqual([
      BASE,
      `${BASE}/blog`,
      `${BASE}/tarot/cards`,
    ])
  })
})

describe('the questions about us', () => {
  it('name Korean as a language of the site only while people can choose it', () => {
    // "Korean saju" is what we read, not a language, so only the claim itself is looked for.
    const saysKorean = /(in|and) Korean( and English)?\b(?! saju)/
    expect(saysKorean.test(JSON.stringify(SERVICE_FAQS))).toBe(KO_ENABLED)
  })
})

describe('questions that no reader sees', () => {
  // A layout prints its data on every page below it. That is how 168 pages carried a block about another page.
  it.each([
    'src/app/(main)/page.tsx',
    'src/app/compatibility/layout.tsx',
    'src/app/destiny-counselor/layout.tsx',
    'src/app/tarot/layout.tsx',
  ])('%s hands none to search engines', (file) => {
    expect(read(file)).not.toMatch(/generateJsonLd|SERVICE_FAQS|FAQPage/)
  })
})
