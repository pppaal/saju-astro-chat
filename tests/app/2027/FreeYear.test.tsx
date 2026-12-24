/**
 * /2027 with TWO_REPORTS on: the free page and the landing before it. The three example files are written
 * by the real tables, the purchase card and the birthday window are the real ones, only the network is a
 * stand-in. Made-up people.
 */
import {
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import adultFree from '../../fixtures/twoReports/year-single-and-with.free.json'
import adultReport from '../../fixtures/twoReports/year-single-and-with.json'
import noTimeFree from '../../fixtures/twoReports/year-no-birth-time.free.json'
import teenFree from '../../fixtures/twoReports/year-under-19.free.json'

const h = vi.hoisted(() => ({
  push: vi.fn(),
  apiFetch: vi.fn(),
  showLogin: vi.fn(),
  track: vi.fn(),
  session: 'authenticated',
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: h.push, refresh: vi.fn(), replace: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: h.session }) }))
vi.mock('@/contexts/LoginModalContext', () => ({
  useLoginModal: () => ({ showLogin: h.showLogin }),
}))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: h.track }))
vi.mock('@/lib/metrics/funnelOnce', () => ({
  trackFunnelOnce: h.track,
  currentViewKey: () => 'view',
}))
vi.mock('@/lib/api/ApiClient', () => ({ apiFetch: h.apiFetch }))

import FreeYear, { type FreeYearProps } from '@/app/2027/FreeYear'
import type { FreeYearVersions } from '@/app/2027/loadFreeYear'
import { packCoverLine } from '@/app/2027/packCover'
import YearLanding from '@/app/2027/YearLanding'
import { yearReportInside } from '@/app/2027/yearReportCopy'
import { inLanguage } from '@/lib/destiny/twoReports/inLanguage'
import { QUESTION } from '@/lib/destiny/twoReports/question'
import type { YearFree, YearlyReport } from '@/lib/destiny/twoReports/types'
import type { YearReportBirthBody } from '@/lib/destiny/yearReport/input'

configure({ asyncUtilTimeout: 15_000 })

const DENVER: YearReportBirthBody = {
  birthDate: '1994-08-19',
  birthTime: '09:55',
  birthTimeUnknown: false,
  gender: 'female',
  latitude: 39.74,
  longitude: -104.99,
  timezone: 'America/Denver',
  birthCityUnknown: false,
}
const NO_TIME: YearReportBirthBody = {
  ...DENVER,
  birthDate: '1988-11-03',
  birthTime: undefined,
  birthTimeUnknown: true,
}
const NO_CITY: YearReportBirthBody = {
  birthDate: '1988-11-03',
  birthTime: '09:55',
  birthTimeUnknown: false,
  gender: 'male',
  timezone: 'America/Denver',
  birthCityUnknown: true,
}

const freeIn = (file: unknown, lang: 'en' | 'ko') => inLanguage(file, lang) as FreeYearVersions

function page(over: Partial<FreeYearProps> & { file?: unknown } = {}) {
  const { file = adultFree, lang = 'en', birth = DENVER, ...rest } = over
  return (
    <FreeYear
      key={JSON.stringify(birth)}
      lang={lang}
      year={2027}
      price={25}
      free={freeIn(file, lang)}
      question={inLanguage(QUESTION, lang)}
      birth={birth}
      place="Denver"
      viewerTz="America/Denver"
      owned={{ reportId: null, hasAny: false }}
      {...rest}
    />
  )
}

const headline = () => screen.getByRole('heading', { level: 1 })
const pay = () => screen.getByRole('button', { name: /^Unlock for/ })
const sent = () => JSON.parse(h.apiFetch.mock.calls[0][1].body)
const answerWith = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))

