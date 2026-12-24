/** The start page of a reading: who sees the form, who goes straight on, and what is kept where. */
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
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildReportBirthQuery,
  getStoredBirthInfo,
  saveBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import {
  birthRouteFailedRecently,
  markBirthRouteFailed,
} from '@/components/birth/birthRouteFailure'
import { editHref, isEditing, queryOf } from '@/components/birth/paper/birthQuery'
import { StartPage } from '@/components/birth/paper/StartPage'
import type { SiteLocale } from '@/components/site/links'
import { axe } from '../../../a11y/axe-helper'

const nav = vi.hoisted(() => ({ replace: vi.fn(), address: '' }))
const session = vi.hoisted(() => ({ status: 'unauthenticated' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: nav.replace }),
  useSearchParams: () => new URLSearchParams(nav.address),
}))
vi.mock('next-auth/react', () => ({ useSession: () => session }))

const NOAH: StoredBirthInfo = {
  name: 'Noah',
  birthDate: '1990-05-15',
  birthTime: '14:30',
  birthTimeUnknown: false,
  gender: 'male',
  city: 'New York, New York',
  latitude: 40.71,
  longitude: -74.01,
  timeZone: 'America/New_York',
  savedAt: '2026-12-01T00:00:00.000Z',
}
const PAGE = '/integrated-report'
const OPENED = buildReportBirthQuery(NOAH, 'en')

/** What the server answers: /api/me/profile and /api/me/circle, by the end of their path. */
let answers: Record<string, unknown>
const sent = (method: string) =>
  vi
    .mocked(fetch)
    .mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method)
    .map(([url, init]) => [url, init?.body && JSON.parse(String(init.body))])

const page = (locale: SiteLocale = 'en', editing = false) => (
  <StartPage
    base={PAGE}
    locale={locale}
    title="Your reading, free"
    subtitle="Your birth date, read twice."
    art="book"
    button={locale === 'ko' ? '내 풀이 보기' : 'See my reading'}
    points={[{ art: 'key', title: 'Who you are', text: 'In one line.' }]}
    editing={editing}
  />
)
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label)
const fill = (label: string, value: string) => fireEvent.change(field(label), { target: { value } })
const fillIn = () => {
  fill('Birth month', '4')
  fill('Day', '8')
  fill('Year', '1992')
  fill('Birth time', '09:30')
  fill('Gender', 'female')
}
const send = () => fireEvent.click(screen.getByRole('button', { name: 'See my reading' }))

// A busy machine needs longer than a second to draw the list.
configure({ asyncUtilTimeout: 5000 })

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  nav.address = ''
  nav.replace.mockReset()
  session.status = 'unauthenticated'
  answers = {}
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const [, found] = Object.entries(answers).find(([path]) => url.includes(path)) ?? []
      return { ok: found !== undefined, json: async () => found }
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('somebody new', () => {
  it('reads what this is and finds the whole form in the first answer of the server', () => {
    const html = renderToString(page())
    expect(html).toMatch(/<h1[^>]*>Your reading, free<\/h1>/)
    expect(html).toContain('What you’ll get')
    expect(html).toContain('Birth month')
    expect(html).toContain('See my reading')
  })

  it('goes on with the birthday, which stays on this device and nowhere else', async () => {
    const { container } = render(page())
    expect((await axe(container)).violations).toEqual([])
    expect(screen.getByText(/We keep your birthday on this device, so/)).toBeVisible()
    fillIn()
    fill('Name', ' Mia ')
    send()
    await waitFor(() => expect(nav.replace).toHaveBeenCalledTimes(1))
    const kept = getStoredBirthInfo()
    expect(kept).toMatchObject({
      name: 'Mia',
      birthDate: '1992-04-08',
      birthTime: '09:30',
      birthTimeUnknown: false,
      gender: 'female',
    })
    expect(kept?.city ?? kept?.latitude ?? kept?.timeZone).toBeUndefined()
    expect(nav.replace).toHaveBeenCalledWith(
      `${PAGE}?${buildReportBirthQuery(kept as StoredBirthInfo, 'en')}`
    )
    // The list of cities is asked to get ready. Nothing else leaves this device.
    expect(
      vi.mocked(fetch).mock.calls.map(([url]) => new URL(String(url), location.href).pathname)
    ).toEqual(['/api/cities'])
  })

  it('may leave the time open, and it is kept as unknown', async () => {
    render(page())
    fillIn()
    fireEvent.click(field('I don’t know the time'))
    send()
    await waitFor(() => expect(nav.replace).toHaveBeenCalled())
    expect(getStoredBirthInfo()).toMatchObject({ birthTime: '00:00', birthTimeUnknown: true })
  })

  it('goes nowhere without a gender', () => {
    render(page())
    fillIn()
    fill('Gender', '')
    send()
    expect(nav.replace).not.toHaveBeenCalled()
    expect(getStoredBirthInfo()).toBeNull()
  })
})

