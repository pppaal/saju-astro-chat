/**
 * 궁합 상담사 화면 — 누구에게 무엇을 먼저 보여 주는지(FX-02), 두 사람과 지난 대화를 바꾸는 길.
 *
 * 1) 비로그인 맨몸 진입: 두 사람 정보 창을 자동으로 열지 않고, 안내 + 'Add the two of you'.
 * 2) 로그인 맨몸 진입: 그 창을 바로 연다. 누구나 닫을 수 있다.
 * 3) 비로그인이 두 사람 없이 보내면: 창이 열리고, 두 사람을 넣으면 그 질문을 이어 보낸다 — 그 전송이
 *    훅의 beforeSend 에서 '질문은 저장해 뒀어요' 가입 안내로 이어진다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import type { PersonData } from '@/app/compatibility/counselor/types'

const h = vi.hoisted(() => ({
  auth: 'unauthenticated' as 'authenticated' | 'unauthenticated' | 'loading',
  replace: vi.fn(),
  sendMessage: vi.fn(async () => {}),
  setInput: vi.fn(),
  setMessages: vi.fn(),
  setError: null as null | ((text: string | null) => void),
  onNeedPair: null as null | ((text: string) => void),
  onSignInUnknown: null as null | (() => void),
  apiFetch: vi.fn(),
  toast: vi.fn(),
  resetChat: vi.fn(),
  pairs: [] as unknown[],
}))

// 훅 반환값은 렌더마다 같은 참조여야 한다 — 페이지 effect 가 [searchParams] 등에 걸려 있어
// 매번 새 객체를 주면 effect → setState → 렌더가 끝없이 돈다(메모리 초과).
const stable = vi.hoisted(() => ({
  searchParams: new URLSearchParams(''),
  i18n: { locale: 'en', t: (_k: string, f?: string) => f ?? _k },
  chat: {} as Record<string, unknown>,
}))
vi.mock('next/navigation', () => {
  const router = { push: vi.fn(), replace: h.replace }
  return { useRouter: () => router, useSearchParams: () => stable.searchParams }
})
vi.mock('next-auth/react', () => {
  const byStatus = {
    authenticated: { status: 'authenticated' },
    unauthenticated: { status: 'unauthenticated' },
    loading: { status: 'loading' },
  }
  return { useSession: () => byStatus[h.auth] }
})
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => stable.i18n }))
vi.mock('@/components/ui/Toast', async (original) => {
  const v = { error: h.toast }
  return {
    ...(await original<typeof import('@/components/ui/Toast')>()),
    useToast: () => v,
  }
})
vi.mock('@/hooks/useClarifierCard', () => {
  const v = { reset: vi.fn(), modalProps: {}, buttonProps: {}, buttonLabel: '' }
  return { useClarifierCard: () => v }
})
vi.mock('@/components/destiny-map/hooks/useFileUpload', () => {
  const v = {
    cvText: '',
    cvName: '',
    parsingPdf: false,
    handleFileUpload: vi.fn(),
    clearFile: vi.fn(),
  }
  return { useFileUpload: () => v }
})
vi.mock('@/app/compatibility/lib', () => ({
  pushRecentPair: vi.fn(),
  getRecentPairs: () => h.pairs,
}))
vi.mock('@/lib/api', () => ({ apiFetch: h.apiFetch }))
vi.mock('@/lib/counselor/latestSession', () => ({ fetchLatestSessionId: async () => null }))
vi.mock('@/lib/counselor/useCounselorNewChat', () => {
  const v = (afterReset: () => void) => {
    h.resetChat()
    afterReset()
  }
  return { useCounselorNewChat: () => v }
})
vi.mock('@/lib/chat/pendingChat', () => ({ loadPendingChat: () => null }))
vi.mock('@/app/compatibility/counselor/useCompatCounselorChat', () => ({
  useCompatCounselorChat: (args: {
    onNeedPair?: (t: string) => void
    onSignInUnknown?: () => void
    setError: (t: string | null) => void
  }) => {
    h.onNeedPair = args.onNeedPair ?? null
    h.onSignInUnknown = args.onSignInUnknown ?? null
    h.setError = args.setError
    return stable.chat
  },
}))
vi.mock('@/components/counselor/LastFreeQuestionNotice', () => ({ default: () => null }))
vi.mock('@/app/compatibility/counselor/CompatCounselorModals', () => ({
  CompatCounselorModals: () => null,
}))
vi.mock('@/components/counselor/chat/ChatMenu', () => ({
  ChatMenu: ({
    open,
    active,
    onNewChat,
    onDeleteActive,
    onError,
  }: {
    open: boolean
    active?: { id: string; title?: string | null } | null
    onNewChat: () => void
    onDeleteActive: () => void
    onError: (error: { kind: 'rename' | 'delete'; status?: number }) => void
  }) => (
    <div data-testid="menu" data-open={open} data-active={active?.id ?? ''}>
      <button type="button" onClick={onNewChat}>
        new-chat
      </button>
      <button type="button" onClick={onDeleteActive}>
        delete-chat
      </button>
      <button type="button" onClick={() => onError({ kind: 'delete', status: 401 })}>
        fail-to-delete
      </button>
    </div>
  ),
}))

const ALEX: PersonData = {
  name: 'Alex',
  date: '1990-05-15',
  time: '14:30',
  timeUnknown: false,
  city: 'New York',
  timeZone: 'America/New_York',
  gender: 'F',
}
const SAM: PersonData = {
  name: 'Sam',
  date: '1988-11-02',
  time: '00:00',
  timeUnknown: true,
  city: 'Los Angeles',
  timeZone: 'America/Los_Angeles',
  gender: 'M',
  relation: 'spouse',
}

vi.mock('@/components/counselor/chat/PairWindow', () => ({
  default: ({
    start,
    restarts,
    onSubmit,
    onClose,
  }: {
    start?: PersonData[]
    restarts: boolean
    onSubmit: (people: PersonData[]) => void
    onClose: () => void
  }) => (
    <div
      data-testid="pair-window"
      data-start={(start ?? []).map((one) => one.name).join()}
      data-restarts={restarts}
    >
      <button type="button" onClick={() => onSubmit([ALEX, SAM])}>
        submit-pair
      </button>
      <button type="button" onClick={onClose}>
        close-window
      </button>
    </div>
  ),
}))

import CompatibilityCounselorPage from '@/app/compatibility/counselor/page'

const two = () => new URLSearchParams(`persons=${encodeURIComponent(JSON.stringify([ALEX, SAM]))}`)
const box = () => screen.findByRole('textbox', { name: 'Ask your question' })
const thread = () => screen.getByRole('log', { name: 'Chat messages' })
const addTwo = () => within(thread()).getByRole('button', { name: 'Add the two of you' })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  h.auth = 'unauthenticated'
  h.pairs = []
  h.replace.mockReset()
  h.sendMessage.mockClear()
  h.setInput.mockReset()
  h.setMessages.mockReset()
  h.apiFetch.mockReset()
  h.toast.mockReset()
  h.resetChat.mockReset()
  stable.searchParams = new URLSearchParams('')
  stable.chat = {
    messages: [],
    setMessages: h.setMessages,
    input: '',
    setInput: h.setInput,
    loading: false,
    followUpQuestions: [],
    sendMessage: h.sendMessage,
    retryLastAnswer: vi.fn(),
    queueResumeText: vi.fn(),
    help: { lang: null, open: false, ask: vi.fn(), close: vi.fn(), focusToken: undefined },
  }
  window.localStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 500 }))
  )
})
afterEach(() => vi.unstubAllGlobals())

describe('compatibility counselor — guests see the page before any form or sign-in', () => {
  it('guest bare entry: no form on load; an intro with an "Add the two of you" button', async () => {
    render(<CompatibilityCounselorPage />)
    await box()
    expect(await screen.findByTestId('counselor-guest-intro')).toBeInTheDocument()
    expect(screen.queryByTestId('pair-window')).not.toBeInTheDocument()
    fireEvent.click(addTwo())
    expect(await screen.findByTestId('pair-window')).toBeInTheDocument()
    press('close-window')
    expect(screen.queryByTestId('pair-window')).not.toBeInTheDocument()
  })

  it('example questions fill the box (no auto-send)', async () => {
    render(<CompatibilityCounselorPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'How can we argue less?' }))
    expect(h.setInput).toHaveBeenCalledWith('How can we argue less?')
    expect(h.sendMessage).not.toHaveBeenCalled()
  })

  it('signed-in bare entry opens the form right away, and it can be closed', async () => {
    h.auth = 'authenticated'
    render(<CompatibilityCounselorPage />)
    expect(await screen.findByTestId('pair-window')).toBeInTheDocument()
    expect(screen.queryByTestId('counselor-guest-intro')).not.toBeInTheDocument()
    press('close-window')
    expect(screen.queryByTestId('pair-window')).not.toBeInTheDocument()
    expect(addTwo()).toBeInTheDocument()
  })

  it('while the sign-in status is loading, the form waits', async () => {
    h.auth = 'loading'
    render(<CompatibilityCounselorPage />)
    await box()
    await waitFor(() => expect(addTwo()).toBeInTheDocument())
    expect(screen.queryByTestId('pair-window')).not.toBeInTheDocument()
  })

  it.each(['authenticated', 'unauthenticated'] as const)(
    'Send before the sign-in status is known: the question goes out once it is (%s)',
    async (known) => {
      h.auth = 'loading'
      stable.searchParams = two()
      stable.chat = { ...stable.chat, input: 'Where do we clash?' }
      const { rerender } = render(<CompatibilityCounselorPage />)
      await screen.findByRole('button', { name: 'Alex and Sam' })
      act(() => h.onSignInUnknown?.())
      expect(screen.getByRole('button', { name: 'Writing' })).toBeInTheDocument()
      expect(h.sendMessage).not.toHaveBeenCalled()

      h.auth = known
      rerender(<CompatibilityCounselorPage />)
      await waitFor(() => expect(h.sendMessage).toHaveBeenCalledTimes(1))
      expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument()
    }
  )

  it('guest send without a pair: the form first, then the held question is sent once', async () => {
    render(<CompatibilityCounselorPage />)
    await screen.findByTestId('counselor-guest-intro')
    act(() => h.onNeedPair?.('Where do we clash?'))
    expect(await screen.findByTestId('pair-window')).toBeInTheDocument()
    expect(h.sendMessage).not.toHaveBeenCalled()

    press('submit-pair')
    await waitFor(() => expect(h.sendMessage).toHaveBeenCalledWith('Where do we clash?'))
    expect(h.sendMessage).toHaveBeenCalledTimes(1)
  })

  it('closing the form drops the held question', async () => {
    render(<CompatibilityCounselorPage />)
    await screen.findByTestId('counselor-guest-intro')
    act(() => h.onNeedPair?.('Where do we clash?'))
    await screen.findByTestId('pair-window')
    press('close-window')
    fireEvent.click(addTwo())
    await screen.findByTestId('pair-window')
    press('submit-pair')
    await waitFor(() => expect(h.replace).toHaveBeenCalled())
    expect(h.sendMessage).not.toHaveBeenCalled()
  })

  // FX-03 — 인앱 브라우저에서 옮겨 올 때 실어 온 질문(?draft=)은 입력창에만 채운다(자동 전송 없음).
  it('?draft= fills the box once, is removed from the URL, and does not auto-send', async () => {
    const q = 'Where do we fit, and where do we clash?'
    stable.searchParams = new URLSearchParams(`draft=${encodeURIComponent(q)}`)
    window.history.replaceState(null, '', `/compatibility/counselor?draft=${encodeURIComponent(q)}`)
    try {
      render(<CompatibilityCounselorPage />)
      await waitFor(() => expect(h.setInput).toHaveBeenCalledWith(q))
      expect(h.setInput).toHaveBeenCalledTimes(1)
      expect(h.replace).toHaveBeenCalledWith('/compatibility/counselor', { scroll: false })
      expect(h.sendMessage).not.toHaveBeenCalled()
    } finally {
      window.history.replaceState(null, '', '/')
    }
  })
})

describe('compatibility counselor — the two people of the chat', () => {
  it('are named under the title, and one tap shows what we know about them', async () => {
    stable.searchParams = two()
    render(<CompatibilityCounselorPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Alex and Sam' }))
    const sheet = within(await screen.findByRole('dialog', { name: 'The two people in this chat' }))
    expect(sheet.getByText('May 15, 1990')).toBeInTheDocument()
    expect(sheet.getByText('2:30 PM')).toBeInTheDocument()
    expect(sheet.getByText('Not known (we count from noon)')).toBeInTheDocument()
    expect(sheet.getByText('Spouse')).toBeInTheDocument()

    fireEvent.click(sheet.getByRole('button', { name: 'Correct this' }))
    expect((await screen.findByTestId('pair-window')).dataset.start).toBe('Alex,Sam')
  })

  it('corrected: the chat before belonged to the old details, so a new one begins', async () => {
    stable.searchParams = two()
    stable.chat = { ...stable.chat, messages: [{ role: 'user', content: 'Do we fit?' }] }
    render(<CompatibilityCounselorPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Alex and Sam' }))
    press('Pick someone else')
    const form = await screen.findByTestId('pair-window')
    expect(form.dataset.start).toBe('')
    expect(form.dataset.restarts).toBe('true')
    press('submit-pair')
    expect(h.setMessages).toHaveBeenCalledWith([])
    expect(h.replace.mock.calls[0][0]).toMatch(/^\/compatibility\/counselor\?persons=/)
  })

  it('another pair from before is one tap away; the present one is not offered', async () => {
    const recent = (a: PersonData, b: PersonData) => ({
      persons: [a, b].map(({ city, latitude, longitude, ...one }) => ({
        ...one,
        cityQuery: city,
        lat: latitude ?? null,
        lon: longitude ?? null,
      })),
      updatedAt: 1,
    })
    const robin = { ...SAM, name: 'Robin', date: '1992-01-09', gender: undefined }
    h.pairs = [recent(ALEX, SAM), recent(ALEX, robin)]
    stable.searchParams = two()
    render(<CompatibilityCounselorPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Alex and Sam' }))
    const sheet = within(await screen.findByRole('dialog', { name: 'The two people in this chat' }))
    expect(sheet.queryByRole('button', { name: 'Alex and Sam' })).not.toBeInTheDocument()
    fireEvent.click(sheet.getByRole('button', { name: 'Alex and Robin' }))
    expect(h.setMessages).toHaveBeenCalledWith([])
    const [, query] = String(h.replace.mock.calls[0][0]).split('?')
    const [first, second] = JSON.parse(new URLSearchParams(query).get('persons') ?? '')
    expect(first).toMatchObject({ name: 'Alex', time: '14:30', timeUnknown: false, gender: 'F' })
    expect(second).toMatchObject({ name: 'Robin', timeUnknown: true, city: 'Los Angeles' })
    // Nobody said it, so nobody is told it.
    expect(second).not.toHaveProperty('gender')
  })

  it('without them there is nothing for the cards and the chart to work with', async () => {
    render(<CompatibilityCounselorPage />)
    await screen.findByTestId('counselor-guest-intro')
    press('Tools')
    const tools = within(screen.getByRole('dialog', { name: 'Tools' }))
    expect(tools.getByRole('button', { name: /^Couple chart/ })).toBeDisabled()
    expect(tools.getByRole('button', { name: /^Ask the cards/ })).toBeDisabled()
    expect(tools.getAllByText('Add the two of you first')).toHaveLength(2)
  })
})

describe('compatibility counselor — earlier chats', () => {
  const session = (id: string) => ({
    ok: true,
    json: async () => ({
      session: {
        id,
        title: 'Moving in together',
        messages: [{ role: 'user', content: 'Should we?' }],
        meta: { persons: [ALEX, SAM] },
      },
    }),
  })

  it('one picked from the menu says that it is on its way, then takes its place', async () => {
    h.auth = 'authenticated'
    stable.searchParams = two()
    const { rerender } = render(<CompatibilityCounselorPage />)
    await screen.findByRole('button', { name: 'Alex and Sam' })

    let answer: (value: unknown) => void = () => {}
    h.apiFetch.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    stable.searchParams = new URLSearchParams('session=s2')
    rerender(<CompatibilityCounselorPage />)
    expect(await screen.findByText('Opening your chat')).toBeInTheDocument()

    await act(async () => answer(session('s2')))
    expect(screen.queryByText('Opening your chat')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Moving in together')
    expect(screen.getByTestId('menu').dataset.active).toBe('s2')
  })

  it('a deleted one leaves the address too, and the two people stay', async () => {
    h.auth = 'authenticated'
    const deleted = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'))
    h.apiFetch.mockResolvedValue(session('s2'))
    stable.searchParams = new URLSearchParams('session=s2')
    render(<CompatibilityCounselorPage />)
    await screen.findByRole('button', { name: 'Alex and Sam' })
    press('delete-chat')
    const ask = within(await screen.findByRole('dialog'))
    fireEvent.click(ask.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(h.replace).toHaveBeenCalledTimes(1))
    expect(deleted.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(1)
    deleted.mockRestore()
    const [path, query] = String(h.replace.mock.calls[0][0]).split('?')
    expect(path).toBe('/compatibility/counselor')
    const left = new URLSearchParams(query)
    expect([...left.keys()]).toEqual(['persons'])
    expect(JSON.parse(left.get('persons') ?? '')).toMatchObject([{ name: 'Alex' }, { name: 'Sam' }])
  })

  it('one that cannot be opened leaves everything as it is, and says so', async () => {
    h.auth = 'authenticated'
    stable.searchParams = two()
    const { rerender } = render(<CompatibilityCounselorPage />)
    await screen.findByRole('button', { name: 'Alex and Sam' })

    h.apiFetch.mockResolvedValue({ ok: false, status: 404 })
    stable.searchParams = new URLSearchParams('session=gone')
    rerender(<CompatibilityCounselorPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t open this chat.')
    expect(screen.getByRole('button', { name: 'Alex and Sam' })).toBeInTheDocument()
    expect(screen.queryByTestId('pair-window')).not.toBeInTheDocument()
  })

  it('one named in the address that cannot be opened is not passed over in silence', async () => {
    h.apiFetch.mockResolvedValue({ ok: false, status: 404 })
    stable.searchParams = new URLSearchParams('session=gone')
    render(<CompatibilityCounselorPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t open this chat.')
  })

  it('a new chat asks for two people again, but not while an answer is being written', async () => {
    stable.searchParams = two()
    stable.chat = { ...stable.chat, loading: true }
    const { rerender } = render(<CompatibilityCounselorPage />)
    await screen.findByRole('button', { name: 'Alex and Sam' })
    press('new-chat')
    expect(h.resetChat).not.toHaveBeenCalled()

    stable.chat = { ...stable.chat, loading: false }
    rerender(<CompatibilityCounselorPage />)
    press('new-chat')
    expect(h.resetChat).toHaveBeenCalledTimes(1)
    expect((await screen.findByTestId('pair-window')).dataset.start).toBe('')
    expect(screen.queryByRole('button', { name: 'Alex and Sam' })).not.toBeInTheDocument()
  })

  it('says when one could not be deleted', async () => {
    render(<CompatibilityCounselorPage />)
    await screen.findByTestId('counselor-guest-intro')
    press('fail-to-delete')
    expect(h.toast).toHaveBeenCalledWith(
      'We couldn’t delete this chat. Please try again. Please sign in again.'
    )
  })
})
