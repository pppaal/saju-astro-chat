import { act, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useSession } from 'next-auth/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { getStoredBirthInfo, saveBirthInfo } from '@/app/(main)/birthInfoStorage'
import { pushRecentPair } from '@/app/compatibility/lib/recentPairs'
import BirthWindow, { type BirthWindowProps } from '@/components/counselor/chat/BirthWindow'
import { CrisisWindow } from '@/components/counselor/chat/CrisisWindow'
import PairWindow, {
  savedPeopleReady,
  type PairWindowProps,
} from '@/components/counselor/chat/PairWindow'

const MAYA = {
  name: 'Maya',
  birthDate: '1991-03-04',
  birthTime: '14:35',
  birthTimeUnknown: false,
  gender: 'female' as const,
  city: 'Chicago, United States',
  latitude: 41.88,
  longitude: -87.63,
  timeZone: 'America/Chicago',
}

/** What the server answers, by address. Everything else is an empty yes. */
let server: Record<string, unknown> = {}
const fetched = vi.fn(async (url: string, _request?: RequestInit) => ({
  ok: server[url] !== undefined,
  json: async () => server[url],
}))

const session = (status: 'authenticated' | 'unauthenticated') =>
  vi.mocked(useSession).mockReturnValue({ status, data: null, update: vi.fn() } as never)

// A busy machine needs longer than a second to draw a list, or to fetch a window that first opens.
configure({ asyncUtilTimeout: 5000 })
beforeAll(() => import('@/components/site/QuestionWindow'))

beforeEach(() => {
  localStorage.clear()
  server = {}
  fetched.mockClear()
  vi.stubGlobal('fetch', fetched)
  session('unauthenticated')
})

const patches = () =>
  fetched.mock.calls
    .filter(([, request]) => request?.method === 'PATCH')
    .map(([url, request]) => [url, JSON.parse(String(request?.body))])

function fill(place: HTMLElement, label: string, value: string) {
  fireEvent.change(within(place).getByLabelText(label), { target: { value } })
}

function fillDate(place: HTMLElement, [year, month, day]: [string, string, string]) {
  fill(place, 'Birth month', month)
  fill(place, 'Day', day)
  fill(place, 'Year', year)
}

const values = (place: HTMLElement, ...labels: string[]) =>
  labels.map((label) => (within(place).getByLabelText(label) as HTMLInputElement).value)

const send = () => fireEvent.submit(document.querySelector('form') as HTMLFormElement)

describe('BirthWindow, your own birthday', () => {
  function open(props: Partial<BirthWindowProps> = {}) {
    const all = {
      locale: 'en' as const,
      own: true,
      onClose: vi.fn(),
      onSaved: vi.fn(),
      onDeleted: vi.fn(),
      ...props,
    }
    render(<BirthWindow {...all} />)
    return { ...all, window: screen.getByRole('dialog', { name: 'Your birth details' }) }
  }

  it('keeps it on this device, and asks the server for nothing without an account', async () => {
    const { window, onSaved } = open()
    fillDate(window, ['1991', '3', '4'])
    fill(window, 'Birth time', '14:35')
    fill(window, 'Gender', 'female')
    send()
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(onSaved.mock.calls[0][0]).toMatchObject({
      birthDate: '1991-03-04',
      birthTime: '14:35',
      birthTimeUnknown: false,
      gender: 'female',
    })
    expect(getStoredBirthInfo()).toMatchObject({ birthDate: '1991-03-04', gender: 'female' })
    expect(fetched.mock.calls.filter(([url]) => url.startsWith('/api/me'))).toEqual([])
  })

  it('also tells the account, where an unknown time is no time at all', async () => {
    session('authenticated')
    server['/api/me/profile'] = {}
    const { window, onSaved } = open({ start: MAYA })
    fireEvent.click(within(window).getByLabelText('I don’t know the time'))
    send()
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(onSaved.mock.calls[0][0]).toMatchObject({ birthTime: '00:00', birthTimeUnknown: true })
    expect(patches()).toEqual([
      [
        '/api/me/profile',
        {
          name: 'Maya',
          birthDate: '1991-03-04',
          birthTime: null,
          birthTimeUnknown: true,
          gender: 'female',
          birthCity: 'Chicago, United States',
          latitude: 41.88,
          longitude: -87.63,
          tzId: 'America/Chicago',
        },
      ],
    ])
  })

  it('opens with what is saved; midnight stays midnight', () => {
    saveBirthInfo({ ...MAYA, birthTime: '00:00', birthTimeUnknown: false })
    const { window } = open()
    expect(values(window, 'Name', 'Birth month', 'Day', 'Year', 'Birth time', 'Gender')).toEqual([
      'Maya',
      '3',
      '4',
      '1991',
      '00:00',
      'female',
    ])
    expect(
      (within(window).getByLabelText('I don’t know the time') as HTMLInputElement).checked
    ).toBe(false)
  })

  it('does not say "I don’t know the time" for somebody who has not said anything', () => {
    const { window } = open()
    const tick = within(window).getByLabelText('I don’t know the time') as HTMLInputElement
    expect(tick.checked).toBe(false)
    expect(within(window).queryByRole('button', { name: 'Delete my birthday' })).toBeNull()
  })

  it('waits for a city from the list, because only that one has a time zone', () => {
    const { window, onSaved } = open({ start: { ...MAYA, latitude: null, longitude: null } })
    send()
    expect(within(window).getByRole('alert').textContent).toBe(
      'Pick the city from the list, or leave it out.'
    )
    expect(onSaved).not.toHaveBeenCalled()
    fill(window, 'City of birth', '')
    expect(within(window).queryByRole('alert')).toBeNull()
  })

  it('deletes it here and in the account, after a question', async () => {
    session('authenticated')
    saveBirthInfo(MAYA)
    const { onDeleted } = open()
    fireEvent.click(screen.getByRole('button', { name: 'Delete my birthday' }))
    const question = await screen.findByRole('dialog', { name: 'Delete your birth details?' })
    fireEvent.click(within(question).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1))
    expect(getStoredBirthInfo()).toBeNull()
    expect(patches()).toEqual([
      [
        '/api/me/profile',
        {
          birthDate: null,
          birthTime: null,
          birthTimeUnknown: null,
          birthCity: null,
          tzId: null,
        },
      ],
    ])
  })

  it('says that saving starts a new chat when one is under way', () => {
    const { window } = open({ start: MAYA, restarts: true })
    expect(window.textContent).toContain('Saving starts a new chat.')
  })
})

