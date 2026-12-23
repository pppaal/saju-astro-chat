/** /profile: every part of it, what it sends to the server, and what it says when that fails. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// The two windows are fetched when they open. Here they are there already, or a slow machine times out.
import '@/app/profile/components/BirthWindow'
import '@/app/profile/components/PersonWindow'
import ProfilePage from '@/app/profile/page'
import { ToastProvider } from '@/components/ui/Toast'
import { I18nProvider } from '@/i18n/I18nProvider'
import { axe } from '../../a11y/axe-helper'

const { replace, signOut, clearClientCache, session } = vi.hoisted(() => ({
  replace: vi.fn(),
  signOut: vi.fn(async () => undefined),
  clearClientCache: vi.fn(async () => undefined),
  session: { status: 'authenticated', update: vi.fn(async () => null) },
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => '/profile',
}))
vi.mock('next-auth/react', () => ({
  signOut,
  useSession: () => ({
    status: session.status,
    update: session.update,
    data:
      session.status === 'authenticated'
        ? { user: { id: 'u1', name: 'Mia Lopez', email: 'mia@example.com' } }
        : null,
  }),
}))
vi.mock('@/lib/auth/clearClientCache', () => ({
  clearClientCache,
  clearClientCacheAndSignOut: async (leave: () => Promise<unknown>) => {
    await clearClientCache()
    await leave()
  },
}))

const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString()
const pack = (id: string, more: object = {}) => ({
  id,
  createdAt: day(1),
  amount: 30,
  remaining: 30,
  expiresAt: '2027-03-20T12:00:00.000Z',
  expired: false,
  source: 'purchase',
  ...more,
})

const USER = {
  id: 'u1',
  name: 'Mia Lopez',
  email: 'mia@example.com',
  image: null,
  birthDate: '1992-04-08',
  birthTime: '09:30',
  birthTimeUnknown: false,
  gender: 'F',
  birthCity: 'Austin, United States',
  latitude: 30.27,
  longitude: -97.74,
  tzId: 'America/Chicago',
}
const JO = {
  id: 'p1',
  name: 'Jo',
  relation: 'spouse',
  birthDate: '1990-12-01',
  birthTime: null,
  birthTimeUnknown: true,
  birthCity: 'Reno',
}

type Answer = { ok: boolean; status: number; json: () => Promise<unknown> }
const ok = (body: unknown): Answer => ({ ok: true, status: 200, json: async () => body })
const no = (status: number, body: unknown = {}): Answer => ({
  ok: false,
  status,
  json: async () => body,
})

let server: Record<string, () => Answer | Promise<Answer>>
const sent = (route: string) =>
  vi
    .mocked(fetch)
    .mock.calls.filter(([url, init]) => `${init?.method ?? 'GET'} ${url}` === route)
    .map(([, init]) => (typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body))

const open = async () => {
  const view = render(
    <I18nProvider initialLocale="en">
      <ToastProvider>
        <ProfilePage />
      </ToastProvider>
    </I18nProvider>
  )
  await act(async () => undefined)
  return view
}
const part = (name: string | RegExp) => screen.findByRole('region', { name })
const press = (name: string | RegExp, inside = screen.getByRole('main')) =>
  fireEvent.click(within(inside).getByRole('button', { name }))
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const window_ = (name?: string | RegExp) => screen.findByRole('dialog', name ? { name } : undefined)
/** The old list of messages is still in the page, but hidden. */
const message = (words: string) =>
  within(screen.getByRole('region', { name: 'Messages' })).findByText(words)

