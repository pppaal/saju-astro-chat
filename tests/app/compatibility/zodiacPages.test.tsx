/** The list of all zodiac pairs and the page of one pair, as the server sends them. */
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  usePathname: () => '/compatibility/zodiac',
  notFound: vi.fn(),
  permanentRedirect: vi.fn(),
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))

import ZodiacPairPage from '@/app/compatibility/zodiac/[pair]/page'
import { dotsFor, matchesOf } from '@/app/compatibility/zodiac/matches'
import ZodiacIndexPage from '@/app/compatibility/zodiac/page'
import { allPairSlugs, computeZodiacCompat } from '@/lib/compatibility/zodiacCompat'
import { getAnimalBySlug, ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import { linksIn, showPage } from '../../helpers/sitePage'

const main = () => document.querySelector('main')!
const pairLinks = (box: ParentNode) =>
  linksIn(box).filter((href) => href.startsWith('/compatibility/zodiac/'))
const showPair = async (pair: string) =>
  showPage(await ZodiacPairPage({ params: Promise.resolve({ pair }) }))

afterEach(cleanup)

describe('/compatibility/zodiac', () => {
  it('leads to all 78 pairs, twelve under each sign', async () => {
    showPage(await ZodiacIndexPage())
    expect([...new Set(pairLinks(main()))].sort()).toEqual(
      allPairSlugs()
        .map((slug) => `/compatibility/zodiac/${slug}`)
        .sort()
    )
    const folds = [...main().querySelectorAll('details')]
    expect(folds.map((fold) => fold.querySelector('h3')?.textContent)).toEqual(
      ZODIAC_ANIMALS.map(({ en }) => `${en} matches`)
    )
    for (const fold of folds) expect(pairLinks(fold)).toHaveLength(12)
  })

  it('puts the best matches of a sign first', () => {
    const scores = matchesOf(getAnimalBySlug('rat')!, 'en').map(({ note }) =>
      Number(note?.split(', ')[1])
    )
    expect(scores[0]).toBe(93)
    expect(scores).toEqual([...scores].sort((a, b) => b - a))
  })
})

describe('/compatibility/zodiac/[pair]', () => {
  it('says how well the two fit, why, and one way to find out more', async () => {
    await showPair('rat-ox')
    const match = computeZodiacCompat(getAnimalBySlug('rat')!, getAnimalBySlug('ox')!)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Rat & Ox Compatibility')
    expect(screen.getByRole('heading', { name: match.headline.en })).toBeTruthy()
    expect(main().textContent).toContain(`${match.gradeLabel.en}, ${match.score}/100`)
    for (const text of [match.body.en, match.goodSide.en, match.watchSide.en]) {
      expect(main().textContent).toContain(text)
    }
    const next = within(screen.getByRole('region', { name: 'What about the two of you?' }))
    expect(next.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/compatibility/free',
      '/free',
    ])
  })

  it('lists the other matches of the first sign, not itself', async () => {
    await showPair('rat-ox')
    const others = pairLinks(screen.getByRole('region', { name: 'Other Rat matches' }))
    expect(new Set(others).size).toBe(11)
    expect(others).not.toContain('/compatibility/zodiac/rat-ox')
  })

  it('fills one dot for each step of the five grades', () => {
    expect([40, 49, 50, 61, 62, 74, 75, 87, 88, 100].map(dotsFor)).toEqual([
      1, 1, 2, 2, 3, 3, 4, 4, 5, 5,
    ])
  })
})
