/**
 * /2027 pay card, "Change": the form is the shared birth window, and that window can save "my info" (the
 * account and the copy on this device). It may do so only while the card is about the member's own birthday.
 * A saved person, or a birthday that came with somebody's link, is used for the calendar and saved nowhere.
 *
 * Made-up people. The real form and the real storage; only the network is a stand-in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  act,
  cleanup,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'

const h = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: h.push, refresh: vi.fn(), replace: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated' }) }))
vi.mock('@/contexts/LoginModalContext', () => ({ useLoginModal: () => ({ showLogin: vi.fn() }) }))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))

import UnlockYearReport from '@/app/2027/UnlockYearReport'
import {
  buildReportBirthQuery,
  getStoredBirthInfo,
  saveBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import type { YearReportBirthBody } from '@/lib/destiny/yearReport/input'

// A busy machine needs a moment for a window full of fields.
configure({ asyncUtilTimeout: 15_000 })

const MINE: StoredBirthInfo = {
  name: 'Dana',
  birthDate: '1991-07-04',
  birthTime: '20:00',
  birthTimeUnknown: false,
  gender: 'female',
  city: 'Tallahassee, United States',
  latitude: 30.4383,
  longitude: -84.2807,
  timeZone: 'America/New_York',
  savedAt: '',
}
const FRIEND: StoredBirthInfo = {
  birthDate: '1988-08-08',
  birthTime: '09:30',
  birthTimeUnknown: false,
  gender: 'female',
  city: 'Denver, United States',
  latitude: 39.74,
  longitude: -104.99,
  timeZone: 'America/Denver',
  savedAt: '',
}
const MOM = {
  id: 'p1',
  name: 'Mom',
  relation: 'family',
  birthDate: '1960-02-29',
  birthTime: '06:05',
  birthTimeUnknown: false,
  gender: 'F',
  birthCity: 'Boise, United States',
  latitude: 43.62,
  longitude: -116.2,
  tzId: 'America/Boise',
}

/** The same birthday the way the account gives it. */
const inAccount = (info: StoredBirthInfo) => ({
  name: info.name ?? null,
  birthDate: info.birthDate,
  birthTime: info.birthTime,
  birthTimeUnknown: info.birthTimeUnknown,
  gender: info.gender,
  birthCity: info.city ?? null,
  latitude: info.latitude,
  longitude: info.longitude,
  tzId: info.timeZone,
})
let account = inAccount(MINE)
/** What the page sends for the account, in order. */
let saved: Record<string, unknown>[] = []

/** The card as the page draws it for one birthday, opened at `address`. */
function showCard(info: StoredBirthInfo, address: string) {
  window.history.replaceState(null, '', address)
  const birth: YearReportBirthBody = {
    birthDate: info.birthDate,
    birthTime: info.birthTime,
    birthTimeUnknown: false,
    gender: info.gender,
    latitude: info.latitude,
    longitude: info.longitude,
    timezone: info.timeZone,
    birthCityUnknown: false,
  }
  render(
    <UnlockYearReport
      lang="en"
      price={25}
      year={2027}
      inside={['Every stretch']}
      birth={birth}
      place={info.city ?? null}
      viewerTz="America/New_York"
    />
  )
}
const addressOf = (info: StoredBirthInfo) => `/2027?${buildReportBirthQuery(info, 'en')}`

function openForm(): HTMLElement {
  fireEvent.click(screen.getByRole('button', { name: /^Change/ }))
  return screen.getByRole('dialog')
}
async function load(dialog: HTMLElement, who: RegExp) {
  const person = await within(dialog).findByRole<HTMLOptionElement>('option', { name: who })
  fireEvent.change(within(dialog).getByLabelText('Load saved info'), {
    target: { value: person.value },
  })
}
const setDay = (dialog: HTMLElement, day: string) =>
  fireEvent.change(within(dialog).getByLabelText('Day'), { target: { value: day } })
/** Presses "Update" and gives the birthday the calendar opens with. */
async function update(dialog: HTMLElement): Promise<string | null> {
  fireEvent.click(within(dialog).getByRole('button', { name: 'Update' }))
  await waitFor(() => expect(h.push).toHaveBeenCalledTimes(1))
  return new URLSearchParams((h.push.mock.calls[0][0] as string).split('?')[1]).get('date')
}

