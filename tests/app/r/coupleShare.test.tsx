/**
 * /r/{token} for the couple report: what the other one of the two sees, what a friend sees, what a
 * chat shows as a preview. Links of the old kind have to open as before.
 *
 * @vitest-environment node
 */
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ShareLinkPayload } from '@/lib/tarot/shareLink'

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND')
  },
  usePathname: () => '/r/token',
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: null, status: 'unauthenticated' }),
}))
const rows = vi.hoisted(() => new Map<string, unknown>())
const bumpShareViews = vi.hoisted(() => vi.fn(async () => 7))
vi.mock('@/lib/tarot/shareLink', async (original) => ({
  ...(await original<typeof import('@/lib/tarot/shareLink')>()),
  getShareLink: async (token: string) => rows.get(token) ?? null,
  bumpShareViews,
  siteBaseUrl: () => 'https://destinypal.com',
}))
const recordCounter = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/index', () => ({ recordCounter }))
vi.mock('@/lib/share/ogFont', () => ({ loadOgFonts: vi.fn(async () => []) }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import preview from '@/app/r/[token]/opengraph-image'
import SharedPage, { generateMetadata } from '@/app/r/[token]/page'
import { ToastProvider } from '@/components/ui/Toast'
import { I18nProvider } from '@/i18n/I18nProvider'
import { CRUSH_LINK, DATING_LINK } from '../../components/compatibility/couple/fixtures'

const OLD_LINK: ShareLinkPayload = {
  v: 1,
  kind: 'compatibility',
  isKo: false,
  nameA: 'Ana',
  nameB: 'Ben',
  verdict: 'Easy together, slow to decide.',
  verdictTone: 'aligned',
  score: 71,
}

const at = (token: string) => Promise.resolve({ token })

async function open(token: string, to?: string) {
  const page = await SharedPage({ params: at(token), searchParams: Promise.resolve({ to }) })
  const html = renderToStaticMarkup(
    <I18nProvider initialLocale="en">
      <ToastProvider>{page}</ToastProvider>
    </I18nProvider>
  )
  const text = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
  const links = [...html.matchAll(/href="([^"]+)"/g)].map(([, href]) => href.replace(/&amp;/g, '&'))
  return { html, text, links }
}

beforeEach(() => {
  rows.clear()
  rows.set('dating', DATING_LINK)
  rows.set('crush', CRUSH_LINK)
  rows.set('old', OLD_LINK)
  bumpShareViews.mockClear()
  recordCounter.mockClear()
})

describe('a couple link, opened by the other one of the two', () => {
  it('says who made it, then the whole report without a form', async () => {
    const { html, text } = await open('dating')
    expect(text).toContain('Maya made this from your two birthdays.')
    expect(html).toMatch(/<h1[^>]*>Ethan has a type, and it’s Maya\.<\/h1>/)
    expect(text).toContain('Your first real argument')
    expect(text).toContain('It ends when you both say one sentence')
    expect(text).toContain('Monday, January 4')
    expect(html).not.toContain('type="text"')
  })

  it('shows Ethan the text that Ethan can send, and only says that there is another one', async () => {
    const { text } = await open('dating')
    expect(text).toContain('Put your shoes on. I’m downstairs.')
    expect(text).not.toContain('I bragged about you at lunch today.')
    expect(text).toContain('There’s one text that works on you. It’s on Maya’s page.')
  })

  it('leads to the form and says how to get rid of the page', async () => {
    const { links, text } = await open('dating')
    const own = links.filter((href) => href.startsWith('/compatibility/free'))
    expect(own.length).toBeGreaterThan(0)
    for (const href of own) {
      expect(href).toBe('/compatibility/free?utm_source=share&utm_medium=compatibility')
    }
    expect(text).toContain('Wrong date?')
    expect(links).toContain('/contact')
  })

  it('counts a view of a match as before, keeps no counter per link and gives nothing away', async () => {
    const { html, links } = await open('dating')
    expect(recordCounter.mock.calls).toEqual([
      ['share.viewed', 1],
      ['compatibility.share.viewed', 1],
    ])
    expect(bumpShareViews).not.toHaveBeenCalled()
    expect(html).not.toContain('undoHash')
    expect(links.some((href) => href.includes('counselor'))).toBe(false)
  })
})

describe('the same link, sent to a friend', () => {
  it('speaks to somebody who is not one of the two', async () => {
    const { html, text } = await open('dating', 'friend')
    expect(text).toContain('A friend made this from two birthdays.')
    expect(text).not.toContain('Maya made this')
    expect(text).not.toContain('Wrong date?')
    expect(text).not.toContain('Put your shoes on.')
    // The first thing to press is the way to an own one.
    const [first] =
      html.match(/<(?:a|button)[^>]*>(?:<[^>]+>)*Try it with your own two birthdays/) ?? []
    expect(first).toBeTruthy()
    expect(html.indexOf('Try it with your own')).toBeLessThan(html.indexOf('A normal week'))
  })
})

describe('a link about a crush', () => {
  it('has the other person’s name nowhere, not on the page, not in the preview text', async () => {
    const { html, text } = await open('crush')
    expect(html).not.toContain('Maya')
    expect(text).toContain('the Mountain')
    expect(JSON.stringify(await generateMetadata({ params: at('crush') }))).not.toContain('Maya')
  })

  it('has nothing to tick, and shows the friend the text before it goes out', async () => {
    const { html, text } = await open('crush')
    expect(html).not.toContain('type="checkbox"')
    expect(text).toContain('Before you write')
    expect(text).toMatch(/From \w+ to the Mountain/)
  })
})

describe('the preview in a chat', () => {
  // Nothing is fetched for a preview. The picture library tries it for its own code (a data: address)
  // and unpacks it by itself when that fails.
  const mocked = globalThis.fetch
  const fetched: string[] = []
  beforeAll(() => {
    globalThis.fetch = async (address) => {
      fetched.push(String(address))
      throw new Error('no network here')
    }
  })
  afterAll(() => {
    globalThis.fetch = mocked
    expect(fetched.filter((address) => !address.startsWith('data:'))).toEqual([])
  })

  it('has the pair as title, the sentence as text, and stays out of search engines', async () => {
    const meta = await generateMetadata({ params: at('dating') })
    expect(meta.title).toEqual({ absolute: 'The Flower and the Mountain | DestinyPal' })
    expect(meta.description).toBe('Ethan has a type, and it’s Maya.')
    expect(meta.robots).toEqual({ index: false, follow: false })
    expect(meta.alternates).toEqual({ canonical: '/r/dating' })
  })

  it.each(['dating', 'crush'])(
    'draws a real picture for %s',
    async (token) => {
      const res = await preview({ params: at(token) })
      const png = Buffer.from(await res.arrayBuffer())
      expect(png.subarray(1, 4).toString()).toBe('PNG')
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
    },
    30_000
  )
})

describe('a link of the old kind', () => {
  it('opens as before', async () => {
    const { text, links } = await open('old')
    expect(text).toContain('Easy together, slow to decide.')
    expect(text).toContain('71')
    expect(links.some((href) => href.startsWith('/compatibility/free'))).toBe(true)
    expect(bumpShareViews).toHaveBeenCalledWith('old')
  })

  it('and a link that is gone is a page that is not there', async () => {
    await expect(open('nothing')).rejects.toThrow('NOT_FOUND')
  })
})
