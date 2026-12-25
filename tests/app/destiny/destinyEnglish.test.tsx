/**
 * The whole page /destiny. Only the session, the language and the limit are made up: the engine works out
 * the lives of three made-up people (the ephemeris is the one of tests/setup), and the page is the real one.
 * In English there is no Korean letter anywhere, also not in the folds, the links and the picture to share.
 */
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const visitor = vi.hoisted(() => ({
  locale: 'en' as 'ko' | 'en',
  allowed: true,
  session: null as null | { user: { id: string } },
}))

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({ get: () => undefined })),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/destiny',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated' }) }))
vi.mock('@/i18n/localeSwitch', async (original) => {
  const real = await original<typeof import('@/i18n/localeSwitch')>()
  return { ...real, ...real.createLocalePolicy(true) }
})
vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => visitor.locale) }))
vi.mock('@/components/seo/SEO', () => ({ getServerLocale: vi.fn(async () => visitor.locale) }))
vi.mock('@/lib/cache/redis-rate-limit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: visitor.allowed })),
}))
vi.mock('@/lib/auth/session', () => ({ getServerSession: vi.fn(async () => visitor.session) }))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))
vi.mock('html-to-image', () => ({ toBlob: vi.fn(async () => new Blob(['x'])) }))

import '@/components/personal/PictureWindow'
import { ToastProvider } from '@/components/ui/Toast'
import { openLife } from './openLife'

configure({ asyncUtilTimeout: 10_000 })

const HANGUL = /[가-힣ㄱ-ㆎ]/

/** Two who know their hour and their city, and one who knows neither. */
const PEOPLE = {
  'a woman from New York': {
    date: '1992-03-14',
    time: '08:30',
    gender: 'female',
    lat: '40.7128',
    lng: '-74.006',
    tz: 'America/New_York',
    place: 'New York, NY, US',
  },
  'a man from Los Angeles': {
    date: '1985-10-03',
    time: '21:45',
    gender: 'male',
    lat: '34.05',
    lng: '-118.24',
    tz: 'America/Los_Angeles',
    place: 'Los Angeles, CA, US',
  },
  'a man who knows neither hour nor city': {
    date: '1971-06-26',
    gender: 'male',
    tz: 'America/Chicago',
  },
}

/** Every word that is written or read out: text, labels, titles, and what the links carry. */
function allWords(root: ParentNode): string[] {
  const out: string[] = []
  for (const el of root.querySelectorAll('*')) {
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        out.push(node.textContent.trim())
      }
    }
    for (const name of ['title', 'aria-label', 'alt', 'placeholder', 'aria-description']) {
      const value = el.getAttribute(name)
      if (value) out.push(`${name}: ${value}`)
    }
    const href = el.getAttribute('href')
    if (href) out.push(`href: ${decodeURIComponent(href.replaceAll('+', ' '))}`)
  }
  return out
}

const korean = (root: ParentNode) => allWords(root).filter((words) => HANGUL.test(words))

async function open(query: Record<string, string>) {
  const { waits, tree } = await openLife(query)
  return { waits, ...render(<ToastProvider>{tree}</ToastProvider>) }
}

beforeEach(() => {
  Object.assign(visitor, { locale: 'en', allowed: true, session: null })
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}'))
  )
  localStorage.clear()
  URL.createObjectURL = () => 'blob:life'
  URL.revokeObjectURL = () => {}
})

describe('/destiny in English', () => {
  for (const person of Object.keys(PEOPLE) as Array<keyof typeof PEOPLE>) {
    it(`has no Korean letter for ${person}, folds and picture included`, async () => {
      const { container, waits } = await open(PEOPLE[person])
      expect(waits).toBe(true)
      expect(screen.getByRole('heading', { level: 2, name: 'Ten years at a time' })).toBeTruthy()
      expect(container.querySelectorAll('details').length).toBeGreaterThan(5)
      expect(korean(container)).toEqual([])

      fireEvent.click(screen.getByRole('button', { name: 'Get a picture' }))
      await waitFor(() => expect(document.querySelector('[class*="sheet"]')).toBeTruthy())
      expect(korean(document.body)).toEqual([])
    }, 120_000)
  }

  it('shows the Korean names when the page is Korean', async () => {
    visitor.locale = 'ko'
    const { container } = await open(PEOPLE['a woman from New York'])
    const text = container.textContent ?? ''
    expect(text).toContain('내 인생을 한 곡선으로')
    expect(text).toContain('편관격')
    expect(text).toContain('중화(中和)')
    expect(text).toContain('용신')
  }, 120_000)
})

describe('/destiny without a birth date', () => {
  it('shows a guest the headline and the form at once', async () => {
    const { waits } = await open({})
    expect(waits).toBe(false)
    expect(screen.getByRole('heading', { level: 1, name: 'Your life on one curve' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'See my life curve' })).toBeTruthy()
    expect(screen.getByText(/Free, no sign-in/)).toBeTruthy()
  })

  it('opens the form again to correct a birthday, and works nothing out', async () => {
    const { waits } = await open({ ...PEOPLE['a man from Los Angeles'], edit: '1' })
    expect(waits).toBe(false)
    expect(screen.queryByText('Ten years at a time')).toBeNull()
    expect(screen.getByRole('button', { name: 'See my life curve' })).toBeTruthy()
  })

  it('asks for a moment when too many charts were asked for, and keeps the birthday', async () => {
    visitor.allowed = false
    await open(PEOPLE['a man from Los Angeles'])
    const again = await screen.findByRole('link', { name: 'Try again' })
    expect(again.getAttribute('href')).toContain('date=1985-10-03')
  })
})
