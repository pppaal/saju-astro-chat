/**
 * 운명상담사 — 비로그인 방문자는 진입 즉시 모달에 막히지 않는다(FX-02).
 *
 * 1) 비로그인 + 생년 정보 없음: 진입 시 생년 모달·로그인 모달 둘 다 안 뜨고, 빈 채팅 자리에
 *    안내(무엇을 해 주는지·진행 순서·예시 질문)가 보인다.
 * 2) 로그인 + 생년 정보 없음: 예전처럼 생년 모달을 바로 연다(로그인 사용자 흐름은 그대로).
 * 3) 비로그인이 질문을 보내면: 생년 모달 먼저(로그인 모달 아님) → 저장하면 그 질문을 ?q= 로
 *    실어 이어 보낸다(홈 흐름과 같은 순서).
 * 4) 비로그인 + 생년 정보 있음: 보내면 질문을 저장하고 '질문은 저장해 뒀어요'(counselor) 안내.
 *
 * Chat 은 가짜 — emptyStateExtra 를 그리고, 'send' 버튼으로 onSendBlocked 를 흉내 낸다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({
  search: '',
  auth: 'unauthenticated' as 'authenticated' | 'unauthenticated' | 'loading',
  birth: false,
  push: vi.fn(),
  replace: vi.fn(),
  showLogin: vi.fn(),
  savePendingChat: vi.fn(),
  blocked: [] as boolean[],
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: h.push, replace: h.replace }),
  useSearchParams: () => new URLSearchParams(h.search),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: h.auth }) }))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ t: (_key: string, fallback?: string) => fallback ?? _key }),
}))
vi.mock('@/components/ErrorBoundary', () => ({
  ErrorBoundary: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
vi.mock('@/components/counselor/ChatErrorFallback', () => ({ ChatErrorFallback: () => null }))
vi.mock('@/components/ui/CreditBadge', () => ({ default: () => null }))
vi.mock('@/components/ui/Toast', () => ({ useToast: () => ({ error: vi.fn() }) }))
vi.mock('@/components/destiny-map/CounselorSidebar', () => ({ default: () => null }))
vi.mock('@/components/counselor/ChatActionModals', () => ({ default: () => null }))
vi.mock('@/lib/counselor/useChatActions', () => ({
  useChatActions: () => ({
    chatMenuRef: { current: null },
    chatMenuOpen: false,
    toggleChatMenu: vi.fn(),
    openRenameModal: vi.fn(),
    openDeleteModal: vi.fn(),
    renameModalOpen: false,
    closeRenameModal: vi.fn(),
    handleRenameConfirm: vi.fn(),
    deleteModalOpen: false,
    closeDeleteModal: vi.fn(),
    handleDeleteConfirm: vi.fn(),
  }),
}))
vi.mock('@/contexts/LoginModalContext', () => ({
  useLoginModal: () => ({ showLogin: h.showLogin }),
}))
vi.mock('@/app/destiny-counselor/useCounselorData', () => ({
  useCounselorData: () => ({
    chartData: null,
    userContext: undefined,
    profileLoading: false,
    parsedParams: {
      name: h.birth ? 'Test' : undefined,
      birthDate: h.birth ? '1990-05-15' : undefined,
      birthTime: h.birth ? '14:30' : undefined,
      birthTimeUnknown: false,
      city: h.birth ? 'New York' : undefined,
      gender: 'female',
      lang: 'en',
      initialQuestion: undefined,
      latitude: h.birth ? 40.7 : undefined,
      longitude: h.birth ? -74 : undefined,
      birthCityUnknown: false,
      timeZone: h.birth ? 'America/New_York' : undefined,
    },
  }),
}))
vi.mock('@/components/destiny-map/Chat', () => ({
  default: function ChatStub(props: {
    onSendBlocked?: (text: string) => boolean
    emptyStateExtra?: (api: { fillInput: (t: string) => void }) => React.ReactNode
  }) {
    return (
      <div data-testid="chat">
        {props.emptyStateExtra?.({ fillInput: () => {} })}
        <button
          type="button"
          onClick={() => h.blocked.push(Boolean(props.onSendBlocked?.('Will I move this year?')))}
        >
          send
        </button>
      </div>
    )
  },
}))
vi.mock('@/components/branding/CounselorLoading', () => ({ default: () => null }))
vi.mock('@/app/(main)/components/BirthInfoModal', () => ({
  default: ({
    open,
    onSaved,
    onClose,
  }: {
    open: boolean
    onSaved: (info: Record<string, unknown>) => void
    onClose: () => void
  }) =>
    open ? (
      <div data-testid="birth-modal">
        <button
          type="button"
          onClick={() =>
            onSaved({
              name: 'Alex',
              birthDate: '1990-05-15',
              birthTime: '14:30',
              gender: 'female',
              city: 'New York',
              timeZone: 'America/New_York',
            })
          }
        >
          save-birth
        </button>
        <button type="button" onClick={onClose}>
          close-birth
        </button>
      </div>
    ) : null,
}))
vi.mock('@/lib/counselor/latestSession', () => ({ fetchLatestSessionId: async () => null }))
vi.mock('@/lib/counselor/useCounselorNewChat', () => ({
  useCounselorNewChat: () => (afterReset: () => void) => afterReset(),
}))
vi.mock('@/lib/chat/pendingChat', () => ({
  loadPendingChat: () => null,
  savePendingChat: (...a: unknown[]) => h.savePendingChat(...a),
}))
vi.mock('@/components/ui/AppHeader', () => ({
  AppHeader: () => <header />,
  AppHeaderIconButton: () => null,
}))
vi.mock('@/hooks/useBodyScrollLock', () => ({ useBodyScrollLock: () => {} }))

import CounselorPage from '@/app/destiny-counselor/page'

beforeEach(() => {
  h.search = 'lang=en'
  h.auth = 'unauthenticated'
  h.birth = false
  h.push.mockReset()
  h.replace.mockReset()
  h.showLogin.mockReset()
  h.savePendingChat.mockReset()
  h.blocked = []
})

describe('destiny counselor — guests see the page before any sign-in prompt', () => {
  it('guest without birth info: no modal on load, the intro explains the product', async () => {
    render(<CounselorPage />)
    await screen.findByTestId('chat')
    expect(screen.queryByTestId('birth-modal')).not.toBeInTheDocument()
    expect(h.showLogin).not.toHaveBeenCalled()
    expect(screen.getByTestId('counselor-guest-intro')).toBeInTheDocument()
    expect(screen.getByText('Sign up free to get your answer')).toBeInTheDocument()
  })

  it('signed-in user without birth info still gets the birth form right away', async () => {
    h.auth = 'authenticated'
    render(<CounselorPage />)
    expect(await screen.findByTestId('birth-modal')).toBeInTheDocument()
    expect(screen.queryByTestId('counselor-guest-intro')).not.toBeInTheDocument()
  })

  it('while sign-in status is still loading, the birth form waits', async () => {
    h.auth = 'loading'
    render(<CounselorPage />)
    await screen.findByTestId('chat')
    expect(screen.queryByTestId('birth-modal')).not.toBeInTheDocument()
  })

  it('guest send without birth info: birth form first, then the question carries over as ?q=', async () => {
    render(<CounselorPage />)
    fireEvent.click(await screen.findByText('send'))
    expect(h.blocked).toEqual([true])
    expect(screen.getByTestId('birth-modal')).toBeInTheDocument()
    // 로그인은 아직 묻지 않는다 — 생년 정보 → (이어 보낸 질문에서) 가입 안내 순서.
    expect(h.showLogin).not.toHaveBeenCalled()
    expect(h.savePendingChat).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText('save-birth'))
    await waitFor(() => expect(h.push).toHaveBeenCalledTimes(1))
    const url = new URL(String(h.push.mock.calls[0][0]), 'https://x.test')
    expect(url.pathname).toBe('/destiny-counselor')
    expect(url.searchParams.get('q')).toBe('Will I move this year?')
    expect(url.searchParams.get('birthDate')).toBe('1990-05-15')
  })

  it('closing the birth form drops the held question (no surprise send later)', async () => {
    render(<CounselorPage />)
    fireEvent.click(await screen.findByText('send'))
    fireEvent.click(screen.getByText('close-birth'))
    expect(screen.queryByTestId('birth-modal')).not.toBeInTheDocument()
    // '내 정보 수정' 같은 다른 경로로 저장해도 질문이 실리지 않는다.
    fireEvent.click(screen.getByText('send'))
    fireEvent.click(screen.getByText('close-birth'))
    expect(h.push).not.toHaveBeenCalled()
  })

  it('guest send with birth info: saves the question and shows the "question saved" sign-up prompt', async () => {
    h.birth = true
    h.search = 'birthDate=1990-05-15&birthTime=14:30&lang=en'
    render(<CounselorPage />)
    fireEvent.click(await screen.findByText('send'))
    expect(h.blocked).toEqual([true])
    expect(h.savePendingChat).toHaveBeenCalledWith(
      'destiny',
      expect.objectContaining({
        messages: [expect.objectContaining({ role: 'user', content: 'Will I move this year?' })],
      })
    )
    expect(h.showLogin).toHaveBeenCalledWith(undefined, 'counselor')
  })

  it('signed-in user with birth info sends normally', async () => {
    h.auth = 'authenticated'
    h.birth = true
    h.search = 'birthDate=1990-05-15&birthTime=14:30&lang=en'
    render(<CounselorPage />)
    fireEvent.click(await screen.findByText('send'))
    expect(h.blocked).toEqual([false])
    expect(h.showLogin).not.toHaveBeenCalled()
  })
})