describe('BirthWindow, somebody else', () => {
  const open = (props: Partial<BirthWindowProps> = {}) => {
    const onSaved = vi.fn()
    render(<BirthWindow locale="en" own={false} onClose={vi.fn()} onSaved={onSaved} {...props} />)
    return { onSaved, window: screen.getByRole('dialog', { name: 'Ask about someone else' }) }
  }

  it('starts empty and never touches your own birthday', async () => {
    session('authenticated')
    saveBirthInfo(MAYA)
    const { window, onSaved } = open()
    expect(values(window, 'Name', 'Birth month', 'Gender')).toEqual(['', '', ''])
    fill(window, 'Name', 'Jun')
    fillDate(window, ['1989', '11', '20'])
    fireEvent.click(within(window).getByLabelText('I don’t know the time'))
    fill(window, 'Gender', 'male')
    send()
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(onSaved.mock.calls[0][0]).toMatchObject({ name: 'Jun', birthDate: '1989-11-20' })
    expect(getStoredBirthInfo()?.name).toBe('Maya')
    expect(patches()).toEqual([])
  })

  it('fills the form with somebody from the profile, and never guesses a gender', async () => {
    session('authenticated')
    server['/api/me/profile'] = { user: { name: 'Maya', birthDate: '1991-03-04', gender: 'F' } }
    server['/api/me/circle?limit=50'] = {
      data: {
        people: [
          { id: 'c1', name: 'Jun', relation: 'friend', birthDate: '1989-11-20', birthTime: null },
          { id: 'c2', name: '', birthDate: '1980-01-01' },
        ],
      },
    }
    const { window } = open()
    await within(window).findByRole('option', { name: 'Jun' })
    const list = within(window).getByLabelText('Someone you saved')
    expect(
      within(list)
        .getAllByRole('option')
        .map((one) => one.textContent)
    ).toEqual(['Choose', 'You (Maya)', 'Jun'])
    fireEvent.change(list, { target: { value: 'c1' } })
    expect(values(window, 'Name', 'Birth month', 'Day', 'Year', 'Gender')).toEqual([
      'Jun',
      '11',
      '20',
      '1989',
      '',
    ])
    // Saved without a time: not known.
    expect(
      (within(window).getByLabelText('I don’t know the time') as HTMLInputElement).checked
    ).toBe(true)
  })

  it('leaves nothing of the city that was picked before somebody saved took its place', async () => {
    session('authenticated')
    const place = { birthCity: 'Austin, US', latitude: 30.27, longitude: -97.74 }
    server['/api/me/circle?limit=50'] = {
      data: { people: [{ id: 'c1', name: 'Jun', birthDate: '1989-11-20', ...place }] },
    }
    const springfield = { name: 'Springfield', country: 'US', lat: 39.8, lon: -89.64 }
    server[`${location.origin}/api/cities?q=springf&limit=20`] = {
      results: [{ ...springfield, displayEn: 'Springfield, Illinois' }],
    }
    const { window } = open()
    await within(window).findByRole('option', { name: 'Jun' })
    fill(window, 'City of birth', 'Springf')
    fireEvent.click(await within(window).findByRole('option', { name: /Springfield/ }))
    expect(window).toHaveTextContent('Springfield, Illinois')

    fireEvent.change(within(window).getByLabelText('Someone you saved'), {
      target: { value: 'c1' },
    })
    expect(values(window, 'City of birth')).toEqual(['Austin, United States'])
    expect(window).not.toHaveTextContent('Illinois')
  })
})

