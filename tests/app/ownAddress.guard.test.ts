/**
 * Every public page names itself as its own address, or stays out of search.
 *
 * Why: a page takes over what the layout above it says. /integrated-report, /compatibility/free and
 * /tarot/daily had no title and no address of their own, so they told Google "I am a copy of the home page"
 * (or of /compatibility, or of /tarot), and Google left them out.
 *
 * This test walks all page files, puts the page data together the way Next does (layout by layout, the
 * last one wins) and looks at the result. Then it does the same for every address in the page list that
 * search engines get (sitemap.ts).
 *
 * @vitest-environment node
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import type { Metadata } from 'next'
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import nextConfig from '../../next.config'
import robots from '@/app/robots'
import sitemap from '@/app/sitemap'
import { ALL_CARD_SLUGS } from '@/lib/tarot/cardPages'
import { blogPosts } from '@/data/blog-posts'

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}))

vi.mock('next/font/local', () => ({ default: () => ({ variable: '', className: '' }) }))
// The big screens and the engine behind them. Only the page data is read here.
vi.mock('@/components/home/MainScreen', () => ({ MainScreen: () => null }))
vi.mock('@/components/home/visitor', () => ({ homeVisitor: vi.fn() }))
vi.mock('@/app/(main)/integrated-report/buildReportContext', () => ({
  buildReportContext: vi.fn(),
}))
vi.mock('@/components/report/integrated/adapter', () => ({}))
vi.mock('@/components/report/integrated/IntegratedReport', () => ({}))
vi.mock('@/app/2027/loadYearTeaser', () => ({ loadYearTeaser: vi.fn() }))
vi.mock('@/app/calendar/loadTierData', () => ({}))
vi.mock('@/app/calendar/plainMonthServer', () => ({}))
vi.mock('@/app/calendar/assembleTiers', () => ({}))
vi.mock('@/app/calendar/preview/sampleModel', () => ({}))
vi.mock('@/lib/calendar-engine/persistence', () => ({}))
vi.mock('@/components/birth/BirthGate', () => ({ default: () => null }))
vi.mock('@/components/calendar/fortune/FortuneCalendar', () => ({ default: () => null }))

const BASE = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
const APP = path.resolve(process.cwd(), 'src/app')

/** Pages that only send people on. They have no content, so they need no data. */
const FORWARDS = ['/tarot/couple', '/tarot/couple/[readingId]']

/** One real address per page with a changing part. */
const EXAMPLES: Record<string, Record<string, string>> = {
  '/blog/[slug]': { slug: 'what-is-saju-four-pillars-destiny' },
  '/compatibility/zodiac/[pair]': { pair: 'rat-ox' },
  '/fortune/[animal]': { animal: 'dragon' },
  '/r/[token]': { token: 'no-such-token' },
  '/shared/[id]': { id: 'no-such-id' },
  '/tarot/[categoryName]': { categoryName: 'love' },
  '/tarot/[categoryName]/[spreadId]': { categoryName: 'love', spreadId: 'one-card' },
  '/tarot/cards/[slug]': { slug: 'the-fool' },
  '/year-report/[id]': { id: 'no-such-id' },
}

interface Page {
  route: string
  /** Folders from src/app down to the page. */
  dirs: string[]
}

function findPages(dir = APP, dirs = [APP]): Page[] {
  const here = existsSync(path.join(dir, 'page.tsx')) ? [{ route: routeOf(dir), dirs }] : []
  const below = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== 'api')
    .flatMap((entry) => {
      const next = path.join(dir, entry.name)
      return findPages(next, [...dirs, next])
    })
  return [...here, ...below]
}

function routeOf(dir: string): string {
  const parts = path
    .relative(APP, dir)
    .split(path.sep)
    .filter((part) => part && !part.startsWith('('))
  return `/${parts.join('/')}`
}

type MetaModule = {
  metadata?: Metadata
  generateMetadata?: (props: unknown, parent?: unknown) => Promise<Metadata> | Metadata
}

