/**
 * The founder slot, in both states. "Test Person" is made up. The real name goes into
 * src/lib/config/founder.ts and nowhere else.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Founder } from '@/lib/config/founder'
import { COMPANY_DESCRIPTION } from '@/lib/seo/siteText'

const TEST_PERSON: Founder = {
  name: 'Test Person',
  line: { en: 'Test Person made this up for a test.', ko: '시험용으로 지어낸 사람이에요.' },
  links: ['https://www.example.com/test-person'],
  writesArticles: false,
}

async function load(founder: Founder | null) {
  vi.resetModules()
  vi.doMock('@/lib/config/founder', () => ({ founder, companyProfiles: [] }))
  const [{ FounderLine, ArticleByline }, { generateJsonLd }] = await Promise.all([
    import('@/components/seo/FounderLine'),
    import('@/components/seo/SEO'),
  ])
  return { FounderLine, ArticleByline, generateJsonLd }
}

/** The part of the main screen below the bands. Two things in it need a browser and are left out. */
async function belowTheBands(founder: Founder | null) {
  vi.resetModules()
  vi.doMock('@/lib/config/founder', () => ({ founder, companyProfiles: [] }))
  vi.doMock('@/components/pwa/PWAInstallPrompt', () => ({ default: () => null }))
  vi.doMock('@/components/home/MoreTaps', () => ({
    MoreTaps: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  }))
  const { HomeMore } = await import('@/components/home/HomeMore')
  return renderToStaticMarkup(<HomeMore locale="en" yearOpen />)
}

function parts(html: string) {
  const data = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)?.[1]
  return {
    text: html
      .replace(/<script.*?<\/script>/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/ \./g, '.')
      .trim(),
    data: data ? JSON.parse(data) : null,
  }
}

afterEach(() => {
  vi.doUnmock('@/lib/config/founder')
  vi.doUnmock('@/components/pwa/PWAInstallPrompt')
  vi.doUnmock('@/components/home/MoreTaps')
  vi.resetModules()
})