describe('PairWindow', () => {
  function open(props: Partial<PairWindowProps> = {}) {
    const onSubmit = vi.fn()
    const onClose = vi.fn()
    const { unmount } = render(
      <PairWindow locale="en" onClose={onClose} onSubmit={onSubmit} {...props} />
    )
    return {
      unmount,
      onSubmit,
      onClose,
      you: () => screen.getByRole('group', { name: 'You' }),
      other: () => screen.getByRole('group', { name: 'The other person' }),
    }
  }

  const fillPerson = (place: HTMLElement, name: string, gender: string) => {
    fill(place, 'Name', name)
    fillDate(place, ['1992', '4', '8'])
    fill(place, 'Gender', gender)
  }

  it('sends both people; a time that was left empty is not known, not midnight', () => {
    const { onSubmit, you, other } = open()
    fillPerson(you(), ' Alex ', 'female')
    fillPerson(other(), 'Riley', 'male')
    for (const place of [you(), other()]) {
      const time = within(place).getByLabelText('Birth time') as HTMLInputElement
      expect(time.disabled).toBe(false)
      expect(
        (within(place).getByLabelText('I don’t know the time') as HTMLInputElement).checked
      ).toBe(false)
    }
    fill(you(), 'Birth time', '09:30')
    fill(other(), 'Relationship', 'friend')
    send()
    const [first, second] = onSubmit.mock.calls[0][0]
    expect(first).toMatchObject({
      name: 'Alex',
      date: '1992-04-08',
      time: '09:30',
      timeUnknown: false,
      gender: 'F',
      city: '',
    })
    expect(first.relation).toBeUndefined()
    expect(first.timeZone).toBeTruthy()
    expect(second).toMatchObject({
      name: 'Riley',
      time: '00:00',
      timeUnknown: true,
      gender: 'M',
      relation: 'friend',
    })
  })

  it('ticking "I don’t know the time" and taking it back leaves an empty box', () => {
    const { onSubmit, you, other } = open()
    fillPerson(you(), 'Alex', 'female')
    fillPerson(other(), 'Riley', 'male')
    const tick = within(you()).getByLabelText('I don’t know the time')
    const time = within(you()).getByLabelText('Birth time') as HTMLInputElement
    fireEvent.click(tick)
    expect(time.disabled).toBe(true)
    fireEvent.click(tick)
    expect(time.disabled).toBe(false)
    expect(time.value).toBe('')
    send()
    expect(onSubmit.mock.calls[0][0][0]).toMatchObject({ timeUnknown: true })
  })

  it('a real midnight stays midnight', () => {
    const { onSubmit, you, other } = open()
    fillPerson(you(), 'Alex', 'female')
    fillPerson(other(), 'Riley', 'male')
    fill(you(), 'Birth time', '00:00')
    send()
    expect(onSubmit.mock.calls[0][0][0]).toMatchObject({ time: '00:00', timeUnknown: false })
  })

  it('shows you in one line when you are known, and opens that on request', () => {
    saveBirthInfo(MAYA)
    const { onSubmit, you, other } = open()
    expect(you().textContent).toContain('Maya, born Mar 4, 1991')
    expect(within(you()).queryByLabelText('Name')).toBeNull()
    expect(values(other(), 'Name', 'Birth month', 'Relationship')).toEqual(['', '', 'lover'])
    fillPerson(other(), 'Riley', 'male')
    send()
    expect(onSubmit.mock.calls[0][0][0]).toMatchObject({
      name: 'Maya',
      date: '1991-03-04',
      time: '14:35',
      timeUnknown: false,
      latitude: 41.88,
      timeZone: 'America/Chicago',
      gender: 'F',
    })
    fireEvent.click(within(you()).getByRole('button', { name: 'Change' }))
    expect(values(you(), 'Name', 'Birth time')).toEqual(['Maya', '14:35'])
  })

  it('knows you from the last pair when nothing else is saved, but never the other one', () => {
    const one = { date: '1992-04-08', time: '09:30', cityQuery: '', lat: null, lon: null }
    pushRecentPair([
      { ...one, name: 'Alex', gender: 'F', timeZone: 'America/Denver' },
      { ...one, name: 'Riley', gender: 'M', timeZone: 'America/Denver', relation: 'lover' },
    ])
    const { you, other } = open()
    expect(you().textContent).toContain('Alex, born Apr 8, 1992')
    expect(values(other(), 'Name')).toEqual([''])
  })

  it('opens both people filled in, to correct them', () => {
    const { onSubmit, you, other } = open({
      restarts: true,
      start: [
        { name: 'Alex', date: '1992-04-08', time: '09:30', city: '', gender: 'F' },
        {
          name: 'Riley',
          date: '1990-01-02',
          time: '00:00',
          timeUnknown: true,
          city: '',
          gender: 'M',
          relation: 'spouse',
        },
      ],
    })
    expect(values(you(), 'Name', 'Birth time')).toEqual(['Alex', '09:30'])
    expect(values(other(), 'Name', 'Birth time', 'Relationship')).toEqual(['Riley', '', 'spouse'])
    expect(screen.getByRole('dialog').textContent).toContain('Saving starts a new chat.')
    fill(other(), 'Birth time', '')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    send()
    expect(onSubmit.mock.calls.at(-1)?.[0][1]).toMatchObject({
      relation: 'spouse',
      timeUnknown: true,
    })
  })

  it('says whose birth date is missing', () => {
    const { onSubmit, you, other } = open()
    fillPerson(you(), 'Alex', 'female')
    fill(other(), 'Name', 'Riley')
    send()
    expect(within(other()).getByRole('alert').textContent).toBe(
      'Please add the other person’s birth date.'
    )
    expect(within(you()).queryByRole('alert')).toBeNull()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('fills the other person from the profile, with who they are to you', async () => {
    session('authenticated')
    server['/api/me/circle?limit=50'] = {
      data: {
        people: [
          {
            id: 'c1',
            name: 'Jun',
            relation: 'partner',
            birthDate: '1989-11-20',
            birthTime: '08:05',
            birthTimeUnknown: false,
            gender: 'M',
          },
        ],
      },
    }
    const { other } = open()
    await within(other()).findByRole('option', { name: 'Jun' })
    fill(other(), 'Someone you saved', 'c1')
    expect(values(other(), 'Name', 'Year', 'Birth time', 'Gender', 'Relationship')).toEqual([
      'Jun',
      '1989',
      '08:05',
      'male',
      'lover',
    ])
  })

  it('has the list of saved people from the start once it was heard, and asks again', async () => {
    session('authenticated')
    const people = (...names: string[]) => ({
      data: { people: names.map((name) => ({ id: name, name, birthDate: '1989-11-20' })) },
    })
    server['/api/me/circle?limit=50'] = people('Jun')
    const first = open()
    await within(first.other()).findByRole('option', { name: 'Jun' })
    first.unmount()
    // Waits for nothing any more.
    await savedPeopleReady()

    server['/api/me/circle?limit=50'] = people('Jun', 'Riley')
    const { other } = open()
    expect(within(other()).getByRole('option', { name: 'Jun' })).toBeTruthy()
    await within(other()).findByRole('option', { name: 'Riley' })
  })

  it('leaves the list out when it knows nobody but the people in the form', async () => {
    session('authenticated')
    saveBirthInfo(MAYA)
    server['/api/me/profile'] = { user: { name: 'Maya', birthDate: '1991-03-04', gender: 'F' } }
    server['/api/me/circle?limit=50'] = { data: { people: [] } }
    open()
    await act(async () => {})
    expect(screen.queryByLabelText('Someone you saved')).toBeNull()
  })

  it('can be closed by everybody', () => {
    session('authenticated')
    const { onClose } = open()
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel' })[0])
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})

describe('CrisisWindow', () => {
  it.each([
    ['en', "We're Here For You", 'tel:988'],
    ['ko', '지금 바로 도움을 받을 수 있어요', 'tel:109'],
  ] as const)('gives a number to call (%s)', (locale, title, number) => {
    const onClose = vi.fn()
    render(<CrisisWindow locale={locale} onClose={onClose} />)
    const window = screen.getByRole('dialog', { name: title })
    expect(within(window).getByRole('link').getAttribute('href')).toBe(number)
    fireEvent.click(within(window).getByRole('button'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
