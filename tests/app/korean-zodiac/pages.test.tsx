/**
 * The hub and the twelve animal pages as a visitor and a search engine get them: the server's own answer, without any
 * script. Every page has to stand on its own feet. No two may read like one page with the name swapped.
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/korean-zodiac',
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error('404')
  },
  permanentRedirect: (to: string) => {
    throw new Error(`forever to ${to}`)
  },
}))

import AnimalYearRoute, {
  generateMetadata as animalMetadata,
} from '@/app/korean-zodiac/[animal]/page'
import KoreanZodiacPage, { generateMetadata as hubMetadata } from '@/app/korean-zodiac/page'
import { blogPosts } from '@/data/blog-posts'
import { allPairSlugs } from '@/lib/compatibility/zodiacCompat'
import { ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import { HUB_PATH, IN_SEARCH, SHEET_PATH, TABLE_PATH, animalPath } from '@/lib/zodiacYear/paths'
import { YEAR_ANIMALS, type YearAnimal } from '@/lib/zodiacYear/types'

const params = (animal: string) => ({ params: Promise.resolve({ animal }) })

async function open(animal: YearAnimal | 'hub'): Promise<Document> {
  const page = animal === 'hub' ? await KoreanZodiacPage() : await AnimalYearRoute(params(animal))
  return new DOMParser().parseFromString(renderToStaticMarkup(page), 'text/html')
}

const PAGES = new Map(
  await Promise.all(
    (['hub', ...YEAR_ANIMALS] as const).map(async (name) => [name, await open(name)] as const)
  )
)
const EACH = [...PAGES.keys()].map((name) => [name] as const)
const mainOf = (name: YearAnimal | 'hub') => PAGES.get(name)!.querySelector('main')!

const tidy = (text: string | null) => (text ?? '').replace(/[\s\u00a0]+/g, ' ').trim()
const wordsIn = (text: string) => text.split(' ').filter((word) => /[a-z0-9]/i.test(word)).length

/** What stands on a page, piece by piece: a row of a list or a table as a whole, everything else sentence by sentence. */
function piecesOf(name: YearAnimal | 'hub'): string[] {
  const main = mainOf(name)
  const rows = [...main.querySelectorAll('li, tr')]
  const texts = [...main.querySelectorAll('h1, h2, h3, p, dd, dt')].filter(
    (one) => !one.closest('li, tr')
  )
  // A blank between the parts of a row, as the eye sees it.
  const row = (one: Element) =>
    tidy(
      [...one.querySelectorAll('*')].reduce((html, part) => {
        part.append(' ')
        return html
      }, one).textContent
    )
  return [
    ...rows.map((one) => row(one.cloneNode(true) as Element)),
    ...texts.flatMap((one) => tidy(one.textContent).split(/(?<=[.?])\s+(?=[A-Z0-9“])/)),
  ].filter(Boolean)
}

describe('what stands on the pages', () => {
  it.each(EACH)('%s has one headline, no empty heading and enough to read', (name) => {
    const main = mainOf(name)
    expect(main.querySelectorAll('h1')).toHaveLength(1)
    const headings = [...main.querySelectorAll('h1, h2, h3')].map((one) => tidy(one.textContent))
    expect(headings.every((heading) => heading.length > 1)).toBe(true)
    expect(new Set(headings).size).toBe(headings.length)

    const count = wordsIn(piecesOf(name).join(' '))
    expect(count).toBeGreaterThan(650)
    expect(count).toBeLessThan(name === 'hub' ? 1700 : 1150)
  })

  it.each(EACH)('%s calls the twelve by the name most people know, near the top', (name) => {
    const text = tidy(mainOf(name).textContent)
    expect(text.indexOf('Chinese zodiac')).toBeGreaterThan(0)
    expect(text.indexOf('Chinese zodiac')).toBeLessThan(900)
  })

  it.each(EACH)('%s shows no Korean or Chinese letters to English readers', (name) => {
    expect(mainOf(name).textContent).not.toMatch(
      /[\u1100-\u11ff\u3130-\u318f\u4e00-\u9fff\uac00-\ud7af]/
    )
  })

  it.each(YEAR_ANIMALS.map((animal) => [animal]))(
    '%s explains “Feeds you” if it says it',
    (name) => {
      const months = tidy(mainOf(name).querySelector('#months')!.textContent)
      const inList = [...mainOf(name).querySelectorAll('#months li')].some((one) =>
        one.textContent?.includes('Feeds you')
      )
      expect(months.includes('element strengthens yours')).toBe(inList)
    }
  )

  it('says everything without a script, also in the check on the hub', () => {
    const years = tidy(mainOf('rabbit').querySelector('#birthdays')!.textContent)
    expect(years).toContain('1987')
    expect(tidy(mainOf('hub').querySelector('#find')!.textContent)).toContain('Birth year')
  })
})

