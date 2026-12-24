/**
 * /profile, the window for your own birth details. After a save the page keeps what was saved, also when it
 * cannot be loaded again right away. A town that is typed but not picked is pointed out.
 *
 * Like savedBirthDetails.test.tsx it knows nothing about the look. Made-up member.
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

const h = vi.hoisted(() => ({
  router: { replace: vi.fn(), push: vi.fn() },
  session: {
    status: 'authenticated',
    data: { user: { id: 'u1', name: 'Sample Person' } },
    update: vi.fn(),
  },
}))
vi.mock('next/navigation', () => ({ useRouter: () => h.router, usePathname: () => '/profile' }))
vi.mock('next-auth/react', () => ({ signOut: vi.fn(), useSession: () => h.session }))

const MEMBER = {
  id: 'u1',
  name: 'Sample Person',
  image: null,
  birthDate: '1991-03-14',
  birthTime: '07:25',
  birthTimeUnknown: false,
  gender: 'female',
  birthCity: 'Columbus, United States',
  latitude: 39.96,
  longitude: -82.99,
  tzId: 'America/New_York',
}
/** What the server has. */
let row: Record<string, unknown>
let loads: () => boolean

beforeEach(async () => {
  row = { ...MEMBER }
  loads = () => true
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== '/api/me/profile') return new Response('{}', { status: 404 })
      if (init?.method === 'PATCH') {
        row = { ...row, ...JSON.parse(String(init.body)) }
        row.gender = normalizeGender(String(row.gender))
        return Response.json({ user: row })
      }
      return loads() ? Response.json({ user: row }) : new Response('{}', { status: 500 })
    })
  )
  render(
    <I18nProvider initialLocale="en">
      <ToastProvider>
        <ProfilePage />
      </ToastProvider>
    </I18nProvider>
  )
  await act(async () => undefined)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const time = () => screen.queryByLabelText<HTMLInputElement>(/birth time/i)
const field = (label: RegExp) => screen.getByLabelText<HTMLInputElement>(label)
const openWindow = () =>
  waitFor(() => {
    if (!time())
      screen
        .queryAllByRole('button', { name: /^(edit|change|update)\b/i })
        .filter((button) => !/name|photo|picture/i.test(button.getAttribute('aria-label') ?? ''))
        .forEach((button) => fireEvent.click(button))
    expect(time()).not.toBeNull()
  })
/** The button that belongs to the birth time. A page may have other things to save. */
const saveButton = () => {
  let box: HTMLElement = time()!
  while (!within(box).queryAllByRole('button', { name: /^save/i }).length) box = box.parentElement!
  return within(box).getByRole('button', { name: /^save/i })
}
const save = async () => {
  fireEvent.click(saveButton())
  await waitFor(() => expect(time()).toBeNull())
}

it('opens with the saved values again, also when they could not be loaded again after the save', async () => {
  await openWindow()
  fireEvent.change(field(/^day$/i), { target: { value: '20' } })
  loads = () => false
  await save()
  await openWindow()
  expect(field(/^day$/i).value).toBe('20')
  expect(time()!.value).toBe('07:25')
  expect(field(/gender/i).value).toBe('female')
  expect(field(/city/i).value).toBe('Columbus, United States')

  await save()
  expect(row).toEqual({ ...MEMBER, birthDate: '1991-03-20' })
})

it('says that a town has to be picked from the list, once one is typed', async () => {
  await openWindow()
  const hint = /pick (a|the|your) (city|town) from the list/i
  expect(screen.queryByText(hint)).toBeNull()
  fireEvent.change(field(/city/i), { target: { value: 'Lima' } })
  expect(await screen.findByText(hint)).toBeInTheDocument()
})
