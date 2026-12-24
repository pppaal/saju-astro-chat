import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ usePathname: () => '/compatibility/free' }))
const session = vi.hoisted(() => ({ status: 'unauthenticated' }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: null, status: session.status }),
  signIn: vi.fn(),
}))
const api = vi.hoisted(() => ({
  fetchReport: vi.fn(),
  fetchDates: vi.fn(),
  makeLink: vi.fn(),
  takeLinkBack: vi.fn(),
  fetchInvite: vi.fn(),
  fetchMyInvite: vi.fn(),
}))
vi.mock('@/components/compatibility/couple/api', () => api)
const trackFunnel = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel }))
vi.mock('@/lib/compatibility/couplePicture/draw', () => ({ drawPicture: vi.fn() }))

import { saveBirthInfo } from '@/app/(main)/birthInfoStorage'
import { parseCompatCounselorPersons } from '@/app/compatibility/lib/counselorHandoff'
import { CoupleExample } from '@/components/compatibility/couple/CoupleExample'
import { CouplePage, type Landing } from '@/components/compatibility/couple/CouplePage'
import { NOBODY } from '@/components/compatibility/couple/draft'
import { keepForm, readShown } from '@/components/compatibility/couple/storage'
import { COUPLE_WORDS } from '@/components/compatibility/couple/words'
import { ToastProvider } from '@/components/ui/Toast'
import { I18nProvider } from '@/i18n/I18nProvider'
import type { CoupleReport } from '@/lib/compatibility/coupleReport/types'
import { shareBrandDomain } from '@/lib/share/storyBrand'
import { axe } from '../../../a11y/axe-helper'
import { CRUSH, DATING, DATING_DATES, FRIENDS, UNDER18 } from './fixtures'

const HOME = '/compatibility/free'
const LINK = { token: 'tok', url: 'https://destinypal.com/r/tok', undo: 'secret' }

const wrap = (page: ReactNode) => (
  <I18nProvider initialLocale="en">
    <ToastProvider>{page}</ToastProvider>
  </I18nProvider>
)
const open = (address = HOME, landing?: Landing) => {
  window.history.replaceState(null, '', address)
  return render(
    wrap(
      <CouplePage locale="en" landing={landing} example={<CoupleExample locale="en" />}>
        <p>Questions</p>
      </CouplePage>
    )
  )
}

const write = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
}
const pressRead = () => press('Read the two of us')

function fill(kind = 'Dating') {
  write('Your birthday', '03141993')
  write('Their birthday', '11021991')
  fireEvent.click(screen.getByLabelText(kind))
}

/** From the empty form to the finished report. */
async function read(report: CoupleReport = DATING) {
  api.fetchReport.mockResolvedValue({ data: { report } })
  const page = open()
  fill(
    report.form === 'crush' ? 'A crush' : report.form === 'friends' ? 'Friends or family' : 'Dating'
  )
  await pressRead()
  await screen.findByRole('heading', { level: 1, name: report.lead.text.en })
  return page
}

