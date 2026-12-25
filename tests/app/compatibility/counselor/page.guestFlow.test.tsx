/**
 * 궁합 상담사 — 비로그인 방문자는 진입 즉시 picker·로그인 모달에 막히지 않는다(FX-02).
 *
 * 1) 비로그인 맨몸 진입: picker 를 자동으로 열지 않고, 빈 채팅 자리에 안내 + '두 사람 정보 넣기'.
 * 2) 로그인 맨몸 진입: 예전처럼 picker 를 바로 연다(닫기 버튼 없음).
 * 3) 비로그인이 두 사람 없이 보내면: picker 가 열리고(닫을 수 있음), 두 사람을 넣으면 그 질문을
 *    이어 보낸다 — 그 전송이 훅의 beforeSend 에서 '질문은 저장해 뒀어요' 가입 안내로 이어진다.
 * 4) 최근 본 두 사람으로 바꿀 때 성별을 모르는 사람은 모르는 채로 넘긴다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({
  auth: 'unauthenticated' as 'authenticated' | 'unauthenticated' | 'loading',
  replace: vi.fn(),
  push: vi.fn(),
  sendMessage: vi.fn(async () => {}),
  setInput: vi.fn(),
  onNeedPair: null as null | ((text: string) => void),
  onSwitchPair: null as null | ((pair: { persons: unknown[] }) => void),
}))

// 훅 반환값은 렌더마다 같은 참조여야 한다 — 페이지 effect 가 [searchParams] 등에 걸려 있어
// 매번 새 객체를 주면 effect → setState → 렌더가 끝없이 돈다(메모리 초과).
const stable = vi.hoisted(() => ({
  searchParams: new URLSearchParams(''),
  i18n: { locale: 'en', t: (_k: string, f?: string) => f ?? _k },
}))
vi.mock('next/navigation', () => {
  const router = { push: h.push, replace: h.replace }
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
vi.mock('@/components/ui/CreditBadge', () => ({ default: () => null }))
vi.mock('@/components/branding/CounselorLoading', () => ({ default: () => <div>loading</div> }))
vi.mock('@/hooks/useClarifierCard', () => {
  const v = { reset: vi.fn(), modalProps: {}, buttonProps: {}, buttonLabel: '' }
  return { useClarifierCard: () => v }
})
vi.mock('@/hooks/useChatAutoScroll', () => {
  const v = { scrollToBottomImmediate: vi.fn() }
  return { useChatAutoScroll: () => v }
})
vi.mock('@/hooks/useBodyScrollLock', () => ({ useBodyScrollLock: () => {} }))
vi.mock('@/components/destiny-map/CounselorSidebar', () => ({ default: () => null }))
vi.mock('@/components/destiny-map/InlineTarotModal', () => ({ default: () => null }))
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
vi.mock('@/app/compatibility/lib', () => ({ pushRecentPair: vi.fn() }))
vi.mock('@/lib/api', () => ({ apiFetch: vi.fn() }))
vi.mock('@/lib/counselor/latestSession', () => ({ fetchLatestSessionId: async () => null }))
vi.mock('@/lib/counselor/useChatActions', () => {
  const v = { chatMenuRef: { current: null }, chatMenuOpen: false }
  return { useChatActions: () => v }
})
vi.mock('@/lib/counselor/useCounselorNewChat', () => {
  const v = (afterReset: () => void) => afterReset()
  return { useCounselorNewChat: () => v }
})
vi.mock('@/lib/chat/pendingChat', () => ({ loadPendingChat: () => null }))
vi.mock('@/components/ui/AppHeader', () => ({
  AppHeader: () => <header />,
  AppHeaderIconButton: () => null,
}))
vi.mock('@/app/compatibility/counselor/ProfileStickyBar', () => ({
  ProfileStickyBar: (p: { onSwitchPair: (pair: { persons: unknown[] }) => void }) => {
    h.onSwitchPair = p.onSwitchPair
    return null
  },
}))
vi.mock('@/app/compatibility/counselor/useCompatCounselorChat', () => {
  const v = {
    messages: [],
    setMessages: vi.fn(),
    input: '',
    setInput: h.setInput,
    loading: false,
    followUpQuestions: [],
    sendMessage: h.sendMessage,
    retryLastAnswer: vi.fn(),
    queueResumeText: vi.fn(),
    help: { lang: null, open: false, ask: vi.fn(), close: vi.fn(), focusToken: undefined },
  }
  return {
    useCompatCounselorChat: (args: { onNeedPair?: (t: string) => void }) => {
      h.onNeedPair = args.onNeedPair ?? null
      return v
    },
  }
})
vi.mock('@/app/compatibility/counselor/CompatChatArea', () => ({
  CompatChatArea: ({ emptyExtra }: { emptyExtra?: React.ReactNode }) => (
    <div data-testid="chat-area">
      {emptyExtra}
      <button type="button" onClick={() => h.onNeedPair?.('Where do we clash?')}>
        send-without-pair
      </button>
    </div>
  ),
}))
vi.mock('@/app/compatibility/counselor/CompatCounselorModals', () => ({
  CompatCounselorModals: ({
    showPicker,
    onPickerSubmit,
    onPickerClose,
  }: {
    showPicker: boolean
    onPickerSubmit: (p: unknown[]) => void
    onPickerClose?: () => void
  }) =>
    showPicker ? (
      <div data-testid="picker">
        <button
          type="button"
          onClick={() =>
            onPickerSubmit([
              {
                name: 'Alex',
                date: '1990-05-15',
                time: '14:30',
                city: 'New York',
                timeZone: 'America/New_York',
                gender: 'F',
              },
              {
                name: 'Sam',
                date: '1988-11-02',
                time: '08:10',
                city: 'Los Angeles',
                timeZone: 'America/Los_Angeles',
                gender: 'M',
              },
            ])
          }
        >
          submit-pair
        </button>
        {onPickerClose && (
          <button type="button" onClick={onPickerClose}>
            close-picker
          </button>
        )}
      </div>
    ) : null,
}))

import CompatibilityCounselorPage from '@/app/compatibility/counselor/page'

beforeEach(() => {
  h.auth = 'unauthenticated'
  h.replace.mockReset()
  h.sendMessage.mockClear()
  h.setInput.mockReset()
  h.onNeedPair = null
  h.onSwitchPair = null
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}', { status: 500 }))
  )
})
afterEach(() => vi.unstubAllGlobals())

describe('compatibility counselor — guests see the page before any form or sign-in', () => {
  it('guest bare entry: no picker on load; intro with an "Add the two of you" button', async () => {
    render(<CompatibilityCounselorPage />)
    await screen.findByTestId('chat-area')
    expect(screen.queryByTestId('picker')).not.toBeInTheDocument()
    expect(screen.getByTestId('counselor-guest-intro')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add the two of you' }))
    expect(screen.getByTestId('picker')).toBeInTheDocument()
    // 비로그인 방문자는 폼을 닫고 다시 둘러볼 수 있다.
    fireEvent.click(screen.getByText('close-picker'))
    expect(screen.queryByTestId('picker')).not.toBeInTheDocument()
  })

  it('example questions fill the input (no auto-send)', async () => {
    render(<CompatibilityCounselorPage />)
    await screen.findByTestId('chat-area')
    fireEvent.click(screen.getByRole('button', { name: 'How can we argue less?' }))
    expect(h.setInput).toHaveBeenCalledWith('How can we argue less?')
    expect(h.sendMessage).not.toHaveBeenCalled()
  })

  it('signed-in bare entry opens the picker right away, without a close button', async () => {
    h.auth = 'authenticated'
    render(<CompatibilityCounselorPage />)
    expect(await screen.findByTestId('picker')).toBeInTheDocument()
    expect(screen.queryByText('close-picker')).not.toBeInTheDocument()
    expect(screen.queryByTestId('counselor-guest-intro')).not.toBeInTheDocument()
  })

  it('guest send without a pair: picker first, then the held question is sent once both are set', async () => {
    render(<CompatibilityCounselorPage />)
    await screen.findByTestId('chat-area')
    fireEvent.click(screen.getByText('send-without-pair'))
    expect(screen.getByTestId('picker')).toBeInTheDocument()
    expect(h.sendMessage).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText('submit-pair'))
    await waitFor(() => expect(h.sendMessage).toHaveBeenCalledWith('Where do we clash?'))
    expect(h.sendMessage).toHaveBeenCalledTimes(1)
  })

  it('closing the picker drops the held question', async () => {
    render(<CompatibilityCounselorPage />)
    await screen.findByTestId('chat-area')
    fireEvent.click(screen.getByText('send-without-pair'))
    fireEvent.click(screen.getByText('close-picker'))
    fireEvent.click(screen.getByRole('button', { name: 'Add the two of you' }))
    fireEvent.click(screen.getByText('submit-pair'))
    await waitFor(() => expect(h.replace).toHaveBeenCalled())
    expect(h.sendMessage).not.toHaveBeenCalled()
  })

  // FX-03 — 인앱 브라우저에서 옮겨 올 때 실어 온 질문(?draft=)은 입력창에만 채운다(자동 전송 없음).
  it('?draft= fills the input once, is removed from the URL, and does not auto-send', async () => {
    const q = 'Where do we fit, and where do we clash?'
    stable.searchParams = new URLSearchParams(`draft=${encodeURIComponent(q)}`)
    window.history.replaceState(null, '', `/compatibility/counselor?draft=${encodeURIComponent(q)}`)
    try {
      render(<CompatibilityCounselorPage />)
      await screen.findByTestId('chat-area')
      await waitFor(() => expect(h.setInput).toHaveBeenCalledWith(q))
      expect(h.setInput).toHaveBeenCalledTimes(1)
      expect(h.replace).toHaveBeenCalledWith('/compatibility/counselor', { scroll: false })
      expect(h.sendMessage).not.toHaveBeenCalled()
    } finally {
      stable.searchParams = new URLSearchParams('')
      window.history.replaceState(null, '', '/')
    }
  })

  it('switching to a recent pair keeps an unknown sex unknown', async () => {
    render(<CompatibilityCounselorPage />)
    await screen.findByTestId('chat-area')
    fireEvent.click(screen.getByText('send-without-pair'))
    fireEvent.click(await screen.findByText('submit-pair'))
    await waitFor(() => expect(h.onSwitchPair).not.toBeNull())
    const person = { date: '1990-05-15', time: '14:30', cityQuery: '', lat: null, lon: null }
    h.onSwitchPair!({
      persons: [
        { ...person, name: 'Kim', gender: 'F' },
        { ...person, name: 'Lee' },
      ],
    })
    const url = String(h.replace.mock.calls.at(-1)![0])
    const sent = JSON.parse(new URLSearchParams(url.split('?')[1]).get('persons')!)
    expect(sent.map((p: { gender?: string }) => p.gender)).toEqual(['F', undefined])
  })
})