beforeEach(() => {
  vi.clearAllMocks()
  session.status = 'authenticated'
  server = {
    'GET /api/me/profile': () => ok({ user: USER }),
    'GET /api/me/circle': () => ok({ data: { people: [JO] } }),
    'GET /api/me/credits': () => ok({ data: { plan: 'free', credits: { remaining: 27 } } }),
    'GET /api/me/purchases': () =>
      ok({
        data: {
          purchases: [
            pack('new'),
            pack('old', { createdAt: day(20), remaining: 5, expiresAt: '2027-01-15T12:00:00Z' }),
            pack('gone', { expired: true, remaining: 0 }),
            pack('hello', { source: 'signup', amount: 5, remaining: 0 }),
          ],
        },
      }),
    'GET /api/referral/me': () =>
      ok({
        data: {
          referralCode: 'MIA123',
          referralUrl: 'https://destinypal.com/?ref=MIA123',
          stats: { total: 3, completed: 1, pending: 2, creditsEarned: 10 },
        },
      }),
  }
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const route = `${init?.method ?? 'GET'} ${url}`
      return (server[route] ?? (() => no(404)))()
    })
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('who may see it', () => {
  it('sends a guest to the sign-in page and back', async () => {
    session.status = 'unauthenticated'
    await open()
    expect(replace).toHaveBeenCalledWith(expect.stringMatching(/signin.*profile/))
    expect(fetch).not.toHaveBeenCalledWith('/api/me/profile')
  })

  it('waits under its own title while the session is on its way', async () => {
    session.status = 'loading'
    await open()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your profile')
    expect(replace).not.toHaveBeenCalled()
  })
})

describe('everything at a glance', () => {
  it('shows birth details, credits, purchases, people, readings and the invite link', async () => {
    const { container } = await open()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mia Lopez')
    expect(screen.getByText('Signed in as mia@example.com')).toBeInTheDocument()

    const birth = await part('Birth details')
    for (const fact of ['April 8, 1992', '9:30 AM', 'Austin, United States', 'Female'])
      expect(within(birth).getByText(fact)).toBeInTheDocument()

    const credits = await part('27 credits left')
    expect(credits).toHaveTextContent('5 of yours expire on Jan 15, 2027.')
    expect(within(credits).getByRole('link', { name: 'Get credits' })).toHaveAttribute(
      'href',
      '/pricing'
    )

    const bought = await part('Purchase history')
    const rows = within(bought).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent(/\+30 credits\s*30 left/)
    expect(rows[0]).toHaveTextContent('Use by Mar 20, 2027')
    expect(rows[2]).toHaveTextContent('Expired')
    expect(rows[2]).not.toHaveTextContent('Use by')
    expect(rows[3]).toHaveTextContent('Welcome gift')

    const people = await part('People you saved')
    expect(people).toHaveTextContent(/Jo\s*Spouse/)
    expect(people).toHaveTextContent('December 1, 1990, Reno')

    const links = within(await part('Your readings')).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/tarot/history',
      '/destiny-counselor',
      '/compatibility/counselor',
    ])
    expect(await part('Invite a friend')).toHaveTextContent('MIA123')
    expect((await axe(container)).violations).toEqual([])
  })

  it('says which birth details are missing, without making any up', async () => {
    server['GET /api/me/profile'] = () =>
      ok({ user: { id: 'u1', name: 'Mia', email: 'mia@example.com' } })
    await open()
    const birth = await part('Birth details')
    await waitFor(() => expect(within(birth).getAllByText('Not added yet')).toHaveLength(4))
    expect(within(birth).getByRole('button', { name: 'Add birth details' })).toBeEnabled()
  })

  it.each([
    [{ birthTime: '00:00', birthTimeUnknown: null }, 'Not known'],
    [{ birthTime: '00:00', birthTimeUnknown: false }, '12:00 AM'],
    [{ birthTime: '09:30', birthTimeUnknown: true }, 'Not known'],
  ])('tells midnight from an unknown time: %j', async (stored, shown) => {
    server['GET /api/me/profile'] = () => ok({ user: { ...USER, ...stored } })
    await open()
    expect(within(await part('Birth details')).getByText(shown)).toBeInTheDocument()
  })

  it('keeps every other part when one of them fails, and asks again', async () => {
    server['GET /api/me/profile'] = () => no(500)
    server['GET /api/me/purchases'] = () => no(500)
    await open()
    const birth = await part('Birth details')
    expect(within(birth).getByRole('alert')).toHaveTextContent(
      'We couldn’t load your birth details'
    )
    expect(await part('Purchase history')).not.toHaveTextContent('No purchases yet')
    expect(await part('27 credits left')).toBeInTheDocument()

    server['GET /api/me/profile'] = () => ok({ user: USER })
    fireEvent.click(within(birth).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('April 8, 1992')).toBeInTheDocument()
  })
})

