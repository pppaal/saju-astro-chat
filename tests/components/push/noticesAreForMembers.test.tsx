/**
 * The daily notice card with the real helper behind it and a made-up browser and server.
 *
 * Notices are sent to members only. So a guest is not offered any, and the card says "on" only
 * when the server has said yes to this member. Two members can share a computer.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const { visitor } = vi.hoisted(() => {
  // The helper reads the key once, when it is loaded.
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = 'MadeUpKeyForTest'
  return { visitor: { status: 'authenticated', id: 'member-1' } }
})
vi.mock('next-auth/react', () => ({
  useSession: () => ({
    status: visitor.status,
    data: visitor.status === 'authenticated' ? { user: { id: visitor.id } } : null,
  }),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ t: (_key: string, words: string) => words }),
}))

import DailyFortunePushBanner from '@/components/push/DailyFortunePushBanner'

/** What this browser has signed up for. It stays there from one visit to the next. */
let inBrowser: PushSubscription | null
let serverSays: number
const askPermission = vi.fn(async () => 'granted')
const ON = 'Daily fortune notifications are on.'

const signUp = async () => {
  const endpoint = 'https://push.example.com/this-browser'
  inBrowser = {
    endpoint,
    toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: async () => {
      inBrowser = null
      return true
    },
  } as PushSubscription
  return inBrowser
}

const visit = async () => {
  cleanup()
  const card = render(<DailyFortunePushBanner locale="en" />)
  // Everything the card looks up when it opens is done by then.
  await new Promise((done) => setTimeout(done, 20))
  return card
}
const turnOn = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }))
  await waitFor(() => expect(screen.getByRole('button', { name: /^turn/i })).toBeEnabled())
}

beforeEach(() => {
  localStorage.clear()
  visitor.status = 'authenticated'
  visitor.id = 'member-1'
  inBrowser = null
  serverSays = 200
  askPermission.mockClear()
  const registration = {
    active: { scriptURL: 'https://app.example.com/push-sw.js' },
    pushManager: { getSubscription: async () => inBrowser, subscribe: signUp },
  }
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', { permission: 'granted', requestPermission: askPermission })
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: serverSays }))
  )
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      getRegistration: async () => registration,
      register: async () => registration,
      ready: Promise.resolve(registration),
    },
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

it.each(['unauthenticated', 'loading'])(
  'offers nothing while the visitor is %s',
  async (status) => {
    visitor.status = status
    const { container } = await visit()
    expect(container).toBeEmptyDOMElement()
    expect(askPermission).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  }
)

it('says "on" to a member once the server has said yes, also on the next visit', async () => {
  await visit()
  await turnOn()
  expect(screen.getByText(ON)).toBeInTheDocument()
  expect(inBrowser).not.toBeNull()

  await visit()
  expect(screen.getByText(ON)).toBeInTheDocument()
})

it.each([401, 500])('says that it did not work when the server answers %i', async (answer) => {
  serverSays = answer
  await visit()
  await turnOn()
  expect(screen.queryByText(ON)).toBeNull()
  expect(screen.getByText(/didn’t work.*are off/)).toBeInTheDocument()
  expect(inBrowser).toBeNull()

  await visit()
  expect(screen.queryByText(ON)).toBeNull()
  serverSays = 200
  await turnOn()
  expect(screen.getByText(ON)).toBeInTheDocument()
})

it('does not say "on" for a sign-up that only this browser knows', async () => {
  await visit()
  await turnOn()
  serverSays = 401
  await visit()
  expect(screen.queryByText(ON)).toBeNull()
  expect(screen.getByRole('button', { name: 'Turn on' })).toBeInTheDocument()
})

it('leaves the notices of another member alone on a shared computer', async () => {
  await visit()
  await turnOn()

  visitor.id = 'member-2'
  vi.mocked(fetch).mockClear()
  await visit()
  expect(screen.queryByText(ON)).toBeNull()
  expect(screen.getByRole('button', { name: 'Turn on' })).toBeInTheDocument()
  expect(fetch).not.toHaveBeenCalled()

  visitor.id = 'member-1'
  await visit()
  expect(screen.getByText(ON)).toBeInTheDocument()
})

it('sends them to another member once that member has turned them on', async () => {
  await visit()
  await turnOn()
  visitor.id = 'member-2'
  await visit()
  await turnOn()
  expect(screen.getByText(ON)).toBeInTheDocument()

  visitor.id = 'member-1'
  vi.mocked(fetch).mockClear()
  await visit()
  expect(screen.queryByText(ON)).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
})

it('does not say "blocked" when the browser’s question is closed without an answer', async () => {
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: askPermission })
  askPermission.mockResolvedValueOnce('default')
  await visit()
  fireEvent.click(screen.getByRole('button', { name: 'Turn on' }))
  await new Promise((done) => setTimeout(done, 20))
  expect(screen.queryByText(/blocked/i)).toBeNull()
  expect(screen.getByRole('button', { name: 'Turn on' })).toBeEnabled()
})

it('asks no permission by itself when the card opens', async () => {
  await visit()
  await turnOn()
  askPermission.mockClear()
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: askPermission })
  await visit()
  expect(askPermission).not.toHaveBeenCalled()
  expect(screen.queryByText(ON)).toBeNull()
})
