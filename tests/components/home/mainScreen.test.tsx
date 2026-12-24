/**
 * The main screen: five bands, two faces, one address for each band. Rendered for real; only the session, the
 * network and the birthday window are made up here. Birthdays are invented.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { signOut, useSession } from 'next-auth/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { tracked } = vi.hoisted(() => ({ tracked: [] as string[] }))
vi.mock('@/lib/metrics/trackFunnel', async (orig) => ({
  ...(await orig<typeof import('@/lib/metrics/trackFunnel')>()),
  trackFunnel: (event: string) => tracked.push(event),
}))
vi.mock('@/lib/metrics/funnelOnce', () => ({
  trackFunnelOnce: (event: string) => tracked.push(event),
}))
const NEW_BIRTH = {
  birthDate: '1988-08-18',
  birthTime: '06:45',
  birthTimeUnknown: false,
  gender: 'male' as const,
  savedAt: '2026-12-01T00:00:00.000Z',
}
vi.mock('@/components/counselor/chat/BirthWindow', () => ({
  default: ({ onSaved, onDeleted }: { onSaved: (b: unknown) => void; onDeleted: () => void }) => (
    <div role="dialog" aria-label="Birthday">
      <button onClick={() => onSaved(NEW_BIRTH)}>save</button>
      <button onClick={onDeleted}>delete</button>
    </div>
  ),
}))

import { MainScreen, type MainScreenProps } from '@/components/home/MainScreen'
import { HOME_WORDS } from '@/components/home/words'
import { I18nProvider } from '@/i18n/I18nProvider'
import { PERSONAL_KEYS, TODAY_ANSWER_KEY } from '@/lib/auth/clearClientCache'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'

const KEY = 'destinypal:birthInfo:v1'
const BIRTH = {
  name: 'Sample One',
  birthDate: '1990-05-15',
  birthTime: '14:30',
  birthTimeUnknown: false,
  gender: 'female',
  city: 'Denver, Colorado, United States',
  latitude: 39.7392,
  longitude: -104.9903,
  timeZone: 'America/Denver',
  savedAt: '2026-12-01T00:00:00.000Z',
}
const GUEST: MainScreenProps = {
  locale: 'en',
  visitor: { signedIn: false, accountStamp: '' },
  day: '2027-01-05',
  yearOpen: true,
}
const ANSWER = {
  date: '2027-01-05',
  kind: 'plain',
  title: 'In-between day',
  line: 'Next good day: Thu, Jan 7.',
}

let asked: string[]
let today: () => Promise<Response>
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

const page = (props: Partial<MainScreenProps> = {}) => (
  <I18nProvider initialLocale="en">
    <MainScreen {...GUEST} {...props} />
  </I18nProvider>
)
const show = (props: Partial<MainScreenProps> = {}) => render(page(props))
const face = () => document.querySelector('[data-face]')!.getAttribute('data-face')
const bands = () => within(screen.getByRole('navigation')).getAllByRole('link')
const hrefs = () => bands().map((a) => a.getAttribute('href')!)
const words = (n: number, f: 'new' | 'back' = 'new') => {
  const all = bands()[n].querySelectorAll('[data-f]')
  return (all.length ? bands()[n].querySelector(`[data-f="${f}"]`)! : bands()[n]).textContent!
}

beforeEach(() => {
  tracked.length = 0
  asked = []
  today = async () => json({ success: true, data: { today: ANSWER } })
  vi.useFakeTimers({ now: new Date(2027, 0, 5, 9, 0), toFake: ['Date'] })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      asked.push(url)
      if (url.startsWith('/api/calendar/today')) return today()
      return json({ user: {} })
    })
  )
  vi.mocked(useSession).mockReturnValue({ data: null, status: 'unauthenticated' } as never)
  window.history.replaceState(null, '', '/')
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('somebody new', () => {
  it('sees five bands, each one a single link with its name, its price and what it does', () => {
    show()
    expect(face()).toBe('new')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Korean and Western astrology'
    )
    expect(hrefs()).toEqual([
      '/calendar',
      '/destiny-counselor',
      '/tarot/daily',
      '/2027',
      '/compatibility/free',
    ])
    expect(words(0)).toMatch(/^Tuesday, Jan 5Good days Free.*Add your birthday/)
    expect(words(1)).toMatch(/^Ask AI First \d+ freeAsk about love or work/)
    expect(words(2)).toMatch(/Free daily card/)
    expect(words(3)).toMatch(/Free preview/)
    expect(words(4)).toMatch(/Free/)
    expect(screen.getByText('Ask AI needs a free sign-in. The others don’t.')).toBeTruthy()
    expect(asked).toEqual([])
    expect(tracked).toEqual(['home_new.view'])
  })

  it('without 2027 there are four bands, and no way to it anywhere', () => {
    show({ yearOpen: false })
    expect(hrefs()).toHaveLength(4)
    expect(document.querySelector('a[href^="/2027"]')).toBeNull()
  })

  it('signed in without a birthday: the price of a question, and no word about signing in', () => {
    show({ visitor: { signedIn: true, accountStamp: '' } })
    expect(words(1)).toMatch(/^Ask AI 1 credit each/)
    expect(screen.queryByText(HOME_WORDS.en.signIn)).toBeNull()
  })

  it('every tap on a band is counted once under its own name, and every one below as "more"', () => {
    show()
    tracked.length = 0
    bands().forEach((band) => fireEvent.click(band))
    fireEvent.click(screen.getByRole('link', { name: /Your birth chart/ }))
    fireEvent.click(screen.getByRole('link', { name: 'See all prices' }))
    expect(tracked).toEqual([
      'home_new.calendar',
      'home_new.door_ask',
      'home_new.door_tarot',
      'home_new.door_year',
      'home_new.door_pair',
      'home_new.more',
      'home_new.more',
    ])
  })
})

describe('somebody whose birthday is on this device', () => {
  beforeEach(() => localStorage.setItem(KEY, JSON.stringify(BIRTH)))

  it("sees the calendar's own word about today, and the links carry the birthday", async () => {
    show()
    expect(face()).toBe('back')
    expect(await screen.findByRole('heading', { name: 'In-between day' })).toBeTruthy()
    expect(words(0, 'back')).toBe(
      'Tuesday, Jan 5In-between dayNext good day: Thu,\u00a0Jan\u00a07.See my calendar'
    )
    const [calendar, ask, , year] = hrefs()
    expect(calendar).toMatch(/^\/calendar\?.*date=1990-05-15/)
    expect(year).toMatch(/^\/2027\?.*date=1990-05-15/)
    expect(ask).toMatch(/^\/destiny-counselor\?.*1990-05-15/)
    expect(tracked).toEqual(['home_back.view'])
  })

  it('asks once a day, without the name and the town, and keeps the answer', async () => {
    show()
    await screen.findByRole('heading', { name: 'In-between day' })
    const query = new URLSearchParams(asked[0].split('?')[1])
    expect(asked).toHaveLength(1)
    expect(query.get('date')).toBe('1990-05-15')
    expect(query.get('vtz')).toBeTruthy()
    expect(asked[0]).not.toMatch(/Sample|Denver%2C|place=|name=/)
    cleanup()
    show()
    expect(await screen.findByRole('heading', { name: 'In-between day' })).toBeTruthy()
    expect(asked).toHaveLength(1)
    cleanup()
    vi.setSystemTime(new Date(2027, 0, 6, 9, 0))
    show()
    await waitFor(() => expect(asked).toHaveLength(2))
  })

  it('keeps nothing when the days are counted where they were born', async () => {
    document.cookie = 'dp_basis=birth'
    try {
      show()
      await screen.findByRole('heading', { name: 'In-between day' })
      expect(localStorage.getItem(TODAY_ANSWER_KEY)).toBeNull()
    } finally {
      document.cookie = 'dp_basis=; max-age=0'
    }
  })

  it('waits quietly, and without an answer it asks the plain question instead of showing an error', async () => {
    let fail = (_: Error) => {}
    today = () => new Promise((_ok, no) => (fail = no))
    show()
    expect(words(0, 'back')).toBe('Tuesday, Jan 5Your daySee my calendar')
    await act(async () => fail(new Error('offline')))
    expect(words(0, 'back')).toBe('Tuesday, Jan 5Is today a good day for\u00a0you?See my calendar')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('"Remove" leaves nothing of this person on the device, and says so', async () => {
    for (const key of PERSONAL_KEYS) if (key !== KEY) localStorage.setItem(key, '{"mine":1}')
    localStorage.setItem('destinypal-consent', 'granted')
    sessionStorage.setItem('destinyChartData_1', 'mine')
    show()
    await waitFor(() => expect(face()).toBe('back'))
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(face()).toBe('new')
    expect(Object.keys(localStorage)).toEqual(['destinypal-consent'])
    expect(sessionStorage.length).toBe(0)
    const said = screen.getByText('Your details are gone from this device.')
    expect(said).toHaveAttribute('role', 'status')
    expect(document.activeElement).toBe(said)
    expect(hrefs()[0]).toBe('/calendar')
    expect(tracked).toContain('home_back.not_you')
  })

  it('"Change" opens the birthday window, and the new birthday counts at once', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    fireEvent.click(await screen.findByRole('button', { name: 'save' }))
    await waitFor(() => expect(hrefs()[0]).toMatch(/date=1988-08-18/))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(asked.at(-1)).toMatch(/date=1988-08-18/))
  })
})

describe('a member with a birthday in the account', () => {
  const MEMBER = { visitor: { signedIn: true, accountStamp: 'a1b2c3' } }

  it("gets the second face from the server, and the account's day, not that of the device", async () => {
    localStorage.setItem(KEY, JSON.stringify({ ...BIRTH, name: 'Somebody Else' }))
    expect(renderToString(page(MEMBER))).toContain('data-face="back"')
    show(MEMBER)
    expect(await screen.findByRole('heading', { name: 'In-between day' })).toBeTruthy()
    // Before the two were compared nothing of the device is used.
    expect(asked[0]).not.toContain('1990-05-15')
    expect(hrefs()).toEqual([
      '/calendar',
      '/destiny-counselor',
      '/tarot/daily',
      '/2027',
      '/compatibility/free',
    ])
    expect(screen.getByText('Birthday from your account.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull()
  })

  it('signs out through the same door as the menu, which also clears the device', async () => {
    localStorage.setItem(KEY, JSON.stringify(BIRTH))
    show(MEMBER)
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/' }))
    expect(localStorage.getItem(KEY)).toBeNull()
  })
})

describe('addresses that open the birthday window', () => {
  it('?openBirth=1 opens it', async () => {
    window.history.replaceState(null, '', '/?openBirth=1')
    show()
    expect(await screen.findByRole('dialog', { name: 'Birthday' })).toBeTruthy()
  })

  it.each([
    ['/calendar', ['/calendar']],
    ['//other.example/x', []],
    ['/\\other.example', []],
    ['https://other.example', []],
  ])('after saving, ?next=%s leads only to a page of ours', async (next, expected) => {
    const went = vi.spyOn(window.location, 'assign').mockImplementation(() => {})
    window.history.replaceState(null, '', `/?openBirth=1&next=${encodeURIComponent(next)}`)
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'save' }))
    expect(went.mock.calls.map((c) => c[0])).toEqual(expected)
    went.mockRestore()
  })
})

describe('the words', () => {
  it('name the numbers the code charges with', () => {
    const { en, ko } = HOME_WORDS
    expect(en.ask.tag).toBe(`First ${SIGNUP_BONUS_CREDITS / CREDIT_COSTS.counselorTurn} free`)
    expect(en.money).toContain(`${CREDIT_PACKS.mini.credits} credits are $`)
    expect(en.money).toContain(`${CREDIT_PACKS.mini.pricing.usd}`)
    expect(ko.money).toContain(String(CREDIT_PACKS.mini.credits))
  })

  it('come in both languages, and Korean stays Korean', () => {
    const flat = (o: object): string[] =>
      Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v)))
    expect(flat(HOME_WORDS.ko)).toHaveLength(flat(HOME_WORDS.en).length)
    for (const line of flat(HOME_WORDS.ko)) expect(line).toMatch(/[가-힣]|^2027$/)
    for (const line of flat(HOME_WORDS.en)) expect(line).not.toMatch(/[가-힣]/)
  })
})