describe('no two animal pages are the same page twice', () => {
  const pieces = new Map(YEAR_ANIMALS.map((animal) => [animal, new Set(piecesOf(animal))]))
  const pairs = YEAR_ANIMALS.flatMap((a, i) =>
    YEAR_ANIMALS.slice(i + 1).map((b) => [a, b] as const)
  )
  const shared = pairs.map(([a, b]) => {
    const [one, other] = [pieces.get(a)!, pieces.get(b)!]
    const both = [...one].filter((piece) => other.has(piece))
    const words = (all: Iterable<string>) => wordsIn([...all].join(' '))
    return {
      pair: `${a} and ${b}`,
      pieces: both.length / Math.min(one.size, other.size),
      words: words(both) / Math.min(words(one), words(other)),
    }
  })

  it('shares at most a third of its sentences and rows with any other', () => {
    expect(shared).toHaveLength(66)
    expect(shared.filter((one) => one.pieces > 1 / 3)).toEqual([])
  })

  it('shares even less when words are counted', () => {
    expect(shared.filter((one) => one.words > 0.28)).toEqual([])
  })
})

describe('links', () => {
  const posts = new Set(blogPosts.map(({ slug }) => slug))
  const pairs = new Set(allPairSlugs())
  const daily = new Set(ZODIAC_ANIMALS.map(({ slug }) => slug as string))

  /** Null when the link leads somewhere. */
  function broken(href: string): string | null {
    const [path, anchor] = href.split('#')
    const [, first, second, third] = path.split('/')
    if (path.startsWith(`${TABLE_PATH}/`))
      return YEAR_ANIMALS.includes(third as never) ? null : href
    if (path === TABLE_PATH || path === SHEET_PATH) return null
    if (path === HUB_PATH || YEAR_ANIMALS.some((animal) => animalPath(animal) === path)) {
      const target = mainOf(path === HUB_PATH ? 'hub' : (second as YearAnimal))
      return !anchor || target.querySelector(`#${anchor}`) ? null : href
    }
    if (first === 'fortune') return !second || daily.has(second) ? null : href
    if (first === 'blog') return posts.has(second) ? null : href
    if (path.startsWith('/compatibility/zodiac')) return !third || pairs.has(third) ? null : href
    return ['/calendar', '/2027'].includes(path) ? null : href
  }

  it.each(EACH)('%s has no link into the void', (name) => {
    const hrefs = [...mainOf(name).querySelectorAll('a')].map((link) => link.getAttribute('href')!)
    expect(hrefs.length).toBeGreaterThan(8)
    expect(
      hrefs
        .filter((href) => href.startsWith('/'))
        .map(broken)
        .filter(Boolean)
    ).toEqual([])
    const outside = hrefs.filter((href) => !href.startsWith('/'))
    expect(outside.every((href) => href.startsWith('https://'))).toBe(true)
  })

  it('every animal page leads to the hub, the hub to every animal page', () => {
    const hrefs = (name: YearAnimal | 'hub') =>
      [...mainOf(name).querySelectorAll('a')].map((link) => link.getAttribute('href'))
    for (const animal of YEAR_ANIMALS) {
      expect(hrefs(animal)).toContain(HUB_PATH)
      expect(hrefs('hub')).toContain(animalPath(animal))
    }
  })

  it('leads to the animal’s own place at the table: early, under the birth years and at the end', () => {
    for (const animal of YEAR_ANIMALS) {
      const seats = [...mainOf(animal).querySelectorAll(`a[href="${TABLE_PATH}/${animal}#me"]`)]
      const places = seats.map((link) => link.closest('section[id]')?.id)
      expect(places, animal).toEqual(['the-year', 'birthdays', undefined])
    }
  })

  it('says Sheep in brackets where the older page behind a link says Sheep', () => {
    const labels = YEAR_ANIMALS.flatMap((animal) =>
      [...mainOf(animal).querySelectorAll('a[href*="sheep"]')].map((link) => link.textContent)
    )
    expect(labels.length).toBeGreaterThan(4)
    expect(labels.every((label) => label?.includes('Goat (Sheep)'))).toBe(true)
  })

  it('sends the old word on for good, and says 404 to a word that is no animal', async () => {
    await expect(AnimalYearRoute(params('sheep'))).rejects.toThrow('forever to /korean-zodiac/goat')
    await expect(AnimalYearRoute(params('unicorn'))).rejects.toThrow('404')
  })
})