describe('while nobody is named', () => {
  it('shows nothing and adds nothing to the page data', async () => {
    const { FounderLine, ArticleByline, generateJsonLd } = await load(null)
    expect(renderToStaticMarkup(<FounderLine locale="en" />)).toBe('')
    expect(renderToStaticMarkup(<FounderLine locale="en" full />)).toBe('')
    expect(parts(renderToStaticMarkup(<ArticleByline locale="en" />)).text).toBe('By DestinyPal')
    for (const type of ['WebSite', 'Organization', 'AboutPage', 'Article'] as const) {
      expect(JSON.stringify(generateJsonLd({ type, name: 'x' }))).not.toMatch(/founder|Person/)
    }
  })

  it('the home page says what the site is, with our name both ways, and links to /about', async () => {
    const html = await belowTheBands(null)
    expect(parts(html).text).toMatch(
      new RegExp(`${COMPANY_DESCRIPTION.en.replace(/[().]/g, '\\$&')} About DestinyPal$`)
    )
    expect(html.match(/href="\/about/g)).toEqual(['href="/about'])
    expect(COMPANY_DESCRIPTION.en).toMatch(/^DestinyPal \(also written Destiny Pal\) /)
  })
})

describe('once a person is named', () => {
  it('home: one line with a link to /about, and the same fact as data', async () => {
    const { FounderLine } = await load(TEST_PERSON)
    const html = renderToStaticMarkup(<FounderLine locale="en" />)
    const { text, data } = parts(html)
    expect(text).toBe('DestinyPal was founded by Test Person.')
    expect(html).toContain('href="/about#founder"')
    expect(data['@type']).toBe('Organization')
    expect(data['@id']).toMatch(/\/#organization$/)
    expect(data.founder).toMatchObject({ '@type': 'Person', name: 'Test Person' })
    expect(data.founder['@id']).toMatch(/\/about#founder$/)
    // The home page doesn't show these two, so its data doesn't hold them.
    expect(data.founder).not.toHaveProperty('description')
    expect(data.founder).not.toHaveProperty('sameAs')
  })

  it('home: the line takes the place of the link to /about, right after what the site is', async () => {
    const html = await belowTheBands(TEST_PERSON)
    expect(
      parts(html).text.endsWith(`${COMPANY_DESCRIPTION.en} DestinyPal was founded by Test Person.`)
    ).toBe(true)
    expect(html.match(/href="\/about/g)).toEqual(['href="/about'])
  })

  it('about: the line about the person and the links, on the page and in the data', async () => {
    const { FounderLine } = await load(TEST_PERSON)
    const html = renderToStaticMarkup(<FounderLine locale="en" full />)
    const { text, data } = parts(html)
    expect(text).toBe(
      'DestinyPal was founded by Test Person. Test Person made this up for a test. example.com'
    )
    expect(html).toContain('href="https://www.example.com/test-person"')
    expect(data.founder.description).toBe(TEST_PERSON.line.en)
    expect(data.founder.sameAs).toEqual(TEST_PERSON.links)
  })

  it('Korean says the same', async () => {
    const { FounderLine } = await load(TEST_PERSON)
    const { text, data } = parts(renderToStaticMarkup(<FounderLine locale="ko" full />))
    expect(text).toContain('DestinyPal을 만든 사람은 Test Person 님이에요.')
    expect(data.founder.description).toBe(TEST_PERSON.line.ko)
  })

  it('a line or a link that is left empty is left out, without a gap', async () => {
    const { FounderLine } = await load({ ...TEST_PERSON, line: { en: '', ko: '' }, links: [] })
    const html = renderToStaticMarkup(<FounderLine locale="en" full />)
    const { text, data } = parts(html)
    expect(text).toBe('DestinyPal was founded by Test Person.')
    expect(html).not.toContain('<ul')
    expect(Object.keys(data.founder).sort()).toEqual(
      ['@id', '@type', 'jobTitle', 'name', 'url', 'worksFor'].sort()
    )
  })

  it('is the author of the articles only when the file says so, and then the name is shown there', async () => {
    const off = await load(TEST_PERSON)
    expect(off.generateJsonLd({ type: 'Article', name: 'x' })).toMatchObject({
      author: { '@type': 'Organization' },
    })
    expect(parts(renderToStaticMarkup(<off.ArticleByline locale="en" />)).text).toBe(
      'By DestinyPal'
    )

    const on = await load({ ...TEST_PERSON, writesArticles: true })
    expect(on.generateJsonLd({ type: 'Article', name: 'x' })).toMatchObject({
      author: { '@type': 'Person', name: 'Test Person' },
    })
    expect(parts(renderToStaticMarkup(<on.ArticleByline locale="en" />)).text).toBe(
      'By Test Person'
    )
  })
})

describe('the real file', () => {
  it('is empty, or filled in so that nothing on the page breaks', async () => {
    const { founder, companyProfiles } =
      await vi.importActual<typeof import('@/lib/config/founder')>('@/lib/config/founder')
    for (const link of [...(founder?.links ?? []), ...companyProfiles]) {
      expect(() => new URL(link)).not.toThrow()
      expect(link).toMatch(/^https:\/\//)
    }
    if (!founder) return
    // Both languages, or none.
    expect(Boolean(founder.line.en.trim())).toBe(Boolean(founder.line.ko.trim()))
    if (founder.photo) expect(founder.photo).toMatch(/^\/[\w./-]+$/)
  })

  it('a named author is also shown: every page with article data has the line "By …"', async () => {
    const { founder } =
      await vi.importActual<typeof import('@/lib/config/founder')>('@/lib/config/founder')
    if (!founder?.writesArticles) return
    const pages = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(dir, entry.name)
        if (entry.isDirectory()) return pages(file)
        return entry.name === 'page.tsx' ? [file] : []
      })
    const silent = pages(path.resolve(process.cwd(), 'src/app')).filter((file) => {
      const source = readFileSync(file, 'utf8')
      return source.includes("type: 'Article'") && !source.includes('<ArticleByline')
    })
    expect(silent).toEqual([])
  })
})
