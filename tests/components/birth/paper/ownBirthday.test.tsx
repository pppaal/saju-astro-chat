/** The birthday form of the site: a friend's birthday never takes the place of the visitor's own. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  buildReportBirthQuery,
  getStoredBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { BirthStart } from '@/components/birth/paper/BirthStart'

const nav = vi.hoisted(() => ({ replace: vi.fn(), address: '' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: nav.replace }),
  useSearchParams: () => new URLSearchParams(nav.address),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated' }) }))

const EMMA: StoredBirthInfo = {
  name: 'Emma',
  birthDate: '1988-11-22',
  birthTime: '08:05',
  birthTimeUnknown: false,
  gender: 'female',
  city: 'Austin, Texas',
  latitude: 30.27,
  longitude: -97.74,
  timeZone: 'America/Chicago',
  savedAt: '2026-12-01T00:00:00.000Z',
}
/** The account of the visitor, Noah. */
const NOAH = { name: 'Noah', birthDate: '1990-05-15', birthTime: '14:30', gender: 'Male' }

const sent = () =>
  vi
    .mocked(fetch)
    .mock.calls.map(([, init]) => init?.method ?? 'GET')
    .filter((method) => method !== 'GET')

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  nav.replace.mockReset()
  nav.address = `edit=1&${buildReportBirthQuery(EMMA, 'en')}`
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => (url.includes('/profile') ? { user: NOAH } : { data: { people: [] } }),
    }))
  )
})
afterEach(() => vi.unstubAllGlobals())

const start = () => render(<BirthStart base="/calendar" locale="en" button="See my calendar" />)
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const go = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'See my calendar' }))
  await waitFor(() => expect(nav.replace).toHaveBeenCalled())
}

it('a friend’s birthday from the address is corrected and kept nowhere, also when the account answers', async () => {
  start()
  expect(await screen.findByText(/won’t be saved as your own/)).toBeVisible()
  await waitFor(() => expect(fetch).toHaveBeenCalled())
  expect(screen.getByLabelText('Year')).toHaveValue('1988')
  change('Day', '23')
  await go()
  expect(nav.replace.mock.calls[0][0]).toContain('date=1988-11-23')
  expect(sent()).toEqual([])
  expect(getStoredBirthInfo()).toBeNull()
})
