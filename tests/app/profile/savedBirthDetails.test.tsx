/**
 * /profile, the window for your own birth details: it opens with what is saved, and a save changes
 * only what the member changed in it.
 *
 * The test knows nothing about the look. It goes by what a member reads and presses: a button to
 * edit or change, fields called birth time, day, gender and city, and a button to save. So it stays
 * useful when the page gets a new design.
 */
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
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ProfilePage from '@/app/profile/page'
import { ToastProvider } from '@/components/ui/Toast'
import { I18nProvider } from '@/i18n/I18nProvider'
import { normalizeGender } from '@/lib/utils/gender'

// A design may fetch the window when it opens, and a busy machine needs a moment for that.
configure({ asyncUtilTimeout: 15_000 })

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/profile',
}))
vi.mock('next-auth/react', () => ({
  signOut: vi.fn(),
  useSession: () => ({
    status: 'authenticated',
    data: { user: { id: 'u1', name: 'Sample Person' } },
    update: vi.fn(),
  }),
}))

/** A made-up member. */
const MEMBER = {
  id: 'u1',
  name: 'Sample Person',
  image: null,
  birthDate: '1991-03-14',
  birthTime: '07:25',
  birthTimeUnknown: false,
  gender: 'female' as string | null,
  birthCity: 'Columbus, United States',
  latitude: 39.96,
  longitude: -82.99,
  tzId: 'America/New_York',
}
const AS_SAVED = {
  date: [1991, 3, 14],
  time: '07:25',
  timeUnknown: false,
  gender: 'female',
  city: 'Columbus, United States',
}

let profileAnswer: () => Response | Promise<Response>
let sent: Record<string, unknown>[]

/** What the server has after the saves so far. It keeps every field that a save leaves out. */
const saved = () => {
  const row = Object.assign({}, MEMBER, ...sent)
  return { ...row, gender: normalizeGender(row.gender) }
}

const openPage = async () => {
  render(
    <I18nProvider initialLocale="en">
      <ToastProvider>
        <ProfilePage />
      </ToastProvider>
    </I18nProvider>
  )
  await act(async () => undefined)
}

const nameOf = (button: Element) => button.getAttribute('aria-label') || button.textContent || ''
const LEAVE = /^(close|cancel)$/i
/** What stands around the birth time, up to the button that leaves it. Null while there is none. */
const birthWindow = (): HTMLElement | null => {
  let box = screen.queryByLabelText(/birth time/i)
  while (box && ![...box.querySelectorAll('button')].some((button) => LEAVE.test(nameOf(button))))
    box = box.parentElement
  return box
}
const pressEdit = () =>
  screen
    .queryAllByRole('button', { name: /^(edit|change|update)\b/i })
    .filter((button) => !/name|photo|picture/i.test(nameOf(button)))
    .forEach((button) => fireEvent.click(button))
const openWindow = () =>
  waitFor(() => {
    if (!birthWindow()) pressEdit()
    return birthWindow() ?? expect.fail('no window with birth details')
  })

const field = (inside: HTMLElement, label: RegExp) =>
  within(inside).getByLabelText<HTMLInputElement>(label)
const fill = (inside: HTMLElement, label: RegExp, value: string) =>
  fireEvent.change(field(inside, label), { target: { value } })
const press = (inside: HTMLElement, name: RegExp) =>
  fireEvent.click(within(inside).getAllByRole('button', { name })[0])
const shownIn = (inside: HTMLElement) => ({
  date: [/year$/i, /month$/i, /^day$/i].map((part) => Number(field(inside, part).value)),
  time: field(inside, /birth time/i).value,
  timeUnknown: within(inside).getByRole<HTMLInputElement>('checkbox').checked,
  gender: field(inside, /gender/i).value,
  city: field(inside, /city/i).value,
})
/** Long enough for a save that starts at once. */
const aMoment = () => act(() => new Promise<void>((done) => setTimeout(done, 50)))

beforeEach(() => {
  sent = []
  profileAnswer = () => Response.json({ user: MEMBER })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== '/api/me/profile') return new Response('{}', { status: 404 })
      if (init?.method !== 'PATCH') return profileAnswer()
      sent.push(JSON.parse(String(init.body)))
      return Response.json({ user: saved() })
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('opens with everything that is saved', async () => {
  await openPage()
  expect(shownIn(await openWindow())).toEqual(AS_SAVED)
})

it('shows no empty fields while the saved details are on their way', async () => {
  let arrive = (_answer: Response) => {}
  profileAnswer = () => new Promise((done) => (arrive = done))
  await openPage()
  pressEdit()
  await aMoment()
  expect(birthWindow()).toBeNull()

  await act(async () => arrive(Response.json({ user: MEMBER })))
  expect(shownIn(await openWindow())).toEqual(AS_SAVED)
})

it('shows no empty fields when the saved details could not be loaded', async () => {
  profileAnswer = () => new Response('{}', { status: 500 })
  await openPage()
  pressEdit()
  await aMoment()
  expect(birthWindow()).toBeNull()

  profileAnswer = () => Response.json({ user: MEMBER })
  screen
    .getAllByRole('button', { name: /retry|try again/i })
    .forEach((button) => fireEvent.click(button))
  expect(shownIn(await openWindow())).toEqual(AS_SAVED)
})

it('keeps time, town and gender when only the day is corrected', async () => {
  await openPage()
  const edit = await openWindow()
  fill(edit, /^day$/i, '15')
  press(edit, /^save/i)
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(saved()).toEqual({ ...MEMBER, birthDate: '1991-03-15' })
})

it('forgets what was typed when the window is closed without saving', async () => {
  await openPage()
  const edit = await openWindow()
  fill(edit, /birth time/i, '19:00')
  press(edit, LEAVE)
  await waitFor(() => expect(birthWindow()).toBeNull())
  expect(shownIn(await openWindow())).toEqual(AS_SAVED)
  expect(sent).toEqual([])
})

it('makes up no gender for a member who never told one', async () => {
  profileAnswer = () => Response.json({ user: { ...MEMBER, gender: null } })
  await openPage()
  const edit = await openWindow()
  expect(shownIn(edit)).toEqual({ ...AS_SAVED, gender: '' })
  press(edit, /^save/i)
  await aMoment()
  expect(sent.filter((patch) => patch.gender)).toEqual([])

  fill(edit, /gender/i, 'female')
  press(edit, /^save/i)
  await waitFor(() => expect(sent).not.toEqual([]))
  expect(saved()).toEqual(MEMBER)
})

it('does not keep the place of the old town for a new one', async () => {
  await openPage()
  const edit = await openWindow()
  expect(shownIn(edit)).toEqual(AS_SAVED)
  fill(edit, /city/i, 'Lima')
  press(edit, /^save/i)
  await aMoment()
  // A page may also ask for a town from the list first, and send nothing.
  for (const patch of sent)
    expect(patch).toMatchObject({ latitude: null, longitude: null, tzId: null })
})
