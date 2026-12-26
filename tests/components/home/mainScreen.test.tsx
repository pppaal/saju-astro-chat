/**
 * The main screen: five bands, two faces, one address for each band. Rendered for real; only the session, the
 * network and the birthday window are made up here. Birthdays are invented.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { signOut, useSession } from 'next-auth/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { tracked, router } = vi.hoisted(() => ({
  tracked: [] as string[],
  router: { refresh: vi.fn() },
}))
vi.mock('next/navigation', async (orig) => ({
  ...(await orig<typeof import('next/navigation')>()),
  useRouter: () => router,
}))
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
import { forgetOnThisDevice, PERSONAL_KEYS, TODAY_ANSWER_KEY } from '@/lib/auth/clearClientCache'
import { markBirthRouteFailed } from '@/components/birth/birthRouteFailure'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'
import { writeBrowserCookie } from '@/lib/datetime/dayBasisShared'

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
let account: () => Promise<Response>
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
  account = async () => json({ user: {} })
  router.refresh.mockClear()
  vi.useFakeTimers({ now: new Date(2027, 0, 5, 9, 0), toFake: ['Date'] })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      asked.push(url)
      if (url.startsWith('/api/calendar/today')) return today()
      if (url === '/api/me/profile') return account()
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
    expect(words(1)).toMatch(new RegExp(`^Ask AI ${CREDIT_COSTS.counselorTurn} credits each`))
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

  it('shows the picture of the day in a circle once its kind is known, and no picture before', async () => {
    let go = () => {}
    today = () =>
      new Promise((ok) => {
        go = () =>
          ok(
            json({
              data: {
                today: {
                  ...ANSWER,
                  kind: 'easy',
                  title: 'Big work stuff: another day',
                  line: 'job interviews · a big meeting',
                  about: 'work',
                  young: true,
                },
              },
            })
          )
      })
    show()
    const back = () => bands()[0].querySelector('[data-f="back"][data-art]')!
    expect(back()).toHaveAttribute('data-art', 'today')
    expect(back().querySelector('img')).toBeNull()
    await act(async () => go())
    expect(await screen.findByRole('heading', { name: /^Big work stuff/ })).toBeTruthy()
    expect(back().querySelector('[data-kind="work"]')).toHaveAttribute('data-state', 'easy')
    expect(back().querySelector('img')!.getAttribute('src')).toMatch(/work-under19-small\.webp$/)
    expect(back().querySelector('[data-sign="cross"]')).not.toBeNull()
    // The dot stands in front of a thing, so that no row ends with a loose one.
    const line = screen.getByText('job interviews').parentElement!
    expect(line.textContent).toBe('job interviews · a big meeting')
    expect([...line.children].map((x) => x.textContent)).toEqual([
      'job interviews',
      ' · a big meeting',
    ])
    cleanup()
    // The kept answer brings the same picture back.
    show()
    expect(back().querySelector('[data-kind="work"]')).not.toBeNull()
    expect(asked).toHaveLength(1)
  })

  it('keeps the drawing of the calendar for an answer without a kind, and for no answer', async () => {
    show()
    await screen.findByRole('heading', { name: 'In-between day' })
    const back = () => bands()[0].querySelector('[data-f="back"][data-art]')!
    expect(back()).toHaveAttribute('data-art', 'calendar')
    expect(back().querySelector('img')!.getAttribute('src')).toMatch(/calendar\.webp$/)
    cleanup()
    localStorage.removeItem(TODAY_ANSWER_KEY)
    today = async () => json({}, 500)
    show()
    await waitFor(() => expect(back()).toHaveAttribute('data-art', 'calendar'))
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

  it('does not show an answer that was kept before the answers had pictures', async () => {
    show()
    await screen.findByRole('heading', { name: 'In-between day' })
    const kept = JSON.parse(localStorage.getItem(TODAY_ANSWER_KEY)!)
    cleanup()
    // As the version before this one wrote it: the same question without a version at its end.
    const of = kept.of.split('|').slice(0, 5).join('|')
    const old = { of, today: { ...kept.today, title: 'An old title' } }
    localStorage.setItem(TODAY_ANSWER_KEY, JSON.stringify(old))
    show()
    await screen.findByRole('heading', { name: 'In-between day' })
    expect(screen.queryByText('An old title')).toBeNull()
    expect(asked).toHaveLength(2)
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

  it.each<[string, () => Promise<Response>]>([
    ['no network', () => Promise.reject(new Error('offline'))],
    ['an error of the server', async () => json({}, 500)],
    ['no day', async () => json({ data: {} })],
    [
      'a day without a sentence',
      async () => json({ data: { today: { ...ANSWER, line: undefined } } }),
    ],
  ])('waits quietly, and with %s only the sentence becomes the plain question', async (_l, end) => {
    let go = () => {}
    today = () => new Promise((ok, no) => (go = () => void end().then(ok, no)))
    show()
    expect(words(0, 'back')).toBe('Tuesday, Jan 5Your daySee my calendar')
    await act(async () => go())
    // The same three parts, so the band keeps its height.
    expect(words(0, 'back')).toBe(
      'Tuesday, Jan 5Your dayIs today a good day for\u00a0you?See my calendar'
    )
    expect(document.querySelector('[data-f="back"] [data-waiting]')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('"Remove" leaves nothing of this person on the device, and says so', async () => {
    for (const key of PERSONAL_KEYS) if (key !== KEY) localStorage.setItem(key, '{"mine":1}')
    localStorage.setItem('destinypal-consent', 'granted')
    sessionStorage.setItem('destinyChartData_1', 'mine')
    markBirthRouteFailed('/calendar', '?date=1990-05-15&time=14:30&gender=female')
    writeBrowserCookie('dp_basis', 'birth')
    show()
    await waitFor(() => expect(face()).toBe('back'))
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(face()).toBe('new')
    expect(Object.keys(localStorage)).toEqual(['destinypal-consent'])
    expect(sessionStorage.length).toBe(0)
    expect(document.cookie).not.toContain('birth')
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
})

describe('addresses that open the birthday window', () => {
  it('?openBirth=1 opens it', async () => {
    window.history.replaceState(null, '', '/?openBirth=1')
    show()
    expect(await screen.findByRole('dialog', { name: 'Birthday' })).toBeTruthy()
  })

  it.each([
    ['/calendar', ['/calendar']],
    ['/calendar?lang=en#today', ['/calendar?lang=en#today']],
    ['/\t/other.example', []],
    ['/\n\\other.example', []],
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

describe('when what the server said about a member is not true any more', () => {
  const MEMBER = { visitor: { signedIn: true, accountStamp: 'old' } }
  const inAccount = { birthDate: '1985-11-03', birthTime: '08:15', gender: 'male' }
  const sessionIs = (status: string) =>
    vi.mocked(useSession).mockReturnValue({ data: null, status } as never)
  beforeEach(() => sessionIs('authenticated'))

  it('the birthday was changed on another page: the server is asked again, once', async () => {
    account = async () => json({ user: inAccount })
    show(MEMBER)
    await waitFor(() => expect(localStorage.getItem(KEY)).toContain('1985-11-03'))
    expect(router.refresh).not.toHaveBeenCalled()
    cleanup()
    // The Back button brings the old page, with the old stamp.
    account = async () => json({ user: { ...inAccount, birthDate: '1986-12-04' } })
    const { rerender } = show(MEMBER)
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))
    const before = asked.length
    rerender(page({ visitor: { signedIn: true, accountStamp: 'new' } }))
    await waitFor(() => expect(asked.length).toBe(before + 1))
    expect(asked.at(-1)).toMatch(/^\/api\/calendar\/today/)
    expect(router.refresh).toHaveBeenCalledTimes(1)
  })

  it('the birthday was deleted: the first face comes back', async () => {
    const { rerender } = show(MEMBER)
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))
    rerender(page({ visitor: { signedIn: true, accountStamp: '' } }))
    expect(face()).toBe('new')
  })

  it('signed out in another tab: the server is asked again, and the first face comes back', async () => {
    account = async () => json({ user: inAccount })
    const { rerender } = show(MEMBER)
    await waitFor(() => expect(localStorage.getItem(KEY)).toContain('1985-11-03'))
    router.refresh.mockClear()
    // The other tab emptied the device, and the session is gone.
    localStorage.clear()
    sessionIs('unauthenticated')
    rerender(page(MEMBER))
    expect(router.refresh).toHaveBeenCalledTimes(1)
    rerender(page())
    expect(face()).toBe('new')
    expect(screen.getByText(HOME_WORDS.en.signIn)).toBeTruthy()
  })
})

describe('answers that come after the person was forgotten', () => {
  const late = () => {
    let come = (_: Response) => {}
    const answer = new Promise<Response>((ok) => (come = ok))
    return { answer, come }
  }

  it('a day that was asked for before a sign-out in the menu is not kept', async () => {
    localStorage.setItem(KEY, JSON.stringify(BIRTH))
    const { answer, come } = late()
    today = () => answer
    show()
    forgetOnThisDevice()
    await act(async () => come(json({ data: { today: ANSWER } })))
    expect(Object.keys(localStorage)).toEqual([])
  })

  // Last in this file: from here on this page is being left, as in a browser.
  it('"Sign out" while the account is still being read leaves the device empty', async () => {
    vi.mocked(useSession).mockReturnValue({ data: null, status: 'authenticated' } as never)
    localStorage.setItem(KEY, JSON.stringify(BIRTH))
    const [profile, day] = [late(), late()]
    account = () => profile.answer
    today = () => day.answer
    show({ visitor: { signedIn: true, accountStamp: 'a1b2c3' } })
    vi.mocked(signOut).mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await act(async () => {
      profile.come(
        json({
          user: {
            name: 'Sample One',
            birthDate: '1990-05-15',
            birthTime: '14:30',
            gender: 'female',
          },
        })
      )
      day.come(json({ data: { today: ANSWER } }))
    })
    // The same door as in the menu.
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/' }))
    await act(async () => {})
    expect(Object.keys(localStorage)).toEqual([])
    expect(asked.filter((url) => url === '/api/me/profile')).toHaveLength(1)
  })
})