beforeEach(() => {
  h.session = 'authenticated'
  h.apiFetch.mockImplementation(
    async () =>
      new Response(JSON.stringify({ error: 'not now' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      })
  )
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 401 }))
  )
  window.localStorage.clear()
  window.sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe('the free page', () => {
  it('opens with the face, one sentence, the month and why, and one main button', () => {
    render(page())
    const { single } = adultFree
    expect(headline()).toHaveTextContent('Look for this face in August.')
    expect(screen.getByAltText(single.art.alt.en)).toBeInTheDocument()
    expect(screen.getByText(/You were born on an Ox day/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Get the exact day' })).toHaveAttribute('href', '#full')
    expect(document.getElementById('full')).toContainElement(pay())
    expect(h.track).toHaveBeenCalledWith('year.preview_view', 'view')
  })

  it.each([
    ['en', adultFree],
    ['ko', adultFree],
    ['en', noTimeFree],
    ['ko', noTimeFree],
    ['en', teenFree],
    ['ko', teenFree],
  ] as const)('sells the day and never shows it: %s', (lang, file) => {
    const { container } = render(page({ lang, file }))
    // The birthday on the card is the reader's own; everything else must be without a day.
    screen.getByTestId('year-unlock-for').remove()
    const words = container.textContent ?? ''
    expect(words).not.toMatch(
      /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s\d|\d+\s?월\s?\d+|2027-\d\d/
    )
  })

  it('has nothing of the paid days in what the server sends', () => {
    const report = adultReport as unknown as YearlyReport
    const days = Object.values(report.versions).flatMap((v) =>
      v.calendar.days.map(({ date }) => date)
    )
    expect(days.length).toBeGreaterThan(10)
    const text = JSON.stringify(adultFree)
    for (const day of days) expect(text).not.toContain(day)
  })

  it('says what kind of year it is, and explains the month in the headline', () => {
    const { container } = render(page())
    const { single } = adultFree
    expect(screen.getByRole('heading', { name: single.year.headline.en })).toBeInTheDocument()
    for (const { name, text } of single.year.lines) {
      expect(screen.getByText(name.en)).toBeInTheDocument()
      expect(screen.getByText(text.en)).toBeInTheDocument()
    }
    expect(single.why.plain.en).toMatch(/August/)
    expect((container.textContent ?? '').replaceAll('\u00a0', ' ')).toContain(single.why.plain.en)
  })

  it('has one month of the report before the price, word for word behind its tap', () => {
    render(page())
    const { sample } = adultFree.single
    const row = screen.getByText(sample!.order.en).closest('details')!
    expect(row).not.toHaveAttribute('open')
    expect(row).toHaveTextContent(sample!.detail.en)
    expect(row).toHaveTextContent(sample!.why.plain.en)
    expect(row.compareDocumentPosition(pay())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    const bought = (adultReport as unknown as YearlyReport).versions.single!.months.rows
    expect(bought).toContainEqual(
      expect.objectContaining({ order: sample!.order, say: sample!.say })
    )
  })

  it('asks a friend about a face only when there is one', () => {
    render(page({ file: noTimeFree }))
    expect(screen.queryByRole('button', { name: /who is this/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Ask a friend: who should I meet?' })).toBeVisible()
  })
})

describe('the purchase', () => {
  const answered = (body: BodyInit | null, headers: Record<string, string>) =>
    h.apiFetch.mockImplementation(async () => new Response(body, { headers }))

  it('goes to the page of the report at once while the AI still writes', async () => {
    let line: ReadableStreamDefaultController<Uint8Array>
    const open = new ReadableStream<Uint8Array>({ start: (controller) => void (line = controller) })
    answered(open, { 'Content-Type': 'text/event-stream', 'X-Year-Report-Id': 'ckreport0001' })
    render(page())
    fireEvent.click(pay())
    // The stream has said nothing yet and is not over.
    await waitFor(() => expect(h.push).toHaveBeenCalledWith('/year-report/ckreport0001'))
    expect(screen.getByRole('button', { name: 'Making your report…' })).toBeDisabled()
    // The connection breaks later on: the server goes on writing, and nobody has to know.
    line!.error(new Error('gone'))
    await new Promise((done) => setTimeout(done, 20))
    expect(h.push).toHaveBeenCalledTimes(1)
    expect(h.apiFetch).toHaveBeenCalledTimes(1)
  })

  it('sends a new key after a report that failed, and the same one while nothing is known', async () => {
    const keys = () =>
      h.apiFetch.mock.calls.map(([, init]) => new Headers(init.headers).get('x-idempotency-key'))
    const press = async (frame: string) => {
      answered(frame, { 'Content-Type': 'text/event-stream', 'X-Year-Report-Id': 'ckreport0001' })
      const calls = h.apiFetch.mock.calls.length
      render(page())
      fireEvent.click(pay())
      await waitFor(() => expect(h.push).toHaveBeenCalledTimes(calls + 1))
      await new Promise((done) => setTimeout(done, 20))
      cleanup()
    }
    await press('data: {"done":true}\n\n')
    await press('data: {"done":true,"error":"not kept"}\n\n')
    await press('data: {"done":true}\n\n')
    const [first, second, third] = keys()
    expect(first).toBeTruthy()
    expect(second).toBe(first)
    expect(third).not.toBe(first)
  })

  it('goes there after a finished report as well', async () => {
    const done = JSON.stringify({ reportId: 'ckreport0002', status: 'completed', charged: true })
    answered(done, { 'Content-Type': 'application/json' })
    render(page())
    fireEvent.click(pay())
    await waitFor(() => expect(h.push).toHaveBeenCalledWith('/year-report/ckreport0002'))
  })
})

describe('the question before the purchase', () => {
  it('needs no answer: the button works, and the version stays open', async () => {
    render(page())
    // It stands before the headline, because the headline changes with it.
    const [first] = screen.getAllByRole('radio')
    expect(first.compareDocumentPosition(headline())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.getByRole('radio', { name: 'Single' })).toBeChecked()
    fireEvent.click(pay())
    await waitFor(() => expect(h.apiFetch).toHaveBeenCalledTimes(1))
    expect(h.apiFetch.mock.calls[0][0]).toBe('/api/year-report')
    expect(sent()).toEqual({ birth: DENVER, userTimezone: 'America/Denver', answer: 'unsaid' })
  })

  it.each([
    [['With someone'], 'with'],
    [['With someone', 'Single'], 'single'],
  ])('%j goes along with the purchase', async (names, answer) => {
    render(page())
    names.forEach(answerWith)
    fireEvent.click(pay())
    await waitFor(() => expect(h.apiFetch).toHaveBeenCalledTimes(1))
    expect(sent().answer).toBe(answer)
  })

  it('"With someone" shows the other version at once', () => {
    render(page())
    answerWith('With someone')
    expect(headline()).toHaveTextContent('Keep one evening in September for the two of you.')
    expect(within(document.getElementById('full')!).getByText(/the two of you/)).toBeInTheDocument()
    // The question of a friend belongs to the person to meet.
    expect(screen.queryByRole('button', { name: /Ask a friend/ })).toBeNull()
    answerWith('Single')
    expect(headline()).toHaveTextContent('Look for this face in August.')
  })

  it('is still answered after the sign-in, and only for this birthday', () => {
    h.session = 'unauthenticated'
    const { unmount } = render(page())
    answerWith('With someone')
    fireEvent.click(pay())
    expect(h.showLogin).toHaveBeenCalledTimes(1)
    expect(h.apiFetch).not.toHaveBeenCalled()
    expect(JSON.stringify({ ...window.sessionStorage })).not.toMatch(/1994|08-19/)
    unmount()

    h.session = 'authenticated'
    const again = render(page())
    expect(screen.getByRole('radio', { name: 'With someone' })).toBeChecked()
    again.rerender(page({ birth: { ...DENVER, birthDate: '1990-01-02' } }))
    expect(screen.getByRole('radio', { name: 'With someone' })).not.toBeChecked()
  })

  it('is not asked under 19, where nothing is about a partner', async () => {
    const { container } = render(page({ file: teenFree }))
    expect(headline()).toHaveTextContent('Speak up at school in March.')
    expect(screen.queryByRole('radio')).toBeNull()
    expect(screen.queryByRole('button', { name: /friend|someone/i })).toBeNull()
    expect(screen.getByRole('link', { name: 'Get the exact dates' })).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/\b(single|partner|date night|the two of you)\b/i)
    fireEvent.click(pay())
    await waitFor(() => expect(h.apiFetch).toHaveBeenCalledTimes(1))
    expect(sent().answer).toBe('unsaid')
  })
})

describe('a missing birth time or city', () => {
  it('asks for the time in the birthday window, or goes on without it', () => {
    render(page({ file: noTimeFree, birth: NO_TIME }))
    fireEvent.click(screen.getByRole('button', { name: 'Add my birth time' }))
    expect(screen.getByRole('dialog', { name: 'Your 2027: birth info' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: "I don't know it" }))
    expect(screen.queryByRole('button', { name: 'Add my birth time' })).toBeNull()
    expect(pay()).toBeEnabled()
  })

  it('asks for the city when that is the missing one', () => {
    render(page({ file: noTimeFree, birth: NO_CITY, place: null }))
    expect(screen.getByRole('button', { name: 'Add the city' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add my birth time' })).toBeNull()
  })

  it('asks for neither when the face is there, or when no part has a face', () => {
    const { unmount } = render(page())
    expect(screen.queryByRole('button', { name: /^Add/ })).toBeNull()
    unmount()
    render(page({ file: teenFree, birth: NO_TIME }))
    expect(screen.queryByRole('button', { name: /^Add/ })).toBeNull()
  })
})

describe('a birthday that already has its report', () => {
  it('leads to it, and has no price and no example', () => {
    render(page({ owned: { reportId: 'ckreport0001', hasAny: true } }))
    expect(screen.getByRole('link', { name: 'Open your 2027 report' })).toHaveAttribute(
      'href',
      '/year-report/ckreport0001'
    )
    expect(screen.queryByRole('button', { name: /^Unlock/ })).toBeNull()
    // The example month sells the report; whoever has it already reads all twelve there.
    expect(screen.queryByText('One of your twelve months.')).toBeNull()
  })

  it('names the reports of other birthdays quietly', () => {
    render(page({ owned: { reportId: null, hasAny: true } }))
    expect(pay()).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /saved to your account/ })).toHaveAttribute(
      'href',
      '/year-report'
    )
  })
})

describe('the list of what is inside', () => {
  const free = (over: Partial<YearFree>) =>
    yearReportInside('en', { version: 'single', days: 3, parts: ['person', 'you'], ...over })

  it('counts the days of this person, and promises none where there is none', () => {
    expect(free({ days: 3 })[0]).toBe('The exact day, and 2 more')
    expect(free({ days: 1 })[0]).toBe('The exact day')
    expect(free({ days: 0 }).join()).not.toMatch(/exact|scene/)
    expect(free({ version: 'young', days: 0, parts: ['work'] }).join()).not.toMatch(/exact/)
  })

  it('names only the parts that are there', () => {
    expect(free({})).toContain('Also: the person and one habit of yours')
    expect(free({ version: 'young', parts: ['work', 'you', 'hard'] })).toContain(
      'Also: school, one habit of yours and the heavy weeks'
    )
  })
})

describe('the landing', () => {
  it('shows the twelve faces, one button and the same price as before', () => {
    render(<YearLanding lang="en" year={2027} price={25} signedIn={false} report />)
    expect(headline()).toHaveTextContent('Which of these faces is in your 2027?')
    const faces = screen.getByRole('img', { name: 'Twelve portraits, printed in ink.' })
    expect(faces.querySelectorAll('img')).toHaveLength(12)
    expect(document.body.textContent).toContain(packCoverLine('en', 25))
    expect(document.body.textContent).not.toMatch(/Ipchun|only yours/i)
    fireEvent.click(screen.getAllByRole('button', { name: 'See mine, free' })[0])
    expect(screen.getByRole('dialog', { name: 'Your 2027: birth info' })).toBeInTheDocument()
  })

  it('is the old one, word for word, without the switch', () => {
    render(<YearLanding lang="en" year={2027} price={25} signedIn={false} />)
    expect(headline()).toHaveTextContent('Your 2027, on one calendar')
    expect(screen.queryByRole('img', { name: /portraits/ })).toBeNull()
  })
})
