/**
 * 운명상담사 페이지 — 고른 데이터 소스가 Chat 재마운트를 넘어 유지된다.
 *
 * 1) 새 채팅(chatResetKey 증가로 Chat 재마운트)은 마지막으로 고른 범위로 시작한다.
 * 2) URL 의 saju/astro 는 첫 마운트의 초기값으로만 쓴다 — 메뉴의 과거 채팅 링크(?session=<id>)가
 *    saju=0 을 떨어뜨려도 페이지 값이 '둘 다'로 몰래 바뀌지 않는다(예전엔 고른 것은 그대로인데
 *    다음 새 채팅이 둘 다로 시작했다).
 * 3) 사람 전환(내 정보 수정) URL 에도 고른 범위를 싣는다.
 * 4) 바꾼 채팅 이름은 다음 질문 뒤에도 남는다.
 *
 * Chat 은 가짜 — 마운트 때 받은 initialSources 를 그대로 보여 주고, 선택(onSourcesChange)을 흉내 낸다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'

const h = vi.hoisted(() => ({
  search: '',
  push: vi.fn(),
  replace: vi.fn(),
  mounts: 0,
  onRenamed: undefined as undefined | ((title: string) => void),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: h.push, replace: h.replace }),
  useSearchParams: () => new URLSearchParams(h.search),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated' }) }))
vi.mock('@/components/ErrorBoundary', () => ({
  ErrorBoundary: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
vi.mock('@/components/counselor/ChatErrorFallback', () => ({ ChatErrorFallback: () => null }))
vi.mock('@/components/ui/Toast', async (original) => ({
  ...(await original<typeof import('@/components/ui/Toast')>()),
  useToast: () => ({ error: vi.fn() }),
}))
vi.mock('@/components/counselor/chat/ChatMenu', () => ({
  ChatMenu: ({ onNewChat }: { onNewChat: () => void }) => (
    <button type="button" onClick={onNewChat}>
      new-chat
    </button>
  ),
}))
vi.mock('@/components/counselor/ChatActionModals', () => ({ default: () => null }))
vi.mock('@/lib/counselor/useChatActions', () => ({
  useChatActions: ({ onRenamed }: { onRenamed: (title: string) => void }) => {
    h.onRenamed = onRenamed
    return {
      openRenameModal: vi.fn(),
      openDeleteModal: vi.fn(),
      renameModalOpen: false,
      closeRenameModal: vi.fn(),
      handleRenameConfirm: vi.fn(),
      deleteModalOpen: false,
      closeDeleteModal: vi.fn(),
      handleDeleteConfirm: vi.fn(),
    }
  },
}))
vi.mock('@/contexts/LoginModalContext', () => ({ useLoginModal: () => ({ showLogin: vi.fn() }) }))
vi.mock('@/app/destiny-counselor/useCounselorData', () => ({
  useCounselorData: () => ({
    chartData: null,
    userContext: undefined,
    profileLoading: false,
    parsedParams: {
      name: 'Test',
      birthDate: '1990-05-15',
      birthTime: '08:30',
      birthTimeUnknown: false,
      city: 'Testville',
      gender: 'male',
      lang: 'en',
      initialQuestion: undefined,
      latitude: 40,
      longitude: -74,
      birthCityUnknown: false,
      timeZone: 'America/New_York',
    },
  }),
}))
vi.mock('@/components/destiny-map/Chat', async () => {
  const React = await import('react')
  return {
    default: function ChatStub(props: {
      initialSources?: { saju: boolean; astro: boolean }
      initialSessionId?: string
      onSourcesChange?: (s: { saju: boolean; astro: boolean }) => void
      onSessionChange?: (now: { sessionId: string; title: string | null }) => void
    }) {
      // 진짜 Chat 처럼 initialSources 는 마운트 때만 읽는다.
      const [mountSources] = React.useState(props.initialSources)
      const [mountId] = React.useState(() => ++h.mounts)
      return (
        <div
          data-testid="chat"
          data-mount={String(mountId)}
          data-sources={JSON.stringify(mountSources ?? null)}
          data-session={props.initialSessionId ?? ''}
        >
          <button
            type="button"
            onClick={() => props.onSourcesChange?.({ saju: true, astro: false })}
          >
            pick-saju-only
          </button>
          <button
            type="button"
            onClick={() => props.onSessionChange?.({ sessionId: 'chat-1', title: 'First words' })}
          >
            ask
          </button>
        </div>
      )
    },
  }
})
vi.mock('@/components/counselor/chat/BirthWindow', () => ({
  savedPeopleReady: async () => {},
  default: ({ onSaved }: { onSaved: (info: Record<string, unknown>) => void }) => (
    <button
      type="button"
      onClick={() =>
        onSaved({ name: 'Other', birthDate: '1988-02-03', birthTime: '10:00', gender: 'female' })
      }
    >
      save-birth
    </button>
  ),
}))
vi.mock('@/lib/counselor/latestSession', () => ({ fetchLatestSessionId: async () => null }))
vi.mock('@/lib/counselor/useCounselorNewChat', () => ({
  useCounselorNewChat: () => (afterReset: () => void) => afterReset(),
}))
vi.mock('@/lib/chat/pendingChat', () => ({
  loadPendingChat: () => null,
  savePendingChat: vi.fn(),
}))

import CounselorPage from '@/app/destiny-counselor/page'

const BIRTH_QS = 'birthDate=1990-05-15&birthTime=08:30&lang=en'
const chat = () => screen.getByTestId('chat')
const chatSources = () => JSON.parse(chat().getAttribute('data-sources') ?? 'null')

beforeEach(() => {
  h.push.mockReset()
  h.replace.mockReset()
  h.mounts = 0
})

describe('destiny counselor page — the source choice sticks', () => {
  it('starts from the URL, then a new chat remounts Chat with the chip choice', () => {
    h.search = `${BIRTH_QS}&saju=0`
    render(<CounselorPage />)
    expect(chatSources()).toEqual({ saju: false, astro: true })
    const firstMount = chat().getAttribute('data-mount')

    fireEvent.click(screen.getByText('pick-saju-only'))
    fireEvent.click(screen.getByText('new-chat'))

    expect(chat().getAttribute('data-mount')).not.toBe(firstMount)
    expect(chatSources()).toEqual({ saju: true, astro: false })
  })

  it('a past-chat link that drops saju=0 does not flip the page back to both', () => {
    h.search = `${BIRTH_QS}&saju=0`
    const { rerender } = render(<CounselorPage />)
    expect(chatSources()).toEqual({ saju: false, astro: true })

    // 사이드바의 과거 채팅 링크 — saju=0 이 빠진 URL.
    h.search = 'session=sess-old'
    act(() => rerender(<CounselorPage />))
    expect(chat().getAttribute('data-session')).toBe('sess-old')

    // 다음 새 채팅도 여전히 점성만으로 시작한다(칩과 페이지 값이 어긋나지 않음).
    fireEvent.click(screen.getByText('new-chat'))
    expect(chatSources()).toEqual({ saju: false, astro: true })
  })

  it('switching the person carries the chosen sources in the new URL', async () => {
    h.search = BIRTH_QS
    render(<CounselorPage />)
    fireEvent.click(screen.getByText('pick-saju-only'))
    fireEvent.click(screen.getByRole('button', { name: 'Test, born May 15, 1990' }))
    // 시트가 열릴 때 창을 미리 받는다 — 가짜 모듈은 같은 순간에 두 번 부르면 두 번째가 끝나지 않는다.
    await act(async () => {})
    fireEvent.click(screen.getByRole('button', { name: 'Ask about someone else' }))
    fireEvent.click(await screen.findByText('save-birth'))
    expect(h.push).toHaveBeenCalledTimes(1)
    const href = String(h.push.mock.calls[0][0])
    expect(href).toContain('astro=0')
    expect(href).not.toContain('saju=0')
    // 정보가 바뀌면 새 대화 — 다시 마운트된 Chat 도 고른 범위로 시작한다.
    expect(chatSources()).toEqual({ saju: true, astro: false })
  })
})

describe('destiny counselor page — the name of a chat', () => {
  it('starts as the first question and keeps the new name after the next one', () => {
    h.search = BIRTH_QS
    render(<CounselorPage />)
    const title = () => screen.getByRole('heading', { level: 1 }).textContent
    expect(title()).toBe('Destiny Counselor')
    fireEvent.click(screen.getByText('ask'))
    expect(title()).toBe('First words')

    act(() => h.onRenamed?.('Moving to Denver'))
    expect(title()).toBe('Moving to Denver')
    fireEvent.click(screen.getByText('ask'))
    expect(title()).toBe('Moving to Denver')
  })
})
