/**
 * /2027 pay card: it says for whose birthday the calendar is made, and "Change" opens the same birth form as
 * the landing, filled with what the card says. These are words on the screen only: the purchase request
 * (address, headers, body, key) is pinned below letter by letter.
 *
 * Made-up people. The birth form is the real one, so the fields are found by their labels.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const h = vi.hoisted(() => ({ push: vi.fn(), apiFetch: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: h.push, refresh: vi.fn(), replace: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated' }) }))
vi.mock('@/contexts/LoginModalContext', () => ({ useLoginModal: () => ({ showLogin: vi.fn() }) }))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))
vi.mock('@/lib/api/ApiClient', () => ({ apiFetch: h.apiFetch }))

import UnlockYearReport from '@/app/2027/UnlockYearReport'
import { saveBirthInfo } from '@/app/(main)/birthInfoStorage'
import type { YearReportBirthBody } from '@/lib/destiny/yearReport/input'

const BIRTH: YearReportBirthBody = {
  birthDate: '1991-07-04',
  birthTime: '20:00',
  birthTimeUnknown: false,
  gender: 'female',
  latitude: 30.4383,
  longitude: -84.2807,
  timezone: 'America/New_York',
  birthCityUnknown: false,
}
const NO_TIME: YearReportBirthBody = {
  ...BIRTH,
  birthTime: undefined,
  birthTimeUnknown: true,
}
const NO_CITY: YearReportBirthBody = {
  birthDate: '1991-07-04',
  birthTime: '20:00',
  birthTimeUnknown: false,
  gender: 'female',
  timezone: 'America/New_York',
  birthCityUnknown: true,
}

function card(
  birth: YearReportBirthBody = BIRTH,
  place: string | null = 'Tallahassee',
  lang: 'ko' | 'en' = 'en'
) {
  return (
    <UnlockYearReport
      lang={lang}
      price={25}
      year={2027}
      inside={['Every stretch']}
      birth={birth}
      place={place}
      viewerTz="America/New_York"
    />
  )
}

const payButton = () => screen.getByRole('button', { name: /^Unlock for/ })
const openForm = () => {
  fireEvent.click(screen.getByRole('button', { name: /^Change/ }))
  return screen.getByRole('dialog')
}
const field = (dialog: HTMLElement, label: string | RegExp) =>
  within(dialog).getByLabelText(label) as HTMLInputElement | HTMLSelectElement

beforeEach(() => {
  h.push.mockReset()
  h.apiFetch.mockReset()
  h.apiFetch.mockImplementation(
    async () =>
      new Response(JSON.stringify({ error: 'not now' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      })
  )
  // The form asks for the saved profile and circle: nothing there.
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 401 }))
  )
  window.localStorage.clear()
  window.sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('/2027 pay card: whose birthday it is', () => {
  it('names the date, the time and the city right above the button', () => {
    render(card())
    const line = screen.getByTestId('year-unlock-for')
    expect(line).toHaveTextContent(/^For: July 4, 1991, 8:00 PM, Tallahassee\. Not right\? Change$/)
    expect(
      line.compareDocumentPosition(payButton()) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  it('says so when the time is not known, and midnight is a real time', () => {
    const { rerender } = render(card(NO_TIME))
    expect(screen.getByTestId('year-unlock-for')).toHaveTextContent(
      'For: July 4, 1991, time unknown, Tallahassee. Not right? Change'
    )
    rerender(card({ ...BIRTH, birthTime: '00:00' }))
    expect(screen.getByTestId('year-unlock-for')).toHaveTextContent(
      'For: July 4, 1991, 12:00 AM, Tallahassee.'
    )
  })

  it('says so when the city is not known, also when only a typed name is there', () => {
    const { rerender } = render(card(NO_CITY, null))
    expect(screen.getByTestId('year-unlock-for')).toHaveTextContent(
      'For: July 4, 1991, 8:00 PM, city unknown. Not right? Change'
    )
    // A name without a position is not used for the calendar, so the card must not claim it.
    rerender(card(NO_CITY, 'Tallahassee'))
    expect(screen.getByTestId('year-unlock-for')).toHaveTextContent(
      'For: July 4, 1991, 8:00 PM, city unknown.'
    )
  })

  it('reads well after a city that ends with a full stop, and in Korean', () => {
    const { rerender } = render(card(BIRTH, 'Washington, D.C.'))
    expect(screen.getByTestId('year-unlock-for')).toHaveTextContent(
      'For: July 4, 1991, 8:00 PM, Washington, D.C. Not right? Change'
    )
    rerender(card(NO_TIME, '탤러해시', 'ko'))
    expect(screen.getByTestId('year-unlock-for')).toHaveTextContent(
      '이 생일로 만들어요: 1991년 7월 4일, 시간 모름, 탤러해시. 다른가요? 바꾸기'
    )
    rerender(card(BIRTH, '탤러해시', 'ko'))
    expect(screen.getByTestId('year-unlock-for')).toHaveTextContent('1991년 7월 4일, 오후 8시,')
  })
})

describe('/2027 pay card: Change', () => {
  it('opens the birth form with what the card says, outside of the page’s own button styles', () => {
    const { container } = render(card())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const dialog = openForm()
    expect(container.contains(dialog)).toBe(false)
    expect(field(dialog, 'Year').value).toBe('1991')
    expect(field(dialog, 'Birth month').value).toBe('7')
    expect(within(dialog).getByRole('option', { name: 'July', selected: true })).toBeInTheDocument()
    expect(field(dialog, 'Day').value).toBe('4')
    expect(field(dialog, 'Birth time').value).toBe('20:00')
    expect(field(dialog, 'Gender').value).toBe('female')
    expect(field(dialog, 'City of birth').value).toBe('Tallahassee')
  })

  it('an unknown time stays unknown in the form', () => {
    render(card(NO_TIME))
    const dialog = openForm()
    expect(within(dialog).getByRole('checkbox', { name: 'I don’t know the time' })).toBeChecked()
    expect(field(dialog, 'Birth time').value).toBe('')
  })

  it('the preview follows the corrected birthday, and nothing is bought', async () => {
    render(card())
    const dialog = openForm()
    fireEvent.change(field(dialog, 'Birth time'), { target: { value: '08:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Update' }))
    await waitFor(() => expect(h.push).toHaveBeenCalledTimes(1))
    const [path, query] = (h.push.mock.calls[0][0] as string).split('?')
    expect(path).toBe('/2027')
    expect(Object.fromEntries(new URLSearchParams(query))).toEqual({
      lang: 'en',
      date: '1991-07-04',
      time: '08:00',
      tu: '0',
      lat: '30.4383',
      lng: '-84.2807',
      tz: 'America/New_York',
      gender: 'female',
      place: 'Tallahassee',
      vtz: 'America/New_York',
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(h.apiFetch).not.toHaveBeenCalled()
  })

  it('keeps the saved name of the same birthday and never puts it on another one', () => {
    const saved = { birthTime: '20:00', birthTimeUnknown: false, gender: 'female' as const }
    saveBirthInfo({ ...saved, name: 'Dana', birthDate: '1991-07-04' })
    const { unmount } = render(card())
    expect(field(openForm(), /^Name/).value).toBe('Dana')
    unmount()
    saveBirthInfo({ ...saved, name: 'Dana', birthDate: '1985-02-11' })
    render(card())
    expect(field(openForm(), /^Name/).value).toBe('')
  })

  it('on a phone the question stays in one piece and the button of the form fits on one line', () => {
    render(card(BIRTH, 'Truth or Consequences, New Mexico, United States'))
    const change = screen.getByRole('button', { name: 'Change birthday' })
    expect(change.parentElement).toHaveTextContent(/^Not right\? Change$/)
    // Three buttons share the row ("Delete", "Cancel" and this one), so its word is short.
    expect(within(openForm()).getByRole('button', { name: 'Update' })).toBeInTheDocument()
  })

  it('Cancel closes the form and changes nothing', () => {
    render(card())
    const dialog = openForm()
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Cancel' }).at(-1)!)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(h.push).not.toHaveBeenCalled()
    expect(screen.getByTestId('year-unlock-for')).toHaveTextContent('July 4, 1991, 8:00 PM')
  })

  it('so does Escape, and the focus goes back to "Change"', async () => {
    render(card())
    const change = screen.getByRole('button', { name: 'Change birthday' })
    change.focus()
    fireEvent.keyDown(openForm(), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(change)
    expect(h.push).not.toHaveBeenCalled()
  })
})

// The request that buys the calendar. This part held before the line was added and has to hold after it.
describe('/2027 pay card: the purchase request stays the same', () => {
  const BODY =
    '{"birth":{"birthDate":"1991-07-04","birthTime":"20:00","birthTimeUnknown":false,"gender":"female",' +
    '"latitude":30.4383,"longitude":-84.2807,"timezone":"America/New_York","birthCityUnknown":false},' +
    '"userTimezone":"America/New_York"}'
  const press = async (times: number) => {
    fireEvent.click(payButton())
    await waitFor(() => expect(h.apiFetch).toHaveBeenCalledTimes(times))
    await waitFor(() => expect(payButton()).toBeEnabled())
  }

  it('same address, headers, body and key; no place name and no amount in it', async () => {
    vi.spyOn(crypto, 'randomUUID').mockReturnValue('11111111-1111-4111-8111-111111111111')
    render(card())
    await press(1)
    expect(h.apiFetch.mock.calls[0]).toEqual([
      '/api/year-report',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-idempotency-key': '11111111-1111-4111-8111-111111111111',
        },
        body: BODY,
      },
    ])
    // The key is kept under the same name as before, made of the birth values only.
    expect(window.sessionStorage.length).toBe(1)
    expect(window.sessionStorage.getItem('year-report:idem:qvv2hc')).toBe(
      '11111111-1111-4111-8111-111111111111'
    )
  })

  it('pressing again for the same birthday sends the same key; another birthday gets its own', async () => {
    const { rerender } = render(card())
    await press(1)
    await press(2)
    rerender(card({ ...BIRTH, birthTime: '08:00' }))
    await press(3)
    const sent = h.apiFetch.mock.calls.map(([, init]) => ({
      key: init.headers['x-idempotency-key'] as string,
      time: JSON.parse(init.body).birth.birthTime as string,
    }))
    expect(sent.map((s) => s.time)).toEqual(['20:00', '20:00', '08:00'])
    expect(sent[1].key).toBe(sent[0].key)
    expect(sent[2].key).not.toBe(sent[0].key)
  })
})