describe('what search engines get', () => {
  const BASE = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

  it.each(EACH)('%s: page data is valid and says only what the page shows', (name) => {
    const doc = PAGES.get(name)!
    const [article, trail, ...rest] = [
      ...doc.querySelectorAll('script[type="application/ld+json"]'),
    ].map((script) => JSON.parse(script.textContent!))
    expect(rest).toEqual([])
    const visible = tidy(mainOf(name).textContent)

    expect(article['@type']).toBe('Article')
    expect(article.headline).toBe(tidy(mainOf(name).querySelector('h1')!.textContent))
    expect(article.headline.length).toBeLessThanOrEqual(110)
    expect(visible).toContain(tidy(article.description))
    expect(article.datePublished <= article.dateModified).toBe(true)
    const shown = new Date(`${article.dateModified}T12:00:00Z`).toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    })
    expect(visible).toContain(shown)
    expect(article.author).toMatchObject({ '@type': 'Organization', name: 'DestinyPal' })

    const path = name === 'hub' ? HUB_PATH : animalPath(name)
    expect(article.mainEntityOfPage).toBe(`${BASE}${path}`)
    expect(article.image).toBe(`${BASE}${path}/opengraph-image?2027`)
    expect(trail['@type']).toBe('BreadcrumbList')
    const steps = trail.itemListElement as { position: number; name: string; item: string }[]
    expect(steps.map(({ position }) => position)).toEqual(steps.map((_, i) => i + 1))
    expect(steps.at(-1)!.item).toBe(`${BASE}${path}`)
    if (name !== 'hub') expect(visible).toContain(steps[1].name)
  })

  it.each(EACH)('%s: title, description, own address and picture', async (name) => {
    const meta = name === 'hub' ? await hubMetadata() : await animalMetadata(params(name))
    const path = name === 'hub' ? HUB_PATH : animalPath(name)
    expect(`${meta.title} | DestinyPal`.length).toBeLessThanOrEqual(60)
    expect(meta.description!.length).toBeLessThanOrEqual(155)
    expect(meta.alternates?.canonical).toBe(`${BASE}${path}`)
    expect(meta.openGraph).toMatchObject({
      type: 'article',
      url: `${BASE}${path}`,
      images: [{ url: `${BASE}${path}/opengraph-image?2027`, width: 1200, height: 630 }],
    })
    const inSearch = name === 'hub' || IN_SEARCH.includes(name)
    expect(meta.robots).toMatchObject({ index: inSearch, follow: true })
  })

  it('has its own title and description on every page', async () => {
    const metas = await Promise.all([
      hubMetadata(),
      ...YEAR_ANIMALS.map((a) => animalMetadata(params(a))),
    ])
    expect(new Set(metas.map(({ title }) => title)).size).toBe(13)
    expect(new Set(metas.map(({ description }) => description)).size).toBe(13)
  })
})