const events = () => trackFunnel.mock.calls.map(([name]) => name)
const copied = () => vi.mocked(navigator.clipboard.writeText).mock.calls.map(([text]) => text)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 12) })
  session.status = 'unauthenticated'
  sessionStorage.clear()
  localStorage.clear()
  trackFunnel.mockClear()
  for (const call of Object.values(api)) call.mockReset()
  api.fetchDates.mockResolvedValue({ data: { dates: DATING_DATES, sealed: 'sealed-dates' } })
  api.makeLink.mockResolvedValue({ data: LINK })
  api.takeLinkBack.mockResolvedValue({ data: {} })
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', async () => ({ ok: false }))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.stubGlobal('navigator', {
    ...window.navigator,
    onLine: true,
    clipboard: { writeText: vi.fn(async () => {}) },
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('the form', () => {
  it('asks for two birthdays and one thing more, and is easy to use without eyes', async () => {
    const { container } = open()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Korean compatibility test by birthday'
    )
    expect(screen.getAllByRole('radio')).toHaveLength(4)
    expect(screen.getByLabelText('Your birthday').getAttribute('inputmode')).toBe('numeric')
    // Times and cities are not even on the page before somebody opens that part.
    expect(screen.queryByLabelText('Birth time')).toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it('names everything that is missing at once and goes to the first one', async () => {
    open()
    await pressRead()
    expect(screen.getAllByRole('alert').map((note) => note.textContent)).toEqual([
      'Type your birthday first: month, day, year.',
      'Type their birthday: month, day, year.',
      'Tap one, so we know how to write it.',
    ])
    expect(document.activeElement).toBe(screen.getByLabelText('Your birthday'))
    expect(api.fetchReport).not.toHaveBeenCalled()
  })

  it('takes a note away as soon as its field is mended', async () => {
    open()
    await pressRead()
    write('Your birthday', '03141993')
    expect(screen.queryByText('Type your birthday first: month, day, year.')).toBeNull()
    expect(screen.getByText('Type their birthday: month, day, year.')).toBeTruthy()
  })

  it('sends the two dates and what the two are, nothing else', async () => {
    await read()
    expect(api.fetchReport).toHaveBeenCalledWith({
      kind: 'dating',
      first: { name: null, birthDate: '1993-03-14', birthTime: null, place: null },
      second: { name: null, birthDate: '1991-11-02', birthTime: null, place: null },
      timeZone: expect.any(String),
    })
  })

  it('keeps everything that was typed when the network is gone', async () => {
    api.fetchReport.mockResolvedValue({ trouble: 'offline' })
    open()
    fill()
    await pressRead()
    expect(screen.getByRole('alert').textContent).toContain('You’re offline.')
    expect(screen.getByLabelText<HTMLInputElement>('Your birthday').value).toBe('03 / 14 / 1993')
    expect(events()).toEqual([])
  })

  it('offers the friends version when somebody is under 18', async () => {
    const text = { en: 'One of you is under 18, so we only read friends and family here.', ko: '' }
    api.fetchReport.mockResolvedValueOnce({ data: { refused: { why: 'under18', text } } })
    api.fetchReport.mockResolvedValueOnce({ data: { report: UNDER18 } })
    open()
    fill()
    await pressRead()
    expect(screen.getByRole('alert').textContent).toContain(text.en)
    await press('Read it as friends or family')
    expect(api.fetchReport.mock.lastCall?.[0].kind).toBe('friends')
    expect(screen.getByRole('heading', { level: 1, name: UNDER18.lead.text.en })).toBeTruthy()
  })

  it('fills in the own birthday this browser knows, but never over something typed', async () => {
    saveBirthInfo({
      name: 'Maya Johnson',
      birthDate: '1993-03-14',
      birthTime: '22:34',
      gender: 'female',
      city: '',
    })
    const mine = () => screen.getByLabelText<HTMLInputElement>('Your birthday').value
    open()
    await waitFor(() => expect(mine()).toBe('03 / 14 / 1993'))
    expect(screen.getByLabelText<HTMLInputElement>('Your first name, optional').value).toBe('Maya')
    // The time is in the folded part. The form says that it counts.
    expect(screen.getByText('With 10:34 PM.')).toBeTruthy()

    cleanup()
    sessionStorage.clear()
    open()
    write('Your birthday', '0101')
    // The memory of this browser comes a moment later, and by now something stands there.
    await act(async () => {
      await import('@/components/compatibility/couple/saved')
    })
    await act(async () => {})
    expect(mine()).toBe('01 / 01 / ')
  })

  it('brings the city search along only when somebody opens that part', async () => {
    open()
    expect(screen.queryByLabelText('Birth city')).toBeNull()
    const fold = screen.getByText('Add birth times or cities').closest('details') as HTMLElement
    await act(async () => {
      fold.setAttribute('open', '')
      fireEvent(fold, new Event('toggle'))
    })
    expect(document.querySelectorAll('input[type=time]')).toHaveLength(2)
    // Until it is there, the field already stands in its place.
    expect(screen.getAllByLabelText('Birth city')).toHaveLength(2)
    await waitFor(() => expect(screen.getAllByRole('combobox')).toHaveLength(2), {
      timeout: 25_000,
    })
  }, 30_000)
})

describe('typing before the scripts are there', () => {
  /** A slow phone: the page can be read and filled in, and nothing listens yet. */
  function early(act: (page: { write: (label: string, value: string) => void }) => void) {
    const page = wrap(
      <CouplePage locale="en" example={null}>
        {null}
      </CouplePage>
    )
    const container = document.body.appendChild(document.createElement('div'))
    container.innerHTML = renderToString(page)
    act({
      write: (label, value) => {
        ;(within(container).getByLabelText(label) as HTMLInputElement).value = value
      },
    })
    render(page, { container, hydrate: true })
    return container
  }
  const shown = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value

  it('keeps what stands in the fields, what the two are, and what is unfolded', async () => {
    const container = early(({ write }) => {
      write('Your birthday', '03141993')
      write('Your first name, optional', 'Maya')
      write('Their birthday', '1102')
      ;(screen.getByLabelText('Dating') as HTMLInputElement).checked = true
      document.querySelector('details')?.setAttribute('open', '')
    })
    expect(shown('Your birthday')).toBe('03 / 14 / 1993')
    expect(shown('Your first name, optional')).toBe('Maya')
    expect(shown('Their birthday')).toBe('11 / 02 / ')
    expect((screen.getByLabelText('Dating') as HTMLInputElement).checked).toBe(true)
    expect(container.querySelectorAll('input[type=time]')).toHaveLength(2)

    // The page knows it, too: nothing but the rest of the date is missing.
    fireEvent.change(screen.getByLabelText('Their birthday'), { target: { value: '11021991' } })
    api.fetchReport.mockResolvedValue({ data: { report: DATING } })
    await pressRead()
    const [request] = api.fetchReport.mock.calls[0]
    expect(request).toMatchObject({
      kind: 'dating',
      first: { name: 'Maya', birthDate: '1993-03-14' },
      second: { birthDate: '1991-11-02' },
    })
  })

  it('takes the new birthday, not the one this tab remembers', () => {
    const them = { ...NOBODY, name: 'Ethan', birthday: '11 / 02 / 1991', time: '07:15' }
    keepForm({ me: { ...NOBODY, birthday: '03 / 14 / 1993' }, them, kind: 'dating' })
    early(({ write }) => write('Their birthday', '07041990'))
    expect(shown('Your birthday')).toBe('03 / 14 / 1993')
    expect(shown('Their birthday')).toBe('07 / 04 / 1990')
    expect(shown('Their first name, optional')).toBe('')
    expect((screen.getByLabelText('Dating') as HTMLInputElement).checked).toBe(true)
  })

  it('a press on the button before that neither leaves the page nor loses anything', () => {
    // A form of a window that is not in a window sends nothing. The scripts take over later.
    open()
    expect(document.querySelector('form')?.getAttribute('method')).toBe('dialog')
  })
})

describe('the report', () => {
  it('opens at its sentence, has its own step in the history and gets the dates afterwards', async () => {
    let arrive: (answer: unknown) => void = () => {}
    api.fetchDates.mockReturnValue(new Promise((resolve) => (arrive = resolve)))
    await read()
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
    expect(window.location.hash).toBe('#report')
    expect(events()).toEqual(['compat_free.report_viewed'])
    expect(screen.getByText('Comparing both your calendars, day by day')).toBeTruthy()

    await act(async () => arrive({ data: { dates: DATING_DATES, sealed: 'sealed-dates' } }))
    expect(screen.getByText('Monday, January 4')).toBeTruthy()
    expect(api.fetchDates).toHaveBeenCalledTimes(1)
  })

  it('has one h1, headings in order and nothing an axe check finds', async () => {
    const { container } = await read()
    await screen.findByText('Monday, January 4')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect((await axe(container)).violations).toEqual([])
  })

  it('goes back to the filled form and forward to the report', async () => {
    await read()
    window.history.replaceState(null, '', HOME)
    act(() => void window.dispatchEvent(new PopStateEvent('popstate')))
    expect(screen.getByLabelText<HTMLInputElement>('Their birthday').value).toBe('11 / 02 / 1991')
    expect(screen.getByLabelText<HTMLInputElement>('Dating').checked).toBe(true)
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))

    window.history.replaceState(null, '', '#report')
    act(() => void window.dispatchEvent(new PopStateEvent('popstate')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(DATING.lead.text.en)
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
    expect(api.fetchReport).toHaveBeenCalledTimes(1)
  })

  it('is still there after a reload, with its ticks and dates', async () => {
    const { unmount } = await read()
    await screen.findByText('Monday, January 4')
    fireEvent.click(screen.getAllByRole('checkbox')[0])
    unmount()
    open(`${HOME}#report`)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(DATING.lead.text.en)
    expect(screen.getAllByRole<HTMLInputElement>('checkbox')[0].checked).toBe(true)
    expect(screen.getByText('Monday, January 4')).toBeTruthy()
    expect(api.fetchReport).toHaveBeenCalledTimes(1)
    expect(api.fetchDates).toHaveBeenCalledTimes(1)
  })

  it('shows the form when a new tab opens the address of the report', () => {
    open(`${HOME}#report`)
    expect(screen.getByLabelText('Your birthday')).toBeTruthy()
    expect(window.location.hash).toBe('')
  })

  it('keeps the empty form out of sight until it is known whether a report belongs here', () => {
    // The style hides the page while the part with this name is what the address points to.
    const fromServer = document.createElement('div')
    fromServer.innerHTML = renderToString(
      wrap(
        <CouplePage locale="en" example={null}>
          {null}
        </CouplePage>
      )
    )
    expect(fromServer.querySelector('#report input')).toBeTruthy()
    open(`${HOME}#report`)
    expect(document.getElementById('report')).toBeNull()
  })

  it('lets the visitor try again when the dates did not come', async () => {
    api.fetchDates.mockResolvedValueOnce({ trouble: 'failed' })
    await read()
    await screen.findByText('The dates didn’t load.')
    await press('Try again')
    expect(screen.getByText('Monday, January 4')).toBeTruthy()
  })

  it('gives every date its mark and its own reason', async () => {
    await read()
    for (const { label, mark, text, why } of DATING_DATES.days!) {
      const item = (await screen.findByText(label.en, { exact: false })).parentElement!
      expect(item.textContent).toBe(`${label.en} ${mark.en}${text.en}${why.text.en}`)
    }
  })

  it('leaves out dates that are over', async () => {
    vi.setSystemTime(new Date(2027, 0, 20, 12))
    await read()
    await screen.findByText('Friday, February 12')
    expect(screen.queryByText('Monday, January 4')).toBeNull()
  })

  it('folds what the first reading does not need, and nothing of it is lost', async () => {
    await read()
    await screen.findByText('Monday, January 4')
    const folded = (text: string) => {
      const part = screen.getByText(text).closest('details:not([class*="reason"])')
      return part ? part.querySelector('summary')?.textContent : null
    }
    expect(folded(DATING_DATES.months!.items[0].text.en)).toBe('Later dates')
    expect(folded(DATING.basis.method.en)).toBe('Where this comes from')
    expect(folded(DATING.week[0].text.en)).toBeNull()
    expect(folded(COUPLE_WORDS.en.bothEnd)).toBeNull()
  })

  it('lets both of them end the argument, never one of the two', async () => {
    const page = await read()
    const { closes } = DATING.argument!
    expect(closes.map(({ speaker }) => speaker)).toEqual([0, 1])
    for (const { say } of closes) expect(page.container.textContent).toContain(say.en)
  })

  it('opens a report that was stored before both of them had a sentence', async () => {
    const { closes, ...argument } = DATING.argument!
    const page = await read({ ...DATING, argument: argument as never })
    expect(page.container.textContent).toContain(argument.turns[0].says.en)
    expect(page.container.textContent).not.toContain(closes[0].say.en)
    expect(page.container.textContent).not.toContain(COUPLE_WORDS.en.bothEnd)
  })

  it('has two dates at once and the rest under “Later dates”', async () => {
    const [day] = DATING_DATES.days!
    const days = [4, 5, 6, 7, 8].map((date) => ({
      ...day,
      from: `2027-01-0${date}`,
      to: `2027-01-0${date}`,
      label: { en: `Day ${date}`, ko: `${date}일` },
    }))
    api.fetchDates.mockResolvedValue({ data: { dates: { ...DATING_DATES, days }, sealed: 's' } })
    await read()
    await screen.findByText('Day 4')
    const later = (label: string) =>
      screen.getByText(label).closest('details')?.querySelector('summary')?.textContent ?? null
    expect(days.map(({ label }) => later(label.en))).toEqual([
      null,
      null,
      'Later dates',
      'Later dates',
      'Later dates',
    ])
  })

  it('names everything that was left out, also two things for one missing birth time', async () => {
    const wrong = vi.spyOn(console, 'error').mockImplementation(() => {})
    const left = (en: string) => ({
      person: 0 as const,
      missing: 'time' as const,
      text: { en, ko: en },
    })
    const leftOut = [left('No money habits for Ethan.'), left('No Moon sign for Ethan.')]
    await read({ ...DATING, basis: { ...DATING.basis, leftOut } })
    for (const { text } of leftOut) expect(screen.getByText(text.en)).toBeTruthy()
    expect(wrong).not.toHaveBeenCalled()
    wrong.mockRestore()
  })

  it('starts over with somebody else and keeps only the own birthday', async () => {
    await read()
    await press('Read it with somebody else')
    expect(screen.getByLabelText<HTMLInputElement>('Your birthday').value).toBe('03 / 14 / 1993')
    expect(screen.getByLabelText<HTMLInputElement>('Their birthday').value).toBe('')
  })
})

describe('the pull, what is easy, what takes work and what wins each of the two over', () => {
  const [aboutEthan, aboutMaya] = DATING.pulls!

  it('stands right after the headline, the hard one last, each with its own reason', async () => {
    const { container } = await read()
    const { pull, easy, work } = DATING.inShort!
    const text = container.textContent!
    const said = [pull!, easy, work!].flatMap((line) => [line.title, line.text, line.why!.text])
    const places = [DATING.lead.text, ...said, DATING.week[0].text].map(({ en }) =>
      text.indexOf(en)
    )
    expect(places).not.toContain(-1)
    expect(places).toEqual([...places].sort((a, b) => a - b))
  })

  it('has the text for the other one, and only says that there is one for the reader', async () => {
    // Maya filled in the form.
    await read()
    expect(screen.getByText(aboutEthan.note.en)).toBeTruthy()
    expect(screen.queryByText(aboutMaya.note.en)).toBeNull()
    expect(screen.getByText(COUPLE_WORDS.en.textOnYou('Ethan'))).toBeTruthy()
    // The card of the other one comes first: that is the one with something to do.
    const [first, second] = [aboutEthan, aboutMaya].map(({ keeps }) =>
      screen.getByText(keeps.text.en)
    )
    expect(first.compareDocumentPosition(second)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('is not there for friends, and nothing there speaks of attraction', async () => {
    await read(FRIENDS)
    expect(screen.queryByText(COUPLE_WORDS.en.pulls)).toBeNull()
    expect(screen.queryByText(/wins .* over/)).toBeNull()
  })
})

describe('sending it', () => {
  const sheet = () => within(screen.getByRole('dialog'))

  it('makes the link with the first press, copies message and link, and can take it back', async () => {
    await read()
    await screen.findByText('Monday, January 4')
    expect(api.makeLink).not.toHaveBeenCalled()

    fireEvent.click(screen.getAllByRole('button', { name: 'Send this to Ethan' })[0])
    await screen.findByText('Ready to send')
    const { first, second, kind } = api.fetchReport.mock.lastCall?.[0]
    expect(api.makeLink).toHaveBeenCalledWith(
      expect.objectContaining({ what: 'result', sealedDates: 'sealed-dates', first, second, kind })
    )
    fireEvent.click(sheet().getByRole('button', { name: 'Copy message and link' }))
    await sheet().findByText('Copied. Paste it in your chat.')
    expect(copied()).toEqual([`${DATING.messages.message.en}\n${LINK.url}`])
    expect(events()).toEqual([
      'compat_free.report_viewed',
      'compat_free.share_clicked',
      'compat_free.share_link',
    ])

    await act(async () => {
      fireEvent.click(sheet().getByRole('button', { name: 'Delete this link' }))
    })
    expect(api.takeLinkBack).toHaveBeenCalledWith(expect.objectContaining(LINK))
    expect(sheet().getByRole('status').textContent).toContain('Deleted.')
  })

  it('uses one link again and again, and puts the dates behind it once they are in', async () => {
    let arrive: (answer: unknown) => void = () => {}
    api.fetchDates.mockReturnValue(new Promise((resolve) => (arrive = resolve)))
    await read()
    const sendAndClose = async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Send this to Ethan' })[0])
      await screen.findByText('Ready to send')
      fireEvent.click(sheet().getByRole('button', { name: 'Done' }))
    }
    await sendAndClose()
    await sendAndClose()
    expect(api.makeLink).toHaveBeenCalledTimes(1)
    expect(api.makeLink.mock.lastCall?.[0]).not.toHaveProperty('again')

    await act(async () => arrive({ data: { dates: DATING_DATES, sealed: 'sealed-dates' } }))
    // Once, without a press, and behind the address that was sent already.
    expect(api.makeLink).toHaveBeenCalledTimes(2)
    expect(api.makeLink.mock.lastCall?.[0]).toMatchObject({
      what: 'result',
      sealedDates: 'sealed-dates',
      again: { token: LINK.token, undo: LINK.undo },
    })
    await sendAndClose()
    expect(api.makeLink).toHaveBeenCalledTimes(2)
    expect(readShown()?.links).toEqual([{ ...LINK, dated: true }])
  })

  it('takes a link back only after the dates went behind it, so nothing comes back', async () => {
    let arrive: (answer: unknown) => void = () => {}
    let written: (answer: unknown) => void = () => {}
    api.fetchDates.mockReturnValue(new Promise((resolve) => (arrive = resolve)))
    await read()
    fireEvent.click(screen.getAllByRole('button', { name: 'Send this to Ethan' })[0])
    await screen.findByText('Ready to send')
    api.makeLink.mockReturnValue(new Promise((resolve) => (written = resolve)))
    await act(async () => arrive({ data: { dates: DATING_DATES, sealed: 'sealed-dates' } }))
    await act(async () => {
      fireEvent.click(sheet().getByRole('button', { name: 'Delete this link' }))
    })
    expect(api.takeLinkBack).not.toHaveBeenCalled()
    await act(async () => written({ data: LINK }))
    expect(api.takeLinkBack).toHaveBeenCalledTimes(1)
  })

  it('says once and exactly what the link shows, with the rest one tap away', async () => {
    const says = (text: string | RegExp) => screen.queryAllByText(text).length
    const { linkKept } = COUPLE_WORDS.en
    const page = await read()
    const more = screen.getByText(COUPLE_WORDS.en.linkMore).closest('details')!
    expect(more.querySelector('summary')!.textContent).toBe(COUPLE_WORDS.en.birthdaysInLink)
    expect(says(linkKept.twoNames)).toBe(1)
    expect(page.container.textContent!.split('90 days').length - 1).toBe(1)
    // Everything else about the link is one tap away, and stands there.
    expect(more.open).toBe(false)
    page.unmount()
    sessionStorage.clear()
    await read({ ...DATING, people: DATING.people.map((one) => ({ ...one, name: null })) as never })
    expect(page.container.ownerDocument.body.textContent).toContain(linkKept.noName)
    expect(linkKept.noName).not.toMatch(/name/)
    expect(says(/first name|the name you typed/)).toBe(0)
  })

  /** The boxes under the lines of the report, not the one for the names on a picture. */
  const lines = () => {
    const names = screen.queryByLabelText(/Put our first names on it/)
    return screen.getAllByRole('checkbox').filter((box) => box !== names)
  }
  /** What the window shows after a press: the message and the link. */
  const sends = async (button: string | RegExp, at = 0) => {
    fireEvent.click(screen.getAllByRole('button', { name: button })[at])
    await screen.findByText('Ready to send')
    fireEvent.click(sheet().getByRole('button', { name: 'Copy message and link' }))
    await sheet().findByText('Copied. Paste it in your chat.')
    fireEvent.click(sheet().getByRole('button', { name: 'Done' }))
    return copied().at(-1)!
  }

  it('counts what is right, asks the other one and puts both into the message', async () => {
    await read()
    expect(lines()).toHaveLength(5)
    expect(screen.queryByText(/of 5 right/)).toBeNull()
    expect(screen.queryByText(COUPLE_WORDS.en.sameList('Ethan'))).toBeNull()
    expect(await sends('Send this to Ethan')).toBe(`${DATING.messages.message.en}\n${LINK.url}`)

    fireEvent.click(lines()[0])
    fireEvent.click(lines()[3])
    expect(screen.getByText('You say it got 2 of 5 right.')).toBeTruthy()
    expect(screen.getByText(COUPLE_WORDS.en.sameList('Ethan'))).toBeTruthy()
    const [message, url] = (await sends('Ask Ethan how many')).split('\n')
    expect(message).toMatch(/^I ticked 2 of 5\. This has never met us/)
    // Behind the "#", where no server sees it.
    expect(url).toBe(`${LINK.url}#t=10010`)
    expect(JSON.stringify(api.makeLink.mock.calls)).not.toMatch(/10010|tick/i)
    expect(await sends('Send this to Ethan')).toContain('#t=10010')
  })

  it('never tells a friend what the visitor ticked', async () => {
    await read()
    fireEvent.click(lines()[0])
    expect(await sends('Send it to a friend instead')).toMatch(/\/r\/tok\?to=friend$/)
  })

  it('tells the page behind the link that a friend reads it', async () => {
    await read()
    await press('Send it to a friend instead')
    expect(await screen.findByText('destinypal.com/r/tok?to=friend')).toBeTruthy()
  })

  it('uses the phone’s own sheet when there is one', async () => {
    const share = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...navigator, share, userActivation: { isActive: true } })
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    await read()
    await act(async () => {
      fireEvent.click(screen.getAllByRole('button', { name: 'Send this to Ethan' })[0])
    })
    expect(share).toHaveBeenCalledWith({ text: DATING.messages.message.en, url: LINK.url })
    // Sent: the window is out of the way again.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('says so when no link could be made, and tries again', async () => {
    api.makeLink.mockResolvedValueOnce({ trouble: 'failed' })
    await read()
    fireEvent.click(screen.getAllByRole('button', { name: 'Send this to Ethan' })[0])
    await screen.findByText('We couldn’t make the link just now. Try again in a moment.')
    fireEvent.click(sheet().getByRole('button', { name: 'Try again' }))
    await screen.findByText('Ready to send')
  })
})

describe('the argument as a picture', () => {
  const { note, share, save } = COUPLE_WORDS.en.argumentPicture
  const shown = () => screen.queryByText(note)

  it('stands right under the argument, and one tap turns it into the headline and back', async () => {
    await read()
    const box = shown()!
    expect(box.closest('section')?.querySelector('h2')?.textContent).toBe(DATING.argument!.title.en)
    const buttons = () =>
      screen.getAllByRole('button', { name: /^(Share|Save) (this|the) picture$/ }).length
    expect(buttons()).toBe(1)
    await press(COUPLE_WORDS.en.argumentPicture.toHeadline)
    expect(shown()).toBeNull()
    expect(screen.getByLabelText(/^Put our first names on it/)).toBeTruthy()
    expect(buttons()).toBe(1)
    await press(COUPLE_WORDS.en.picture.toArgument)
    expect(shown()).toBeTruthy()
    // The picture has our address on it, so the page does not need it a second time.
    expect(screen.queryByText(shareBrandDomain())).toBeNull()
  })

  it('is there for friends, and neither for a crush nor under 18', async () => {
    for (const [report, there] of [
      [FRIENDS, true],
      [CRUSH, false],
      [UNDER18, false],
    ] as const) {
      const { unmount } = await read(report)
      expect(Boolean(shown())).toBe(there)
      unmount()
      sessionStorage.clear()
    }
  })

  it('under 18 the lines can be ticked, and there is nothing to send', async () => {
    await read(UNDER18)
    fireEvent.click(screen.getAllByRole('checkbox')[0])
    expect(screen.getByText(/^You say it got 1 of \d right\.$/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^(Ask|Send)/ })).toBeNull()
    // Without a picture this is the part for a screenshot, so our address stands in it.
    const address = screen.getByText(shareBrandDomain())
    expect(address.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('who must not be sent anywhere', () => {
  it('under 18: no link, no picture, no counselor, and the page says why', async () => {
    await read(UNDER18)
    expect(screen.queryByRole('button', { name: /^Send/ })).toBeNull()
    expect(screen.queryByText('Your picture')).toBeNull()
    expect(screen.queryByText('Ask our AI counselor about you two')).toBeNull()
    expect(screen.getByText(/One of you is under 18/)).toBeTruthy()
  })

  it('a crush: says what it can’t know, has nothing to tick and asks a friend', async () => {
    await read(CRUSH)
    expect(
      screen.getByText('This can’t tell you if Maya likes you. It can tell you how to ask.')
    ).toBeTruthy()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.getAllByRole('button', { name: 'Ask a friend first' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Send it to a friend instead' })).toBeNull()
  })

  it('friends without names are called by their pictures and are asked to do the next one', async () => {
    await read(FRIENDS)
    expect(screen.getByRole('button', { name: 'Do one with the rest of the group' })).toBeTruthy()
    expect(screen.queryByLabelText(/^Put our first names on it/)).toBeNull()
  })
})

describe('the way to the counselor', () => {
  const sheet = () => within(screen.getByRole('dialog'))
  const choose = (who: string, answer: 'Woman' | 'Man') =>
    fireEvent.click(within(sheet().getByRole('group', { name: who })).getByLabelText(answer))
  const go = () => sheet().queryByRole('link', { name: 'Go to the counselor' })

  it('asks for the one thing the report did not need, and only there', async () => {
    await read()
    expect(document.body.textContent).not.toMatch(/\b(woman|man)\b/i)
    await press('Ask this question')
    expect(go()).toBeNull()
    await act(async () => {
      fireEvent.click(sheet().getByRole('button', { name: 'Go to the counselor' }))
    })
    expect(sheet().getAllByText('Tap one of the two.')).toHaveLength(2)
    choose('Maya', 'Woman')
    expect(sheet().getAllByText('Tap one of the two.')).toHaveLength(1)
    choose('Ethan', 'Man')
    expect(go()).toBeTruthy()
    expect(events()).toEqual(['compat_free.report_viewed', 'compat_free.counselor_cta'])
    expect((await axe(document.body)).violations).toEqual([])
  })

  it('takes both people along in this tab, and no birthday stands in the address', async () => {
    await read()
    await press('Ask this question')
    choose('Maya', 'Woman')
    choose('Ethan', 'Man')
    const link = go() as HTMLAnchorElement
    fireEvent.click(link)
    const { pathname, searchParams } = new URL(link.href)
    expect(pathname).toBe('/compatibility/counselor')
    expect(searchParams.get('draft')).toBe(DATING.ask?.en)
    expect(link.href).not.toMatch(/19\d\d|Maya/)
    expect(parseCompatCounselorPersons(searchParams.get('persons') ?? '')).toMatchObject([
      { name: 'Maya', date: '1993-03-14', time: '', timeUnknown: true, gender: 'F' },
      { name: 'Ethan', date: '1991-11-02', gender: 'M', relation: 'lover' },
    ])
  })

  it('does not ask again what this browser already knows about the visitor', async () => {
    saveBirthInfo({
      name: 'Maya Johnson',
      birthDate: '1993-03-14',
      birthTime: '10:34',
      gender: 'female',
      city: 'Boston, US',
      latitude: 42.36,
      longitude: -71.06,
      timeZone: 'America/New_York',
    })
    await read()
    await press('Ask this question')
    const mine = within(sheet().getByRole('group', { name: 'Maya' }))
    await waitFor(() =>
      expect((mine.getByLabelText('Woman') as HTMLInputElement).checked).toBe(true)
    )
  })
})

describe('the invite row at the very end', () => {
  it('is only for members, and copies their own link', async () => {
    session.status = 'authenticated'
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}'))
    )
    api.fetchMyInvite.mockResolvedValue({ data: { referralUrl: 'https://destinypal.com/?ref=ME' } })
    await read()
    expect(screen.getByText(/you get 10 credits and they get 5\./)).toBeTruthy()
    await press('Get your invite link')
    expect(copied()).toEqual(['https://destinypal.com/?ref=ME'])
    expect(screen.getByText('Your invite link is copied.')).toBeTruthy()
    expect(events()).toEqual(['compat_free.report_viewed', 'referral.invite_clicked'])

    api.fetchMyInvite.mockResolvedValue({ trouble: 'failed' })
    await press('Get your invite link')
    expect(screen.getByText('We couldn’t get your invite link. Please try again.')).toBeTruthy()
  })

  it('is not there for a guest', async () => {
    await read()
    expect(screen.queryByText('Get your invite link')).toBeNull()
  })
})

describe('coming by link', () => {
  const invited = async (invite: { name: string | null; kind: string | null } | null) => {
    api.fetchInvite.mockResolvedValue({ data: { invite } })
    open(`${HOME}?invite=abc`)
    await waitFor(() => expect(screen.queryByText('Opening your link')).toBeNull())
  }

  it('needs only the own birthday, and says who is waiting', async () => {
    await invited({ name: 'Maya', kind: 'dating' })
    expect(api.fetchInvite).toHaveBeenCalledWith('abc')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Maya is in. Add your birthday.'
    )
    expect(screen.queryByLabelText('Their birthday')).toBeNull()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    // Maya's birthday is kept for 90 days, so the sentence of the whole form would not be true here.
    expect(screen.getByText('We don’t keep your birthday.')).toBeTruthy()
    expect(screen.queryByText('We don’t keep the birthdays.')).toBeNull()

    api.fetchReport.mockResolvedValue({ data: { report: DATING } })
    write('Your birthday', '11021991')
    await pressRead()
    expect(api.fetchReport.mock.lastCall?.[0]).toMatchObject({
      kind: 'dating',
      second: { invite: 'abc' },
    })
    expect(events()).toEqual([
      'compat_free.invite_landed',
      'compat_free.invite_prefilled',
      'compat_free.report_viewed',
      'compat_free.invite_converted',
    ])
  })

  it('does not ask again what the server has found out already', async () => {
    const link = `${HOME}?invite=abc`
    const { unmount } = open(link, {
      invited: { token: 'abc', name: 'Maya', kind: 'dating' },
      opening: null,
    })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Maya is in. Add your birthday.'
    )
    expect(events()).toEqual(['compat_free.invite_landed', 'compat_free.invite_prefilled'])
    unmount()

    trackFunnel.mockClear()
    open(link, { invited: null, opening: 'gone' })
    expect(screen.getByRole('alert').textContent).toMatch(/^That link no longer works\./)
    expect(events()).toEqual(['compat_free.invite_landed'])
    expect(api.fetchInvite).not.toHaveBeenCalled()
  })

  it('never offers the counselor there: the other birthday is not on this phone', async () => {
    await invited({ name: 'Maya', kind: 'dating' })
    api.fetchReport.mockResolvedValue({ data: { report: DATING } })
    write('Your birthday', '11021991')
    await pressRead()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(DATING.lead.text.en)
    expect(screen.queryByText('Ask our AI counselor about you two')).toBeNull()
  })

  it('reads the two as the link says, whatever this tab was asked for before', async () => {
    keepForm({ me: NOBODY, them: NOBODY, kind: 'crush' })
    await invited({ name: 'Maya', kind: 'married' })
    api.fetchReport.mockResolvedValue({ data: { report: DATING } })
    write('Your birthday', '11021991')
    await pressRead()
    expect(api.fetchReport.mock.lastCall?.[0].kind).toBe('married')
  })

  it('stays with the friends version once somebody under 18 has chosen it', async () => {
    await invited({ name: 'Maya', kind: 'dating' })
    const text = { en: 'One of you is under 18, so we only read friends and family here.', ko: '' }
    api.fetchReport.mockResolvedValueOnce({ data: { refused: { why: 'under18', text } } })
    api.fetchReport.mockResolvedValue({ trouble: 'offline' })
    write('Your birthday', '11021991')
    await pressRead()
    await press('Read it as friends or family')
    await pressRead()
    expect(api.fetchReport.mock.calls.map(([{ kind }]) => kind)).toEqual([
      'dating',
      'friends',
      'friends',
    ])
  })

  it('asks what the two are when an old link did not say it', async () => {
    await invited({ name: null, kind: null })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'They’re in. Add your birthday.'
    )
    expect(screen.getAllByRole('radio')).toHaveLength(4)
  })

  it('a link that is gone still leaves the whole form', async () => {
    await invited(null)
    expect(screen.getByText(/That link no longer works\./)).toBeTruthy()
    expect(screen.getByLabelText('Their birthday')).toBeTruthy()
  })

  it('keeps what was typed when the sender takes the link back in between', async () => {
    await invited({ name: 'Maya', kind: 'dating' })
    api.fetchReport.mockResolvedValue({ trouble: 'gone' })
    write('Your birthday', '11021991')
    await pressRead()
    expect(screen.getByRole('alert').textContent).toMatch(/^That link no longer works\./)
    expect((screen.getByLabelText('Your birthday') as HTMLInputElement).value).toBe(
      '11 / 02 / 1991'
    )
    expect(screen.getByLabelText('Their birthday')).toBeTruthy()
  })

  it('does not call a link gone when only the network is', async () => {
    api.fetchInvite.mockResolvedValueOnce({ trouble: 'offline' })
    api.fetchInvite.mockResolvedValue({ data: { invite: { name: 'Maya', kind: 'dating' } } })
    open(`${HOME}?invite=abc`)
    expect((await screen.findByRole('alert')).textContent).toContain(
      'We couldn’t open your link just now.'
    )
    await press('Try again')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Maya is in. Add your birthday.'
    )
    expect(events()).toEqual(['compat_free.invite_landed', 'compat_free.invite_prefilled'])
  })
})

describe('let them add it', () => {
  const sheet = () => within(screen.getByRole('dialog'))
  const start = async () => {
    open()
    await press(/^Don’t know their birthday/)
  }

  it('says what is kept, and keeps nothing before the button is pressed', async () => {
    await start()
    expect(sheet().getByText(/^We keep your first name, birthday/)).toBeTruthy()
    await act(async () => {
      fireEvent.click(sheet().getByRole('button', { name: 'Make the link' }))
    })
    expect(sheet().getByText('Type your birthday first: month, day, year.')).toBeTruthy()
    expect(sheet().getByText('Tap one, so we know how to write it.')).toBeTruthy()
    expect(api.makeLink).not.toHaveBeenCalled()
  })

  it('sends only the own birthday, gives a ready message and takes the link back', async () => {
    await start()
    fireEvent.change(sheet().getByLabelText('Your birthday'), { target: { value: '03141993' } })
    fireEvent.click(sheet().getByLabelText('Married'))
    await act(async () => {
      fireEvent.click(sheet().getByRole('button', { name: 'Make the link' }))
    })
    expect(api.makeLink).toHaveBeenCalledWith({
      what: 'invite',
      kind: 'married',
      person: { name: null, birthDate: '1993-03-14', birthTime: null, place: null },
      agreed: true,
    })
    expect(sheet().getByText('Your link is ready')).toBeTruthy()
    expect(events()).toEqual(['compat_free.share_clicked', 'compat_free.share_link'])
    await act(async () => {
      fireEvent.click(sheet().getByRole('button', { name: 'Delete this link' }))
    })
    expect(api.takeLinkBack).toHaveBeenCalled()
    expect(sheet().getByRole('status').textContent).toMatch(/^Deleted\./)
  })

  it('shows a link again, but never one with a birthday that was changed since', async () => {
    const make = () =>
      act(async () => {
        fireEvent.click(sheet().getByRole('button', { name: 'Make the link' }))
      })
    const reopen = async () => {
      fireEvent.click(sheet().getByRole('button', { name: 'Done' }))
      await press(/^Don’t know their birthday/)
    }
    open()
    write('Your birthday', '03141993')
    fireEvent.click(screen.getByLabelText('Dating'))
    await press(/^Don’t know their birthday/)
    await make()
    await reopen()
    expect(sheet().getByText('Your link is ready')).toBeTruthy()
    expect(api.makeLink).toHaveBeenCalledTimes(1)

    fireEvent.click(sheet().getByRole('button', { name: 'Done' }))
    write('Your birthday', '03151993')
    await press(/^Don’t know their birthday/)
    expect(sheet().getByText('Let them add their birthday')).toBeTruthy()
    api.makeLink.mockResolvedValue({ data: { ...LINK, token: 'new' } })
    await make()
    expect(api.makeLink.mock.lastCall?.[0]).toMatchObject({ person: { birthDate: '1993-03-15' } })
  })

  it('is refused in plain words for somebody under 18', async () => {
    api.makeLink.mockResolvedValue({ trouble: 'under18' })
    await start()
    fireEvent.change(sheet().getByLabelText('Your birthday'), { target: { value: '03142012' } })
    fireEvent.click(sheet().getByLabelText('Friends or family'))
    await act(async () => {
      fireEvent.click(sheet().getByRole('button', { name: 'Make the link' }))
    })
    expect(sheet().getByRole('alert').textContent).toContain('18 or older')
  })

  it('is not there for a crush', () => {
    open()
    fireEvent.click(screen.getByLabelText('A crush'))
    expect(screen.queryByRole('button', { name: /Let them add it/ })).toBeNull()
  })
})
