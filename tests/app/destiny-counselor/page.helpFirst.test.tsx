/**
 * Destiny counselor page — a message that arrives with the address (?q= from the home, ?draft= from
 * another page) gets the help lines before the birthday window and before the sign-in window.
 *
 * Page, chat, send hook and help window are real; the data loader and the birthday window are not.
 */
import React from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({
  search: '',
  auth: 'unauthenticated' as 'authenticated' | 'unauthenticated',
  birth: false,
  apiFetch: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  showLogin: vi.fn(),
}))
vi.mock('next/navigation', async () => {
  const { useSyncExternalStore } = await import('react')
  // The same objects on every render, as in the app: the sender of ?q= starts again when they change.
  const params = new Map<string, URLSearchParams>()
  const readers = new Set<() => void>()
  const subscribe = (reader: () => void) => {
    readers.add(reader)
    return () => readers.delete(reader)
  }
  const router = {
    push: h.push,
    // The page takes ?q= out of the address after it has sent it, and reads the new address.
    replace: (path: string) => {
      h.replace(path)
      h.search = path.split('?')[1] ?? ''
      readers.forEach((reader) => reader())
    },
  }
  return {
    useRouter: () => router,
    useSearchParams: () => {
      const search = useSyncExternalStore(subscribe, () => h.search)
      if (!params.has(search)) params.set(search, new URLSearchParams(search))
      return params.get(search)
    },
  }
})
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: h.auth, data: null, update: vi.fn() }),
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ t: (_key: string, fallback?: string) => fallback ?? _key }),
}))
vi.mock('@/lib/api', () => ({ apiFetch: h.apiFetch }))
vi.mock('@/contexts/CreditModalContext', () => ({
  useCreditModal: () => ({ showDepleted: vi.fn() }),
}))
vi.mock('@/contexts/LoginModalContext', () => ({
  useLoginModal: () => ({ showLogin: h.showLogin }),
}))
vi.mock('@/components/counselor/LastFreeQuestionNotice', () => ({ default: () => null }))
vi.mock('@/components/ui/CreditBadge', () => ({ default: () => null }))
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ error: vi.fn() }) }))
vi.mock('@/components/destiny-map/CounselorSidebar', () => ({ default: () => null }))
vi.mock('@/components/counselor/ChatActionModals', () => ({ default: () => null }))
vi.mock('@/components/branding/CounselorLoading', () => ({ default: () => null }))
// A look for the last chat takes its time, as every request does; the page shows a loader meanwhile.
vi.mock('@/lib/counselor/latestSession', () => ({
  fetchLatestSessionId: () =>
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), 20)
    }),
}))
vi.mock('@/app/(main)/components/BirthInfoModal', () => ({
  default: ({ open }: { open: boolean }) => (open ? <div data-testid="birth-window" /> : null),
}))
vi.mock('@/app/destiny-counselor/useCounselorData', () => ({
  useCounselorData: (sp: { q?: string }) => ({
    chartData: null,
    userContext: undefined,
    profileLoading: false,
    parsedParams: {
      name: h.birth ? 'Alex' : undefined,
      birthDate: h.birth ? '1990-05-15' : undefined,
      birthTime: h.birth ? '14:30' : undefined,
      birthTimeUnknown: false,
      gender: 'female',
      lang: 'en',
      initialQuestion: sp.q ?? '',
      birthCityUnknown: false,
    },
  }),
}))

import CounselorPage from '@/app/destiny-counselor/page'
import { crisisMessage } from '@/lib/safety/crisis'
import { HELP_EN, HELP_KO, ORDINARY, stored } from '../../lib/safety/helpFirst.fixtures'

const arriveWith = (question: string) => {
  h.search = new URLSearchParams({ lang: 'en', q: question }).toString()
}
const birthWindow = () => screen.queryByTestId('birth-window')
const answered = (lang: 'en' | 'ko') =>
  (screen.getByRole('log').textContent ?? '').replace(/\s+/g, ' ').includes(crisisMessage(lang))

beforeAll(async () => {
  await import('@/lib/safety/crisis')
})
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  Object.assign(h, {
    search: 'lang=en',
    auth: 'unauthenticated',
    birth: false,
  })
  h.push.mockReset()
  h.replace.mockReset()
  h.showLogin.mockReset()
  h.apiFetch.mockReset()
  h.apiFetch.mockImplementation(async () => new Response('{}', { status: 401 }))
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{"sessions":[]}', { status: 200 }))
  )
})

describe('a question that arrives with the address', () => {
  it.each([
    { who: 'guest without a birthday', auth: 'unauthenticated', birth: false },
    { who: 'guest with a birthday', auth: 'unauthenticated', birth: true },
    { who: 'member without a birthday', auth: 'authenticated', birth: false },
  ] as const)('$who: help, no birthday window, no sign-in, nothing sent', async (person) => {
    h.auth = person.auth
    h.birth = person.birth
    const question = person.birth ? HELP_KO : HELP_EN
    const lang = person.birth ? 'ko' : 'en'
    arriveWith(question)
    const windows: boolean[] = []
    render(<CounselorPage />)
    await waitFor(
      () => {
        windows.push(!!birthWindow())
        expect(screen.getByRole('dialog').getAttribute('lang')).toBe(lang)
      },
      { timeout: 4000 }
    )
    // Not even for a moment before the help.
    expect(windows).not.toContain(true)
    expect(birthWindow()).toBeNull()
    expect(answered(lang)).toBe(true)
    expect(h.showLogin).not.toHaveBeenCalled()
    // Only the warm-up of the chart, which carries no message.
    expect(h.apiFetch.mock.calls.filter(([url]) => url !== '/api/counselor/warm')).toEqual([])
    expect(h.push).not.toHaveBeenCalled()
    expect(stored(question)).toBe(false)
    // The question has left the address. The chat with the help in it stays.
    expect(h.search).toBe('lang=en')
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(answered(lang)).toBe(true)
  })

  it.each(['authenticated', 'unauthenticated'] as const)(
    '%s, no birthday, an ordinary question: the birthday window, as before',
    async (auth) => {
      h.auth = auth
      arriveWith(ORDINARY)
      render(<CounselorPage />)
      expect(await screen.findByTestId('birth-window', {}, { timeout: 4000 })).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).toBeNull()
    }
  )

  it('a text put into the box by the address (?draft=) is checked when it is sent', async () => {
    h.search = new URLSearchParams({ lang: 'en', draft: HELP_EN }).toString()
    render(<CounselorPage />)
    const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
    await waitFor(() => expect(box.value).toBe(HELP_EN))
    expect(screen.queryByRole('dialog')).toBeNull()
    await act(async () => {
      fireEvent.keyDown(box, { key: 'Enter' })
    })
    await screen.findByRole('dialog')
    expect(birthWindow()).toBeNull()
    expect(h.showLogin).not.toHaveBeenCalled()
    expect(answered('en')).toBe(true)
  })
})