beforeEach(() => {
  h.push.mockReset()
  saved = []
  window.localStorage.clear()
  window.sessionStorage.clear()
  account = inAccount(MINE)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith('/api/me/profile') && init?.method === 'PATCH') {
        saved.push(JSON.parse(String(init.body)))
        return Response.json({ user: account })
      }
      if (url.startsWith('/api/me/profile')) return Response.json({ user: account })
      if (url.startsWith('/api/me/circle')) return Response.json({ data: { people: [MOM] } })
      return Response.json({}, { status: 404 })
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('/2027 pay card, Change: my saved birthday changes only when the card is mine', () => {
  it.each([
    ['without a birthday in the address', '/2027'],
    ['with my birthday in the address', `${addressOf(MINE)}&vtz=America%2FNew_York`],
  ])('my own card %s: a corrected day is saved', async (_name, address) => {
    saveBirthInfo(MINE)
    showCard(MINE, address)
    const dialog = openForm()
    setDay(dialog, '14')
    expect(await update(dialog)).toBe('1991-07-14')
    expect(saved.map((s) => s.birthDate)).toEqual(['1991-07-14'])
    expect(getStoredBirthInfo()).toMatchObject({ name: 'Dana', birthDate: '1991-07-14' })
  })

  it('a saved person is used for the calendar and does not replace me', async () => {
    saveBirthInfo(MINE)
    showCard(MINE, addressOf(MINE))
    const dialog = openForm()
    await load(dialog, /Mom/)
    expect(await update(dialog)).toBe('1960-02-29')
    expect(saved).toEqual([])
    expect(getStoredBirthInfo()).toMatchObject({ name: 'Dana', birthDate: '1991-07-04' })
  })

  it('correcting a birthday that came with a link does not replace me', async () => {
    saveBirthInfo(MINE)
    showCard(FRIEND, addressOf(FRIEND))
    const dialog = openForm()
    setDay(dialog, '9')
    expect(await update(dialog)).toBe('1988-08-09')
    expect(saved).toEqual([])
    expect(getStoredBirthInfo()).toMatchObject({ name: 'Dana', birthDate: '1991-07-04' })
  })

  it('the form for a friend’s birthday offers no Delete: that one would delete mine', () => {
    saveBirthInfo(MINE)
    showCard(FRIEND, addressOf(FRIEND))
    expect(within(openForm()).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('nor does it make somebody else "me" on a phone that knows nobody yet', async () => {
    showCard(FRIEND, addressOf(FRIEND))
    const dialog = openForm()
    setDay(dialog, '9')
    expect(await update(dialog)).toBe('1988-08-09')
    expect(saved).toEqual([])
    expect(getStoredBirthInfo()).toBeNull()
  })
})

describe('/2027 pay card, Change: a birthplace that is known only by its coordinates', () => {
  const COORDS = '41.88°N, 87.63°W'
  const CHICAGO = {
    ...MINE,
    city: undefined,
    latitude: 41.88,
    longitude: -87.63,
    timeZone: 'America/Chicago',
  }
  beforeEach(() => {
    account = inAccount(CHICAGO)
    saveBirthInfo(CHICAGO)
    showCard({ ...CHICAGO, city: COORDS }, addressOf(CHICAGO))
  })

  it('is no town name: the field is empty, and the place itself is kept', async () => {
    const dialog = openForm()
    await act(async () => {})
    const city = within(dialog).getByLabelText<HTMLInputElement>('City of birth')
    expect(city.value).toBe('')
    expect(city.placeholder).toBe(COORDS)

    await update(dialog)
    const next = new URLSearchParams((h.push.mock.calls[0][0] as string).split('?')[1])
    expect(next.has('place')).toBe(false)
    expect([next.get('lat'), next.get('lng'), next.get('tz')]).toEqual([
      '41.88',
      '-87.63',
      'America/Chicago',
    ])
    expect(saved).toEqual([
      expect.objectContaining({
        birthCity: null,
        latitude: 41.88,
        longitude: -87.63,
        tzId: 'America/Chicago',
      }),
    ])
  })

  it('and it goes when another town is typed', async () => {
    const dialog = openForm()
    const city = within(dialog).getByLabelText<HTMLInputElement>('City of birth')
    fireEvent.change(city, { target: { value: 'Reno' } })
    fireEvent.change(city, { target: { value: '' } })
    await update(dialog)
    expect(saved).toEqual([
      expect.objectContaining({ birthCity: null, latitude: null, longitude: null, tzId: null }),
    ])
  })
})
