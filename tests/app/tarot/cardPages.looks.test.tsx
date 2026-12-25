// The card pages in both decks: the painted one while the switch TAROT_TABLE is off, and the ink deck of
// the tarot table while it is on.

import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CardLookProvider } from '@/components/tarot/cards/CardLook'
import { cardSlug } from '@/lib/tarot/cardPages'
import { tarotDeck } from '@/lib/tarot/data'
import { cardLookNow } from '@/lib/tarot/table/flag'

vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/link', async (original) => {
  const { default: Link } = await original<typeof import('next/link')>()
  return {
    default: (props: ComponentProps<typeof Link>) => (
      <Link data-prefetch={String(props.prefetch)} {...props} />
    ),
  }
})
vi.mock('next/navigation', () => ({
  usePathname: () => '/tarot/cards',
  useRouter: () => ({}),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

/** As the root layout does it: the server reads the switch and tells the page. */
const render = (page: ReactNode) =>
  renderToStaticMarkup(<CardLookProvider look={cardLookNow()}>{page}</CardLookProvider>)

async function renderList() {
  const { default: Page } = await import('@/app/tarot/cards/page')
  return render(await Page())
}

async function renderCard(slug: string) {
  const { default: Page } = await import('@/app/tarot/cards/[slug]/page')
  return render(await Page({ params: Promise.resolve({ slug }) }))
}

const pictures = (html: string) =>
  [...html.matchAll(/<img[^>]* src="([^"]+)"/g)]
    .map(([, src]) => src)
    .filter((src) => src.startsWith('/images/tarot'))

const text = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')

describe.each(['painted', 'ink'] as const)('the %s deck', (look) => {
  const folder = look === 'ink' ? '/images/tarot/ink-v1' : '/images/tarot/posters'

  beforeEach(() => void vi.stubEnv('TAROT_TABLE', look === 'ink' ? 'on' : 'off'))
  afterEach(() => void vi.unstubAllEnvs())

  it('lists all 78 cards, each with its own small picture and a link', async () => {
    const html = await renderList()
    const shown = pictures(html)
    expect(new Set(shown).size).toBe(78)
    expect(shown.every((src) => src.startsWith(look === 'ink' ? `${folder}/small/` : folder))).toBe(
      true
    )
    for (const card of tarotDeck) {
      expect(html).toContain(`href="/tarot/cards/${cardSlug(card.name)}"`)
    }
  })

  it('shows a card both ways up, in the same picture', async () => {
    const html = await renderCard('the-empress')
    expect(pictures(html)).toEqual([`${folder}/03-empress.webp`, `${folder}/03-empress.webp`])
    expect(html).toContain('alt="The Empress tarot card"')
    expect(html).toContain('alt="The Empress tarot card, upside down"')
  })

  it('offers motion only where there is a moving picture', async () => {
    expect((await renderCard('the-empress')).includes('See it move')).toBe(look === 'painted')
  })

  it('names the picture of this deck for search engines', async () => {
    const html = await renderCard('the-empress')
    const image = html.match(/"image":\s*"([^"]+)"/)?.[1] ?? ''
    expect(new URL(image).pathname).toBe(
      look === 'ink' ? `${folder}/03-empress.webp` : '/images/tarot/03-empress.webp'
    )
  })

  it('has a link preview with cards of this deck', async () => {
    const list = await import('@/app/tarot/cards/page')
    const card = await import('@/app/tarot/cards/[slug]/page')
    const params = Promise.resolve({ slug: 'the-empress' })
    for (const meta of [await list.generateMetadata(), await card.generateMetadata({ params })]) {
      const image = JSON.stringify(meta.openGraph?.images)
      expect(image).toContain(look === 'ink' ? '/og/tarot' : '/og/home')
    }
  })
})

it('asks the server for none of the 78 pages before somebody taps a card', async () => {
  expect((await renderList()).match(/data-prefetch="false"/g)).toHaveLength(78)
})

describe('what a card page says', () => {
  it('is all of the deck: every word, for both ways up, on all 78 pages', async () => {
    for (const card of tarotDeck) {
      const html = await renderCard(cardSlug(card.name))
      const words = text(html)
      expect(html.match(/<h1[^>]*>(.*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, '')).toBe(
        `${card.name} Tarot Card Meaning`
      )
      for (const side of [card.upright, card.reversed]) {
        expect(words, card.name).toContain(side.meaning)
        expect(words, card.name).toContain(`Advice · ${side.advice}`)
        for (const keyword of side.keywords) expect(words, card.name).toContain(keyword)
      }
    }
  })

  it('leads to one next step that is free, and on to the neighbours', async () => {
    const html = await renderCard('the-fool')
    expect(html).toContain('href="/tarot/daily"')
    expect(text(html)).toContain('Draw a free card of the day — no sign-up.')
    expect(html).toContain('href="/tarot/cards/king-of-pentacles"')
    expect(html).toContain('href="/tarot/cards/the-magician"')
    expect(html).toContain('href="/tarot/cards#major"')
  })

  it('does not ask whether Death will show up today, only whether the card will', async () => {
    expect(text(await renderCard('the-fool'))).toContain('Will The Fool show up for you today?')
    expect(text(await renderCard('death'))).toContain('Will the Death card show up for you today?')
  })
})
