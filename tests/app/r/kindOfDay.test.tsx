/**
 * What a friend sees of a day or a month sent since the thirteen kinds of days: the picture of the day and
 * its name first. Older links hold no kind, and none is guessed for them.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ShareLinkPayload } from '@/lib/tarot/shareLink'
import { KIND_ROWS, SHARED_ROWS } from './rows'

const rows: Record<string, ShareLinkPayload> = { ...SHARED_ROWS, ...KIND_ROWS }
vi.mock('@/lib/tarot/shareLink', async (original) => ({
  ...(await original<object>()),
  getShareLink: vi.fn(async (token: string) => rows[token] ?? null),
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn() }))

import SharedReadingPage, { generateMetadata } from '@/app/r/[token]/page'

const params = (token: string) => ({ params: Promise.resolve({ token }) })
const open = async (token: string) => {
  render(await SharedReadingPage(params(token)))
  const pictures = [...document.querySelectorAll('[data-kind][data-state]')]
  return {
    h1: screen.getByRole('heading', { level: 1 }).textContent,
    pictures,
    of: (name: string) => pictures[0]?.getAttribute(name),
    file: pictures[0]?.querySelector('img')?.getAttribute('src'),
    text: screen.getByRole('main').textContent!,
  }
}

describe('a day sent to a friend', () => {
  it('has its name on top, then the picture, the date and one line', async () => {
    const page = await open('kind-day')
    expect(page.h1).toBe('Good day for a date')
    expect(page.pictures).toHaveLength(1)
    expect([page.of('data-kind'), page.of('data-state')]).toEqual(['date', 'good'])
    expect(page.file).toBe('/ink/kinds/v1/date-828.webp')
    // It is the first thing under the title, so it does not wait for scrolling.
    expect(page.pictures[0].querySelector('img')!.getAttribute('loading')).toBe('eager')
    expect(page.text).toContain('Fri, Dec 11, 2026')
    expect(page.text).toContain('Invite someone for coffee after work.')
    // One line is enough, and the name is not said twice.
    expect(page.text).not.toContain('Leave the long form')
    expect(page.text.match(/Good day/g)).toHaveLength(1)
  })

  it.each([
    ['kind-cloud', 'favor', 'easy', 'cross'],
    ['kind-rest', 'rest', 'easy', 'tick'],
  ])('%s: the sign on the picture', async (token, kind, state, sign) => {
    const page = await open(token)
    expect([page.of('data-kind'), page.of('data-state')]).toEqual([kind, state])
    expect(page.of('data-sign')).toBe(sign)
  })

  it('under 19: school instead of work', async () => {
    expect((await open('kind-school')).file).toBe('/ink/kinds/v1/work-under19-828.webp')
  })

  it('a sun without one kind is drawn as the sun', async () => {
    const page = await open('kind-any')
    expect(page.of('data-kind')).toBe('any')
    expect(page.file).toBeUndefined()
  })

  it('the title of the tab and of the preview is the name of the day', async () => {
    const meta = await generateMetadata(params('kind-day'))
    expect(meta.title).toEqual({ absolute: 'Good day for a date — DestinyPal' })
    expect(meta.description).toBe('Invite someone for coffee after work.')
  })

  it('an older link keeps its sentence, its mark and no picture', async () => {
    const page = await open('day')
    expect(page.h1).toBe('A good day to finish things.')
    expect(page.pictures).toHaveLength(0)
    expect(screen.getByTestId('share-day-mark').textContent).toContain('Best day')
  })
})

describe('a month sent to a friend', () => {
  it('has the month first and the picture of its best day under it', async () => {
    const page = await open('kind-month')
    expect(page.pictures).toHaveLength(1)
    expect([page.of('data-kind'), page.of('data-state')]).toEqual(['travel', 'best'])
    const grid = screen.getByTestId('share-month-grid')
    expect(grid.compareDocumentPosition(page.pictures[0])).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(page.text).toContain('Best day for a trip')
  })

  it('an older link has the month alone', async () => {
    expect((await open('calendar')).pictures).toHaveLength(0)
  })
})