describe('name, photo, signing out', () => {
  it('changes the name on the page, on the server and in the session', async () => {
    server['PATCH /api/me/profile'] = () => ok({})
    await open()
    press('Edit name')
    type('Your name', '   ')
    press('Save')
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a name.')
    expect(sent('PATCH /api/me/profile')).toEqual([])

    type('Your name', ' Mia L. ')
    press('Save')
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mia L.')
    )
    expect(sent('PATCH /api/me/profile')).toEqual([{ name: 'Mia L.' }])
    expect(session.update).toHaveBeenCalledWith({ name: 'Mia L.' })
    expect(screen.getByRole('button', { name: 'Edit name' })).toHaveFocus()
  })

  it('keeps the typed name when saving fails', async () => {
    server['PATCH /api/me/profile'] = () => no(500)
    await open()
    press('Edit name')
    type('Your name', 'Mia L.')
    press('Save')
    expect(await screen.findByRole('alert')).toHaveTextContent('That didn’t save')
    expect(screen.getByLabelText('Your name')).toHaveValue('Mia L.')
    press('Cancel')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mia Lopez')
  })

  it('uploads a photo and saves its address', async () => {
    server['POST /api/me/upload-photo'] = () => ok({ data: { url: '/new.png' } })
    server['PATCH /api/me/profile'] = () => ok({})
    const { container } = await open()
    const file = new File(['x'], 'me.png', { type: 'image/png' })
    const input = container.querySelector('input[type=file]') as HTMLInputElement
    await act(async () => fireEvent.change(input, { target: { files: [file] } }))
    await waitFor(() => expect(sent('PATCH /api/me/profile')).toEqual([{ image: '/new.png' }]))
    expect((sent('POST /api/me/upload-photo')[0] as FormData).get('file')).toBe(file)
    await waitFor(() => expect(container.querySelector('main img[src*="new.png"]')).toBeTruthy())
  })

  it('passes on what the server says about a photo it can’t take', async () => {
    server['POST /api/me/upload-photo'] = () =>
      no(400, { error: { message: 'The file is larger than 5 MB.' } })
    const { container } = await open()
    const input = container.querySelector('input[type=file]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['x'], 'me.png')] } })
    expect(await screen.findByRole('alert')).toHaveTextContent('The file is larger than 5 MB.')
  })

  it('empties the caches of this device before signing out', async () => {
    await open()
    press('Sign out')
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/' }))
    expect(clearClientCache).toHaveBeenCalled()
  })
})

describe('birth details', () => {
  it('opens with what is stored and saves all of it, with the place on the map', async () => {
    server['PATCH /api/me/profile'] = () => ok({})
    await open()
    await screen.findByText('April 8, 1992')
    press('Change birth details')
    const sheet = await window_('Your birth details')
    expect(within(sheet).getByLabelText('Year')).toHaveValue('1992')
    type('Birth time', '07:15')
    server['GET /api/me/profile'] = () => ok({ user: { ...USER, birthTime: '07:15' } })
    press('Save', sheet)

    expect(await screen.findByText('7:15 AM')).toBeInTheDocument()
    expect(sent('PATCH /api/me/profile')).toEqual([
      {
        birthDate: '1992-04-08',
        birthTime: '07:15',
        birthTimeUnknown: false,
        gender: 'F',
        birthCity: expect.stringContaining('Austin'),
        latitude: 30.27,
        longitude: -97.74,
        tzId: 'America/Chicago',
      },
    ])
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await message('Saved')).toBeInTheDocument()
  })

  it('sends no time when somebody does not know it', async () => {
    server['PATCH /api/me/profile'] = () => ok({})
    await open()
    await screen.findByText('April 8, 1992')
    press('Change birth details')
    const sheet = await window_()
    fireEvent.click(within(sheet).getByRole('checkbox'))
    press('Save', sheet)
    await waitFor(() =>
      expect(sent('PATCH /api/me/profile')).toEqual([
        expect.objectContaining({ birthTime: null, birthTimeUnknown: true }),
      ])
    )
  })

  it('stays open with everything in it when saving fails', async () => {
    server['PATCH /api/me/profile'] = () => no(500)
    await open()
    await screen.findByText('April 8, 1992')
    press('Change birth details')
    const sheet = await window_()
    type('Birth time', '07:15')
    press('Save', sheet)
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('That didn’t save')
    expect(within(sheet).getByLabelText('Birth time')).toHaveValue('07:15')
    expect(within(sheet).getByRole('button', { name: 'Save' })).toBeEnabled()
  })
})

