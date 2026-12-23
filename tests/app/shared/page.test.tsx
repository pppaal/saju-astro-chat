/** /shared/[id]: what somebody sees who opens a link they were sent, whatever became of it. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SharedReading, type Shared } from '@/app/shared/[id]/SharedReading'
import { I18nProvider } from '@/i18n/I18nProvider'
import { axe } from '../../a11y/axe-helper'

vi.mock('next/navigation', () => ({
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

const open = (first: Shared | null = null) =>
  render(
    <I18nProvider initialLocale="en">
      <SharedReading id="abc123" first={first} />
    </I18nProvider>
  )
const heading = () => screen.findByRole('heading', { level: 1 })

beforeEach(() => vi.stubGlobal('scrollTo', vi.fn()))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('a link that works', () => {
  it('shows what was shared and that it is somebody else’s, with its own line breaks', async () => {
    const fetchMock = answers(reading(REPORT))
    const { container } = open()

    expect(await heading()).toHaveTextContent('2027 Year Report')
    expect(screen.getByText(/^Someone shared their 2027 with you/)).toBeInTheDocument()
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
    // One clear way on: no second button in the header.
    expect(screen.queryByRole('link', { name: 'Try it free' })).not.toBeInTheDocument()
    if (place !== '/2027') expect(places.join(' ')).not.toContain('/2027')
  })
})

describe('a reading that came with the page', () => {
  it('is there at once, and the visit is still counted, once', async () => {
    const fetchMock = answers(reading(REPORT))
    open(REPORT)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('2027 Year Report')
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/share/abc123'))
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it.each([refused(429), refused(503), new Error('offline')])(
    'stays when the count does not get through (%#)',
    async (answer) => {
      const fetchMock = answers(answer)
      open(REPORT)
      await waitFor(() => expect(fetchMock).toHaveBeenCalled())
      await act(async () => {})
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('2027 Year Report')
      expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    }
  )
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
