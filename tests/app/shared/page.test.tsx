/** /shared/[id]: what somebody sees who opens a link they were sent, whatever became of it. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SharedResultPage from '@/app/shared/[id]/page'
import { I18nProvider } from '@/i18n/I18nProvider'
import { axe } from '../../a11y/axe-helper'

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'abc123' }),
  usePathname: () => '/shared/abc123',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

const REPORT = {
  type: 'year-report',
  title: 'My 2027 year report',
  description: 'A year to build.\nMy focus for 2027: rest',
  ctaOpen: true,
}

const answers = (...list: Array<Partial<Response> | Error>) => {
  const fetchMock = vi.fn()
  for (const answer of list) {
    if (answer instanceof Error) fetchMock.mockRejectedValueOnce(answer)
    else fetchMock.mockResolvedValueOnce(answer)
  }
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const reading = (data: object) => ({ ok: true, status: 200, json: async () => data })
const refused = (status: number) => ({ ok: false, status, json: async () => ({}) })

const open = () =>
  render(
    <I18nProvider initialLocale="en">
      <SharedResultPage />
    </I18nProvider>
  )
const heading = () => screen.findByRole('heading', { level: 1 })

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  // The page runs in the browser, which never sees the switch: the answer of the server says it.
  delete process.env.TWO_REPORTS
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('a link that works', () => {
  it('shows what was shared and where it came from, with its own line breaks', async () => {
    const fetchMock = answers(reading(REPORT))
    const { container } = open()

    expect(await heading()).toHaveTextContent('2027 Year Report')
    expect(screen.getByText('Shared from DestinyPal')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'My 2027 year report' })).toBeInTheDocument()
    expect(screen.getByText(/A year to build\./).textContent).toBe(REPORT.description)
    expect(fetchMock).toHaveBeenCalledWith('/api/share/abc123')
    expect((await axe(container)).violations).toEqual([])
  })

  it.each([
    ['the report while it is sold', REPORT, '/2027'],
    ['the report when it is not', { ...REPORT, ctaOpen: false }, '/calendar'],
    ['tarot', { type: 'tarot', title: 'Three cards' }, '/tarot'],
    ['a couple', { type: 'compatibility', title: 'Us' }, '/compatibility/free'],
    ['something from long ago', { type: 'iching', title: 'Old' }, '/calendar'],
  ])('leads on to a place that fits: %s', async (_what, data, place) => {
    answers(reading(data))
    open()
    await heading()
    const main = screen.getByRole('main')
    const places = Array.from(main.querySelectorAll('a'), (link) => link.getAttribute('href') ?? '')
    expect(places).toContain(place)
    if (place !== '/2027') expect(places.join(' ')).not.toContain('/2027')
  })
})

describe('a shared report of the year', () => {
  it.each([
    ['the calendar', REPORT, /The whole 2027 calendar costs/],
    ['the new report', { ...REPORT, newYearly: true }, /The whole 2027 report costs/],
  ])('names what /2027 sells today: %s', async (_what, data, note) => {
    answers(reading(data))
    open()
    expect(await screen.findByText(note)).toBeInTheDocument()
  })
})

describe('a link that does not', () => {
  it.each([404, 410, 400])('says that the link is the matter (%i)', async (status) => {
    answers(refused(status))
    open()
    expect(await heading()).toHaveTextContent('We can’t open this shared link')
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See what’s free' })).toHaveAttribute('href', '/free')
    expect(screen.getByRole('link', { name: 'Home page' })).toHaveAttribute('href', '/')
  })

  it.each([
    ['our server fails', refused(503), 'We couldn’t load this reading'],
    ['the network is gone', new Error('offline'), 'We couldn’t load this reading'],
    ['there were too many tries', refused(429), 'Too many tries at once'],
  ])('does not blame the link when %s, and tries again in place', async (_why, first, words) => {
    const fetchMock = answers(first, reading(REPORT))
    open()
    expect(await heading()).toHaveTextContent(words)
    expect(document.body.textContent).not.toContain('run out')

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('2027 Year Report')
    )
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