describe('people', () => {
  it('saves somebody with a name alone, and never guesses the rest', async () => {
    server['POST /api/me/circle'] = () => ok({})
    await open()
    press('Add someone', await part('People you saved'))
    const sheet = await window_('Add someone')
    fireEvent.change(within(sheet).getByLabelText('Name'), { target: { value: ' Ana ' } })
    fireEvent.change(within(sheet).getByLabelText('Who they are to you'), {
      target: { value: 'sibling' },
    })
    server['GET /api/me/circle'] = () =>
      ok({ data: { people: [JO, { id: 'p2', name: 'Ana', relation: 'sibling' }] } })
    press('Save', sheet)

    const people = await part('People you saved')
    await waitFor(() => expect(people).toHaveTextContent(/Ana\s*Sibling\s*No birthday saved/))
    expect(sent('POST /api/me/circle')).toEqual([
      {
        name: 'Ana',
        relation: 'sibling',
        birthDate: null,
        birthTime: null,
        birthTimeUnknown: true,
        gender: null,
        birthCity: null,
        latitude: null,
        longitude: null,
        tzId: null,
      },
    ])
  })

  it('asks before it deletes somebody', async () => {
    server['DELETE /api/me/circle?id=p1'] = () => ok({})
    await open()
    press('Delete Jo', await part('People you saved'))
    press('Cancel', await window_('Delete Jo?'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sent('DELETE /api/me/circle?id=p1')).toHaveLength(0)

    press('Delete Jo')
    press('Delete', await window_('Delete Jo?'))
    expect(await screen.findByText('Nobody yet.')).toBeInTheDocument()
  })

  it('keeps the row and says so when deleting fails', async () => {
    await open()
    press('Delete Jo', await part('People you saved'))
    press('Delete', await window_('Delete Jo?'))
    expect(await window_('We couldn’t delete that. Please try again in a moment.')).toBeTruthy()
    expect(await part('People you saved')).toHaveTextContent('Jo')
  })
})

describe('refunds', () => {
  const row = async (id: number) =>
    within(await part('Purchase history')).getAllByRole('listitem')[id]
  const refundable = async (more: object) => {
    server['GET /api/me/purchases'] = () => ok({ data: { purchases: [pack('x', more)] } })
    await open()
    return within(await row(0)).queryByRole('button', { name: 'Refund' }) !== null
  }

  it.each([
    ['bought today and untouched', {}, true],
    ['untouched for almost seven days', { createdAt: day(6.99) }, true],
    ['older than seven days', { createdAt: day(7.01) }, false],
    ['one credit used', { remaining: 29 }, false],
    ['expired', { expired: true }, false],
    ['a gift', { source: 'gift' }, false],
  ])('a pack that was %s', async (_, more, expected) => {
    expect(await refundable(more)).toBe(expected)
  })

  it('names the fee first, then what came back, then asks for the new numbers', async () => {
    server['POST /api/me/refund-credit-pack'] = () =>
      ok({ data: { refundedKrw: 12500, feeWithheld: 750 } })
    await open()
    fireEvent.click(within(await row(0)).getByRole('button', { name: 'Refund' }))
    const question = await window_('Refund this pack of 30 credits?')
    expect(question).toHaveTextContent('about 3.5% + ₩300')
    expect(sent('POST /api/me/refund-credit-pack')).toEqual([])
    press('Refund', question)

    const told = await window_('Refunded')
    expect(told).toHaveTextContent('Amount: ₩12,500. Fee withheld: ₩750.')
    expect(sent('POST /api/me/refund-credit-pack')).toEqual([{ purchaseId: 'new' }])
    expect(sent('GET /api/me/credits')).toHaveLength(1)
    press('OK', told)
    await waitFor(() => expect(sent('GET /api/me/credits')).toHaveLength(2))
    expect(sent('GET /api/me/purchases')).toHaveLength(2)
  })

  it('does nothing when the answer is no', async () => {
    await open()
    fireEvent.click(within(await row(0)).getByRole('button', { name: 'Refund' }))
    press('Cancel', await window_())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sent('POST /api/me/refund-credit-pack')).toEqual([])
  })

  it('says why the server refused, and where to write', async () => {
    server['POST /api/me/refund-credit-pack'] = () =>
      no(400, { error: { code: 'BAD_REQUEST', message: 'refund_window_expired' } })
    await open()
    fireEvent.click(within(await row(0)).getByRole('button', { name: 'Refund' }))
    press('Refund', await window_())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The refund didn’t go through (refund_window_expired).')
    expect(within(alert).getByRole('link')).toHaveAttribute('href', '/contact')
    expect(within(await row(0)).getByRole('button', { name: 'Refund' })).toBeEnabled()
  })

  it('shows the newest five purchases, and the others on request', async () => {
    server['GET /api/me/purchases'] = () =>
      ok({ data: { purchases: Array.from({ length: 8 }, (_, i) => pack(`x${i}`)) } })
    await open()
    const bought = await part('Purchase history')
    expect(within(bought).getAllByRole('listitem')).toHaveLength(5)
    press('Show 3 more', bought)
    expect(within(bought).getAllByRole('listitem')).toHaveLength(8)
  })
})

