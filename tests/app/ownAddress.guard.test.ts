/**
 * Every public page names itself as its own address, or stays out of search.
 *
 * Why: a page takes over what the layout above it says. /integrated-report, /compatibility/free and
 * /tarot/daily had no title and no address of their own, so they told Google "I am a copy of the home page"
 * (or of /compatibility, or of /tarot), and Google left them out.
 *
 * This test walks all page files, puts the page data together the way Next does (layout by layout, the
 * last one wins) and looks at the result.
 *
 * @vitest-environment node
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import type { Metadata } from 'next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}))

vi.mock('next/font/local', () => ({ default: () => ({ variable: '', className: '' }) }))
// The big screens and the engine behind them. Only the page data is read here.
vi.mock('@/app/(main)/MainPageClient', () => ({ default: () => null }))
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
const FORWARDS = ['/compatibility', '/tarot/couple', '/tarot/couple/[readingId]']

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

const PAGES = findPages().filter((page) => !page.route.startsWith('/admin'))
const data = new Map<string, PageData>()

beforeAll(async () => {
  for (const page of PAGES) data.set(page.route, await pageData(page))
}, 120_000)

describe('every public page names itself', () => {
  it('finds the pages', () => {
    expect(PAGES.length).toBeGreaterThan(35)
    const changing = PAGES.map((page) => page.route).filter((route) => route.includes('['))
    const known = [...Object.keys(EXAMPLES), ...FORWARDS]
    expect(changing.filter((route) => !known.includes(route))).toEqual([])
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
})