describe('somebody who was here before', () => {
  it('goes straight to the reading; the form keeps its place meanwhile', async () => {
    saveBirthInfo(NOAH)
    const { container, rerender } = render(page())
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith(`${PAGE}?${OPENED}`))
    expect(screen.getByText('Opening your reading')).toBeVisible()
    expect(container.querySelector('[data-leaving] form')).not.toBeNull()
    rerender(page())
    expect(nav.replace).toHaveBeenCalledTimes(1)
  })

  it('gets the filled form and a word, not the same broken page again', () => {
    saveBirthInfo(NOAH)
    markBirthRouteFailed(PAGE, `?${OPENED}`)
    render(page())
    expect(nav.replace).not.toHaveBeenCalled()
    expect(screen.getByText(/That was a problem on our side/)).toHaveRole('status')
    expect(field('Year')).toHaveValue('1990')
    expect(field('Name')).toHaveValue('Noah')
    send()
    expect(birthRouteFailedRecently(PAGE, `?${OPENED}`)).toBe(false)
  })

  it('is asked to check when the address already held this birthday', () => {
    saveBirthInfo(NOAH)
    nav.address = OPENED
    render(page())
    expect(nav.replace).not.toHaveBeenCalled()
    expect(screen.getByText(/couldn’t read the birth details/)).toHaveRole('status')
  })
})

describe('correcting a birthday', () => {
  const edit = (query: string) => {
    nav.address = editHref(PAGE, query).split('?')[1]
    return render(page('en', true))
  }

  it('opens the form with what the page showed, says so, and keeps what was changed', async () => {
    saveBirthInfo(NOAH)
    edit(OPENED)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Correct your birth details'
    )
    expect(screen.queryByText('What you’ll get')).toBeNull()
    expect(nav.replace).not.toHaveBeenCalled()
    expect(field('Birth month')).toHaveValue('5')
    fill('Day', '16')
    send()
    await waitFor(() => expect(nav.replace).toHaveBeenCalled())
    expect(nav.replace.mock.calls[0][0]).toContain('date=1990-05-16')
    expect(getStoredBirthInfo()?.birthDate).toBe('1990-05-16')
  })

  it('never writes a friend’s birthday over the own one', async () => {
    session.status = 'authenticated'
    saveBirthInfo(NOAH)
    edit(buildReportBirthQuery({ ...NOAH, name: 'Emma', birthDate: '1988-11-22' }, 'en'))
    expect(field('Year')).toHaveValue('1988')
    expect(screen.queryByText(/We keep your birthday/)).toBeNull()
    expect(screen.getByText(/won’t be saved as your own/)).toBeVisible()
    fill('Day', '23')
    send()
    await waitFor(() => expect(nav.replace).toHaveBeenCalled())
    expect(nav.replace.mock.calls[0][0]).toContain('date=1988-11-23')
    expect(getStoredBirthInfo()?.birthDate).toBe('1990-05-15')
    expect(sent('PATCH')).toEqual([])
  })

  it('keeps nothing of a guest who corrects a link: it may be a friend’s', async () => {
    edit(buildReportBirthQuery({ ...NOAH, name: 'Emma', birthDate: '1988-11-22' }, 'en'))
    fill('Day', '23')
    send()
    await waitFor(() => expect(nav.replace).toHaveBeenCalled())
    expect(getStoredBirthInfo()).toBeNull()
  })

  it('shows the own birthday when the address holds none', () => {
    saveBirthInfo(NOAH)
    edit('lang=en')
    expect(nav.replace).not.toHaveBeenCalled()
    expect(field('Year')).toHaveValue('1990')
  })

  it('has an address that is no result: only the first of every value, without the wish to edit', () => {
    const params = { edit: '1', date: ['1990-05-15', 'x'], lang: undefined, city: 'New York' }
    expect(isEditing(params)).toBe(true)
    expect(isEditing({ date: '1990-05-15' })).toBe(false)
    expect(queryOf(params)).toBe('date=1990-05-15&city=New+York')
    expect(editHref('/destiny', '')).toBe('/destiny?edit=1')
  })
})