const HAS_META = /export (const metadata|(async )?function generateMetadata|\{ generateMetadata)/

async function metaOf(file: string, params: Record<string, string>): Promise<Metadata | null> {
  if (!existsSync(file) || !HAS_META.test(readFileSync(file, 'utf8'))) return null
  const mod = (await import(/* @vite-ignore */ file)) as MetaModule
  if (mod.metadata) return mod.metadata
  return (
    (await mod.generateMetadata?.({
      params: Promise.resolve(params),
      searchParams: Promise.resolve({}),
    })) ?? null
  )
}

interface PageData {
  title: string
  description: string
  canonical: string | null
  ogUrl: string | null
  indexed: boolean
}

/** Next's rule: a field of a lower level replaces the whole field above it. Titles go through the template. */
async function pageData(page: Page, params = EXAMPLES[page.route] ?? {}): Promise<PageData> {
  const files = [
    ...page.dirs.map((dir) => path.join(dir, 'layout.tsx')),
    path.join(page.dirs.at(-1)!, 'page.tsx'),
  ]
  let all: Metadata = {}
  let title = ''
  let template: string | null = null
  for (const file of files) {
    const meta = await metaOf(file, params)
    if (!meta) continue
    all = { ...all, ...meta }
    const t = meta.title
    if (t === undefined || t === null) continue
    const own = typeof t === 'string' ? t : 'default' in t ? t.default : null
    title =
      own !== null
        ? template
          ? template.replace('%s', own)
          : own
        : ((t as { absolute?: string }).absolute ?? title)
    template = typeof t === 'object' && 'template' in t ? (t.template ?? null) : null
  }
  const robots = all.robots
  const canonical = all.alternates?.canonical
  return {
    title,
    description: all.description ?? '',
    canonical: canonical ? new URL(String(canonical), BASE).href : null,
    ogUrl: all.openGraph?.url ? new URL(String(all.openGraph.url), BASE).href : null,
    indexed: typeof robots === 'object' && robots !== null ? robots.index !== false : true,
  }
}

const addressOf = (route: string, params: Record<string, string>) =>
  new URL(
    route.replace(/\[(\w+)\]/g, (_, key: string) => params[key]),
    BASE
  ).href

const ALL_PAGES = findPages().filter((page) => !page.route.startsWith('/admin'))
/** A new page with a changing part needs an example. The first test below says which one is missing. */
const hasExample = ({ route }: Page) =>
  !route.includes('[') || route in EXAMPLES || FORWARDS.includes(route)
const PAGES = ALL_PAGES.filter(hasExample)
const data = new Map<string, PageData>()

beforeAll(async () => {
  for (const page of PAGES) data.set(page.route, await pageData(page))
}, 120_000)

describe('every public page names itself', () => {
  it('finds the pages, and an example of every page with a changing part', () => {
    expect(ALL_PAGES.length).toBeGreaterThan(35)
    const missing = ALL_PAGES.filter((page) => !hasExample(page)).map((page) => page.route)
    expect(missing, 'write one real address into EXAMPLES at the top').toEqual([])
  })

  it('has its own address, or a do-not-show tag and no address of another page', () => {
    const wrong = PAGES.filter((page) => !FORWARDS.includes(page.route)).flatMap(({ route }) => {
      const d = data.get(route)!
      const own = addressOf(route, EXAMPLES[route] ?? {})
      if (d.indexed) return d.canonical === own ? [] : [`${route} names ${d.canonical}`]
      return d.canonical === null || d.canonical === own ? [] : [`${route} names ${d.canonical}`]
    })
    expect(wrong).toEqual([])
  })

  it('gives link previews the same address', () => {
    const wrong = PAGES.filter((page) => !FORWARDS.includes(page.route)).flatMap(({ route }) => {
      const d = data.get(route)!
      return d.indexed && d.ogUrl !== d.canonical ? [`${route}: ${d.ogUrl}`] : []
    })
    expect(wrong).toEqual([])
  })

  it('can be opened by robots when it has a do-not-show tag, or nobody can read the tag', () => {
    const closed = [
      [robots().rules].flat().find((rule) => rule.userAgent === '*')!.disallow!,
    ].flat()
    const unreadable = PAGES.map((page) => page.route)
      .filter((route) => !FORWARDS.includes(route) && !data.get(route)!.indexed)
      .filter((route) => {
        const { pathname } = new URL(addressOf(route, EXAMPLES[route] ?? {}))
        return closed.some((start) => pathname.startsWith(start))
      })
    // One person's reading: closed on purpose, because the text itself is private.
    expect(unreadable).toEqual(['/shared/[id]'])
  })

  it('has a title and a description that no other page has', () => {
    const shown = PAGES.map((page) => ({ route: page.route, ...data.get(page.route)! })).filter(
      (d) => d.indexed && !FORWARDS.includes(d.route)
    )
    for (const key of ['title', 'description'] as const) {
      expect(
        shown.filter((d) => !d[key]).map((d) => d.route),
        `no ${key}`
      ).toEqual([])
      const seen = new Map<string, string[]>()
      for (const d of shown) seen.set(d[key], [...(seen.get(d[key]) ?? []), d.route])
      expect(
        [...seen].filter(([, routes]) => routes.length > 1),
        `the same ${key} twice`
      ).toEqual([])
    }
  })

  it('does not say our name twice in its title, and nowhere an old name of ours', () => {
    // "DestinyPal (Destiny Pal)" is fine: that shows both ways to write it, once each.
    const twice = (title: string) =>
      ['DestinyPal', 'Destiny Pal'].some((name) => title.split(name).length > 2)
    // /free writes the name itself and gets it a second time from the root layout. The new look of that page
    // repairs it. Take the exception out then.
    const wrong = PAGES.filter(({ route }) => route !== '/free').flatMap(({ route }) => {
      const { title, description } = data.get(route)!
      return twice(title) || /Saju Astro/i.test(title + description) ? [`${route}: ${title}`] : []
    })
    expect(wrong).toEqual([])
  })

  it('says that an AI answers wherever it calls something a counselor', () => {
    // In the United States a counselor is a trained person, often with a licence.
    const texts = PAGES.flatMap(({ route }) => {
      const { title, description } = data.get(route)!
      return [title, description].map((text) => ({ route, text }))
    }).filter(({ text }) => /counsel/i.test(text))
    expect(texts.map(({ route }) => route)).toEqual(
      expect.arrayContaining(['/destiny-counselor', '/compatibility/counselor'])
    )
    expect(texts.filter(({ text }) => !/\bAI\b/.test(text))).toEqual([])
    for (const route of ['/destiny-counselor', '/compatibility/counselor'])
      expect(data.get(route)!.description, route).toMatch(/\bAI\b/)
  })
})

describe('the page list for search engines', () => {
  const list = sitemap()
  const pathOf = (url: string) => new URL(url).pathname

  /** The page file behind an address, with the changing parts filled in. A fixed name wins over a changing one. */
  function pageFor(pathname: string): { page: Page; params: Record<string, string> } | null {
    const wanted = pathname.split('/').filter(Boolean)
    const hits = PAGES.flatMap((page) => {
      const parts = page.route.split('/').filter(Boolean)
      if (parts.length !== wanted.length) return []
      const params: Record<string, string> = {}
      const fits = parts.every((part, i) => {
        if (!part.startsWith('[')) return part === wanted[i]
        params[part.slice(1, -1)] = wanted[i]
        return true
      })
      return fits ? [{ page, params }] : []
    })
    return (
      hits.sort((a, b) => Object.keys(a.params).length - Object.keys(b.params).length)[0] ?? null
    )
  }

  it('holds only addresses that open a page, name themselves and may be shown', async () => {
    const wrong: string[] = []
    for (const { url } of list) {
      const hit = pageFor(pathOf(url))
      if (!hit) {
        wrong.push(`${url}: no page`)
        continue
      }
      const d = await pageData(hit.page, hit.params)
      if (d.canonical !== new URL(url).href) wrong.push(`${url} names ${d.canonical}`)
      if (!d.indexed) wrong.push(`${url} has a do-not-show tag`)
    }
    expect(wrong).toEqual([])
  }, 60_000)

  it('leaves out no public page that has a fixed address', () => {
    const listed = new Set(list.map(({ url }) => pathOf(url)))
    const missing = PAGES.map((page) => page.route).filter(
      (route) =>
        !route.includes('[') &&
        !FORWARDS.includes(route) &&
        data.get(route)!.indexed &&
        !listed.has(route)
    )
    expect(missing).toEqual([])
  })

  it('has true days only: none in the future, and not one day for everything', () => {
    const today = new Date().toISOString().slice(0, 10)
    const days = list.map((entry) => entry.lastModified).filter(Boolean) as string[]
    expect(days.filter((day) => !/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today)).toEqual([])
    expect(new Set(days).size).toBeGreaterThan(1)
    // The daily pages change by themselves. We write no day there: it would be wrong the next morning.
    const daily = list.filter(({ url }) => pathOf(url).startsWith('/fortune'))
    expect(daily).toHaveLength(13)
    expect(daily.filter((entry) => entry.lastModified)).toEqual([])
  })
})

describe('waiting screens (loading.tsx)', () => {
  /** Each one goes with the branch that redraws its page. Take the line out then. Never add one. */
  const STILL_THERE = [
    'about',
    'blog',
    'blog/[slug]',
    'calendar',
    'calendar/preview',
    'compatibility/counselor',
    'compatibility/zodiac',
    'contact',
    'destiny-counselor',
    'faq',
    'policy',
    'pricing',
    'tarot',
  ]

  // With that file Next sends the waiting screen first and the real page after it, in a hidden part. Robots of
  // AI answers run no scripts, so they may read the waiting screen only. A wrong address answers 200, not 404.
  // Is one part of a page slow? Put <Suspense> around that part, inside the page (see /destiny).
  it('stand above no page of the page list', () => {
    const above = PAGES.filter(({ route }) => !FORWARDS.includes(route) && data.get(route)!.indexed)
      .flatMap((page) => page.dirs)
      .filter((dir) => existsSync(path.join(dir, 'loading.tsx')))
      .map((dir) => path.relative(APP, dir))
    expect([...new Set(above)].filter((dir) => !STILL_THERE.includes(dir))).toEqual([])
  })
})

describe('permanent forwards', () => {
  let forward: (pathname: string) => string | null

  beforeAll(async () => {
    const rules = ((await nextConfig.redirects?.()) ?? []).filter((rule) => !rule.has)
    const matchers = rules.map((rule) => ({
      rule,
      match: getPathMatch(rule.source, { strict: true }),
    }))
    forward = (pathname) => {
      for (const { rule, match } of matchers) {
        const params = match(pathname)
        if (!params) continue
        expect(rule.permanent, rule.source).toBe(true)
        return rule.destination.replace(/:(\w+)\*?/g, (_, key: string) =>
          [(params as Record<string, string | string[]>)[key]].flat().join('/')
        )
      }
      return null
    }
  })

  it('touch no address of the page list', () => {
    const caught = sitemap().flatMap(({ url }) => {
      const to = forward(new URL(url).pathname)
      return to ? [`${url} goes to ${to}`] : []
    })
    expect(caught).toEqual([])
  })

  it('catch no shortcut of the installed app', () => {
    const { shortcuts } = JSON.parse(readFileSync('public/manifest.json', 'utf8')) as {
      shortcuts: { url: string }[]
    }
    const routes = PAGES.map((page) => page.route)
    expect(shortcuts.length).toBeGreaterThan(0)
    expect(shortcuts.filter(({ url }) => forward(url) || !routes.includes(url))).toEqual([])
  })

  it('send every article about one card to the page of that card', () => {
    const articles = blogPosts.filter((post) => post.slug.endsWith('-tarot-card-meaning'))
    expect(articles).toHaveLength(78)
    const targets = articles.map((post) => forward(`/blog/${post.slug}`))
    expect(new Set(targets)).toEqual(new Set(ALL_CARD_SLUGS.map((slug) => `/tarot/cards/${slug}`)))
  })

  it.each([
    ['/compatibility', '/compatibility/counselor'],
    ['/blog/saju-2026-year-of-red-horse', '/2027'],
    ['/saju', '/integrated-report'],
    ['/astrology', '/integrated-report'],
    ['/destiny-pal', '/'],
    ['/destiny-map', '/destiny-counselor'],
  ])('sends %s to %s, a page that is there', (from, to) => {
    expect(forward(from)).toBe(to)
    expect(PAGES.map((page) => page.route)).toContain(to)
  })
})
