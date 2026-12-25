/**
 * "New chat" out of an earlier chat (?session=) must stay a new chat.
 *
 * The address changes a moment later than the screen, and a bare address used to mean "open the last
 * chat": either way the chat that was just left came back. Chat and the menu are stand-ins here; the
 * page and useCounselorNewChat are the real ones.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

const h = vi.hoisted(() => ({
  search: 'session=s1',
  replace: vi.fn(),
  push: vi.fn(),
  latest: vi.fn(async () => 's1'),
  onDeleted: undefined as (() => void) | undefined,
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: h.push, replace: h.replace }),
  useSearchParams: () => new URLSearchParams(h.search),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated' }) }))
vi.mock('@/components/ui/Toast', async (original) => ({
  ...(await original<typeof import('@/components/ui/Toast')>()),
  useToast: () => ({ error: vi.fn() }),
}))
vi.mock('@/contexts/LoginModalContext', () => ({ useLoginModal: () => ({ showLogin: vi.fn() }) }))
vi.mock('@/app/destiny-counselor/useCounselorData', () => ({
  useCounselorData: () => ({
    chartData: null,
    userContext: undefined,
    profileLoading: false,
    ownBirth: {},
    forgetBirth: vi.fn(),
    parsedParams: {
      name: 'Test',
      birthDate: '1990-05-15',
      birthTime: '14:30',
      birthTimeUnknown: false,
      gender: 'female',
      lang: 'en',
    },
  }),
}))
vi.mock('@/lib/counselor/latestSession', () => ({ fetchLatestSessionId: h.latest }))
vi.mock('@/lib/counselor/useChatActions', () => ({
  useChatActions: ({ onDeleted }: { onDeleted: () => void }) => {
    h.onDeleted = onDeleted
    return { renameModalOpen: false, deleteModalOpen: false }
  },
}))
vi.mock('@/components/counselor/ChatActionModals', () => ({ default: () => null }))
vi.mock('@/components/counselor/chat/ChatMenu', () => ({
  ChatMenu: ({ onNewChat }: { onNewChat: () => void }) => (
    <button type="button" onClick={onNewChat}>
      New chat
    </button>
  ),
}))
vi.mock('@/components/destiny-map/Chat', () => ({
  default: ({ initialSessionId }: { initialSessionId?: string }) => (
    <p>opens {initialSessionId ?? 'nothing'}</p>
  ),
}))

import CounselorPage from '@/app/destiny-counselor/page'

const goTo = async (search: string, again: (ui: React.ReactElement) => void) => {
  h.search = search
  await act(async () => again(<CounselorPage />))
}

beforeEach(() => {
  h.search = 'session=s1'
  h.replace.mockReset()
  h.latest.mockClear()
  window.localStorage.clear()
})

describe('destiny counselor: a new chat out of an earlier one', () => {
  it('stays empty before and after the address has changed', async () => {
    const { rerender } = render(<CounselorPage />)
    expect(await screen.findByText('opens s1')).toBeInTheDocument()

    fireEvent.click(screen.getByText('New chat'))
    // The address still says ?session=s1.
    expect(screen.getByText('opens nothing')).toBeInTheDocument()
    expect(h.replace).toHaveBeenCalledWith('/destiny-counselor')

    await goTo('', rerender)
    expect(screen.getByText('opens nothing')).toBeInTheDocument()
    // "Open the last chat" is for somebody who comes to the page, not for somebody who asked for a new one.
    expect(h.latest).not.toHaveBeenCalled()
  })

  it('opens the same earlier chat again when it is picked from the menu', async () => {
    const { rerender } = render(<CounselorPage />)
    fireEvent.click(await screen.findByText('New chat'))
    await goTo('', rerender)
    await goTo('session=s1', rerender)
    expect(screen.getByText('opens s1')).toBeInTheDocument()
  })

  it('does not ask for a chat that was just deleted', async () => {
    const { rerender } = render(<CounselorPage />)
    expect(await screen.findByText('opens s1')).toBeInTheDocument()
    act(() => h.onDeleted?.())
    expect(screen.getByText('opens nothing')).toBeInTheDocument()
    await goTo('', rerender)
    expect(screen.getByText('opens nothing')).toBeInTheDocument()
    expect(h.latest).not.toHaveBeenCalled()
  })
})