describe('somebody signed in', () => {
  const SAVED = {
    '/api/me/profile': {
      user: {
        name: 'Noah',
        birthDate: '1990-05-15',
        birthTime: '14:30',
        gender: 'Male',
        birthCity: 'New York, US',
        latitude: 40.71,
        longitude: -74.01,
        tzId: 'America/New_York',
      },
    },
    '/api/me/circle': {
      data: {
        people: [
          { id: 'e', name: 'Emma', birthDate: '1988-11-22', birthTime: '08:05', gender: 'F' },
          { id: 'x', name: 'No gender', birthDate: '1988-11-22' },
        ],
      },
    },
  }

  it('finds the birthday of the account in the form and the own people under it', async () => {
    session.status = 'authenticated'
    answers = SAVED
    render(page())
    await waitFor(() => expect(field('Year')).toHaveValue('1990'))
    expect(field('Gender')).toHaveValue('male')
    const people = within(screen.getByText(/somebody you saved/).parentElement as HTMLElement)
    const [emma, ...others] = people.getAllByRole('link')
    expect(others).toEqual([])
    expect(emma).toHaveTextContent('Emma')
    expect(emma.getAttribute('href')).toContain(`${PAGE}?`)
    expect(emma.getAttribute('href')).toContain('date=1988-11-22')
  })

  /** The account answers when the test says so. */
  const slowAccount = () => {
    let arrive = () => {}
    const wait = new Promise<void>((done) => (arrive = done))
    const answer = vi.mocked(fetch).getMockImplementation() as typeof fetch
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if ((init?.method ?? 'GET') === 'GET' && String(url).includes('/api/me/')) await wait
      return answer(url, init)
    })
    return () => act(async () => arrive())
  }
  const EMMA = buildReportBirthQuery(
    { ...NOAH, name: 'Emma', birthDate: '1988-11-22', gender: 'female' },
    'en'
  )
  const correct = (query: string) => {
    session.status = 'authenticated'
    nav.address = editHref(PAGE, query).split('?')[1]
    return render(page('en', true))
  }
  const opened = () => waitFor(() => expect(nav.replace).toHaveBeenCalled())

  // Nothing is kept on this device, so only the account can tell whose birthday the address holds.
  it('corrects a friend’s reading before the account has answered, and keeps the own birthday', async () => {
    answers = SAVED
    const arrive = slowAccount()
    correct(EMMA)
    fill('Day', '23')
    await arrive()
    expect(field('Year')).toHaveValue('1988')
    send()
    await opened()
    expect(nav.replace.mock.calls[0][0]).toContain('date=1988-11-23')
    expect(sent('PATCH')).toEqual([])
    expect(getStoredBirthInfo()).toBeNull()
  })

  it('still finds the friend’s birthday in the form when the account answers at once', async () => {
    answers = SAVED
    correct(EMMA)
    await screen.findByText(/somebody you saved/)
    expect(field('Year')).toHaveValue('1988')
    expect(field('Name')).toHaveValue('Emma')
    expect(screen.getByText(/won’t be saved as your own/)).toBeVisible()
  })

  it('keeps the own birthday when the account doesn’t know the gender', async () => {
    answers = {
      ...SAVED,
      '/api/me/profile': { user: { ...SAVED['/api/me/profile'].user, gender: null } },
    }
    correct(EMMA)
    await screen.findByText(/somebody you saved/)
    send()
    await opened()
    expect(sent('PATCH')).toEqual([])
    expect(getStoredBirthInfo()).toBeNull()
  })

  it('knows the own birthday by the account and keeps the correction in both places', async () => {
    answers = SAVED
    correct(OPENED)
    expect(await screen.findByText(/on this device and in your profile/)).toBeVisible()
    fill('Day', '16')
    send()
    await opened()
    expect(sent('PATCH')).toMatchObject([['/api/me/profile', { birthDate: '1990-05-16' }]])
    expect(getStoredBirthInfo()?.birthDate).toBe('1990-05-16')
  })

  it('writes nothing over a birthday of the account that never stood in the form', async () => {
    session.status = 'authenticated'
    answers = SAVED
    const arrive = slowAccount()
    render(page())
    fillIn()
    await arrive()
    expect(field('Year')).toHaveValue('1992')
    send()
    await opened()
    expect(sent('PATCH')).toEqual([])
  })

  it('finds what the account knows even without a gender, and asks for that', async () => {
    session.status = 'authenticated'
    answers = {
      '/api/me/profile': { user: { ...SAVED['/api/me/profile'].user, gender: null } },
    }
    render(page())
    await waitFor(() => expect(field('Year')).toHaveValue('1990'))
    expect(field('Gender')).toHaveValue('')
    fill('Gender', 'male')
    send()
    await opened()
    expect(sent('PATCH')).toMatchObject([
      ['/api/me/profile', { birthDate: '1990-05-15', gender: 'male', tzId: 'America/New_York' }],
    ])
  })

  it('keeps the birthday with an account that has none', async () => {
    session.status = 'authenticated'
    answers = { '/api/me/profile': { user: { name: 'Mia' } } }
    render(page())
    expect(await screen.findByText(/on this device and in your profile/)).toBeVisible()
    fillIn()
    fireEvent.click(field('I don’t know the time'))
    send()
    await waitFor(() => expect(nav.replace).toHaveBeenCalled())
    expect(sent('PATCH')).toEqual([
      [
        '/api/me/profile',
        {
          birthDate: '1992-04-08',
          birthTime: null,
          birthTimeUnknown: true,
          gender: 'female',
          birthCity: null,
          latitude: null,
          longitude: null,
          tzId: null,
        },
      ],
    ])
  })
})

it('has Korean words for every line', () => {
  const { container } = render(page('ko', true))
  const words = container.querySelector('main')?.textContent ?? ''
  expect(words.match(/[A-Za-z]{3,}/g)).toBeNull()
})