describe('the invite link', () => {
  it('is copied, with a word about it', async () => {
    const writeText = vi.fn(async () => undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    await open()
    await screen.findByText('MIA123')
    press('Copy link')
    expect(await message('Link copied')).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith('https://destinypal.com/?ref=MIA123')
  })

  it('goes to the phone’s own share sheet', async () => {
    const share = vi.fn(async () => undefined)
    vi.stubGlobal('navigator', { ...navigator, share })
    await open()
    await screen.findByText('MIA123')
    press('Share link')
    await waitFor(() =>
      expect(share).toHaveBeenCalledWith({
        title: 'DestinyPal',
        text: 'Join me on DestinyPal!',
        url: 'https://destinypal.com/?ref=MIA123',
      })
    )
  })
})

describe('deleting the account', () => {
  const ask = async () => {
    await open()
    await screen.findByText('27 credits left')
    press('Delete my account')
    return window_('Delete your account?')
  }

  it('needs the e-mail address, and says what would be lost', async () => {
    server['DELETE /api/me/account'] = () => ok({})
    const sheet = await ask()
    expect(sheet).toHaveTextContent('You still have 27 credits.')
    expect(within(sheet).getByRole('button', { name: 'Delete forever' })).toBeDisabled()
    type('To confirm, type mia@example.com', 'mia@example')
    fireEvent.submit(sheet.querySelector('form') as HTMLFormElement)
    expect(sent('DELETE /api/me/account')).toEqual([])

    type('To confirm, type mia@example.com', ' Mia@Example.com ')
    press('Delete forever', sheet)
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/' }))
    expect(sent('DELETE /api/me/account')).toEqual([{ confirm: 'Mia@Example.com' }])
    expect(clearClientCache).toHaveBeenCalled()
  })

  it('keeps the account with one tap', async () => {
    const sheet = await ask()
    press('Keep my account', sheet)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sent('DELETE /api/me/account')).toEqual([])
  })

  it.each([
    ['VALIDATION_ERROR', 'That doesn’t match.'],
    ['DATABASE_ERROR', 'We couldn’t delete your account.'],
  ])('says what went wrong: %s', async (code, words) => {
    server['DELETE /api/me/account'] = () => no(400, { error: { code } })
    const sheet = await ask()
    type('To confirm, type mia@example.com', 'mia@example.com')
    press('Delete forever', sheet)
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(words)
    expect(signOut).not.toHaveBeenCalled()
  })
})
