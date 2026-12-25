// What a friend sees behind a shared link: what this is and whose, the result, one way to your own.
// And what the page must not tell: the sender's birth year, or how often robots opened the link.
import React from 'react'
import { screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from '../../a11y/axe-helper'
import { BARE_ROWS, FRIENDS_ROW, SHARED_ROWS } from './rows'

const seen = vi.hoisted(() => ({ counted: [] as string[], opened: vi.fn(async () => 12) }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND')
  },
  usePathname: () => '/r/x',
  useRouter: () => ({}),
}))
vi.mock('@/lib/tarot/shareLink', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/tarot/shareLink')>()),
  getShareLink: async (token: string) =>
    new Map<string, unknown>(
      Object.entries({ ...SHARED_ROWS, ...BARE_ROWS, friends: FRIENDS_ROW })
    ).get(token) ?? null,
  bumpShareViews: seen.opened,
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: (name: string) => seen.counted.push(name) }))

import SharedReadingPage, { generateMetadata } from '@/app/r/[token]/page'
import { paragraphs } from '@/app/r/[token]/paragraphs'
import { getCardImagePath } from '@/lib/tarot/tarot.types'

async function open(token: string) {
  const page = await SharedReadingPage({ params: Promise.resolve({ token }) })
  document.body.innerHTML = renderToStaticMarkup(page)
  return screen.getByRole('main')
}

beforeEach(() => {
  seen.counted.length = 0
  seen.opened.mockClear()
})

describe.each([
  ['calendar', 'My December: 3 good days', 'See your own month free', 'calendar.share.viewed'],
  ['day', 'A good day to finish things.', 'See your own days free', 'calendar.dayShare.viewed'],
  ['life', 'Around 51, the board flips once.', 'See your life curve free', 'life.share.viewed'],
  [
    'report',
    'Balanced · big-swinging Trailblazer',
    'See your own type free',
    'report.share.viewed',
  ],
  [
    'tarot',
    'You have been standing between two doors.',
    'Pull your own card',
    'tarot.share.viewed',
  ],
] as const)('a shared %s', (kind, title, button, counter) => {
  it('says that it is somebody’s, and has the button before the result', async () => {
    const main = await open(kind)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(within(main).getByRole('heading', { level: 1 })).toHaveTextContent(title)
    expect(main).toHaveTextContent(/Someone shared/)
    const [first, ...others] = within(main).getAllByRole('link')
    expect(first).toHaveTextContent(button)
    // The same button once more after the result, and one quiet link. Nothing else to choose from.
    expect(others.map((link) => link.textContent)).toEqual([button, 'What is DestinyPal?'])
  })

  it('counts the visit as before and says nothing about how often it was opened', async () => {
    const main = await open(kind)
    expect(seen.counted).toEqual(['share.viewed', counter])
    expect(seen.opened).not.toHaveBeenCalled()
    expect(main).not.toHaveTextContent(/times so far/)
  })

  it('has no emoji and nothing a screen reader trips over', async () => {
    const main = await open(kind)
    expect(main.textContent).not.toMatch(/[\p{Extended_Pictographic}]/u)
    expect((await axe(document.body)).violations).toEqual([])
  })
})

describe('what the pages show', () => {
  it('a life has ages, never the years that give the birth year away', async () => {
    const main = await open('life')
    expect(main).toHaveTextContent('Birth')
    expect(main).toHaveTextContent('Age 30')
    expect(main).toHaveTextContent('Highest around 51')
    expect(main).toHaveTextContent('Late bloomer')
    expect(main.innerHTML).not.toMatch(/19\d\d|20\d\d/)
  })

  it('a type has its drawing, and both halves of its sentence', async () => {
    const main = await open('report')
    expect(main.innerHTML).toContain('/ink/v1/wand.svg')
    expect(within(main).getByText('You see opportunity big.')).toBeInTheDocument()
    expect(within(main).getByText('It leaks at the finish.')).toBeInTheDocument()
    expect(main).toHaveTextContent('Both agree onFortune, Strength')
    expect(main).toHaveTextContent('They differ onTemperament')
  })

  it('cards are still pictures, and a reversed one stands upside down and says so', async () => {
    const main = await open('tarot')
    const cards = within(main).getAllByRole('listitem')
    expect(cards.map((card) => card.textContent)).toEqual([
      'The Hermit',
      'Two of Wands',
      'The Starupside down',
    ])
    const moving = new Set(Array.from({ length: 78 }, (_, id) => getCardImagePath(id)))
    for (const card of cards) {
      const picture = card.querySelector('img') as HTMLImageElement
      expect(moving.has(picture.getAttribute('src') as string)).toBe(false)
    }
    expect(cards[2].querySelector('img')).toHaveAttribute('data-turned')
  })

  it('a couple stands on the same page as the others, with its score and the way to match the sender', async () => {
    const main = await open('compatibility')
    expect(seen.counted).toEqual(['share.viewed', 'compatibility.share.viewed'])
    expect(within(main).getByRole('heading', { level: 1 })).toHaveTextContent(
      'You steady each other without trying.'
    )
    expect(main).toHaveTextContent('Someone shared a match with you: Mia and Leo')
    expect(main).toHaveTextContent('72Strong pullof 100')
    expect(main).toHaveTextContent('Opened 12 times so far')
    expect(main).toHaveTextContent('Mia is already filled in.')
    expect(
      within(main)
        .getAllByRole('link')
        .map((link) => link.textContent)
    ).toEqual(['See your match with Mia', 'See your match with Mia', 'What is DestinyPal?'])
    expect(main.textContent).not.toMatch(/[\p{Extended_Pictographic}→]/u)
    expect((await axe(document.body)).violations).toEqual([])
  })

  it('friends and family read nothing about love, in the page or in its title', async () => {
    const main = await open('friends')
    expect(main).toHaveTextContent('For friends and family')
    expect(main).toHaveTextContent('Leo and Ava')
    // Links without a name used to say "A", which is no name.
    expect(within(main).getAllByRole('link')[0]).toHaveTextContent('See how you two get along')
    const { openGraph } = await generateMetadata({ params: Promise.resolve({ token: 'friends' }) })
    expect(openGraph?.title).toBe('Leo & Ava — DestinyPal')
    expect(main.textContent).not.toMatch(/♥|match|compatib|chemistry|love|\/100/i)
  })

  it.each(['calendar', 'day', 'life', 'report', 'tarot'] as const)(
    'a %s without anything it may leave out still opens',
    async (kind) => {
      const main = await open(`bare-${kind}`)
      expect(within(main).getByRole('heading', { level: 1 })).not.toBeEmptyDOMElement()
      expect(main).not.toHaveTextContent(/undefined|null|NaN/)
      expect(main.innerHTML).not.toContain('NaN')
      expect((await axe(document.body)).violations).toEqual([])
    }
  )

  it('a link that is gone is "not found"', async () => {
    await expect(open('gone')).rejects.toThrow('NOT_FOUND')
  })
})

describe('paragraphs', () => {
  const sentence = 'You already know more about this than you like to admit to anybody. '

  it('leaves short pieces and given line breaks alone', () => {
    expect(paragraphs('One.\n\nTwo. Three.\n')).toEqual(['One.', 'Two. Three.'])
  })

  it('cuts a wall after whole sentences and loses no word', () => {
    const wall = sentence.repeat(11).trim()
    const parts = paragraphs(wall)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.join(' ')).toBe(wall)
    for (const part of parts) {
      expect(part.endsWith('.')).toBe(true)
      expect(part.length).toBeLessThan(420)
    }
  })
})
