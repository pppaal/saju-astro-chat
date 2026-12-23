/**
 * Chat — 데이터 소스 선택의 배선(사주+점성 / 사주만 / 점성만).
 *
 * 1) 불러온 대화의 마지막 소스 태그로 칩이 돌아가고, 부모(page)에 onSourcesChange 로 알린다 —
 *    그래야 새 채팅·사람 전환으로 Chat 이 다시 마운트돼도 같은 범위로 시작한다.
 * 2) 태그 없는 옛 저장본이면 칩·부모 값 모두 그대로.
 * 3) 칩을 직접 바꾸면 부모에 알린다.
 * 4) 인라인 타로 결과 요약은 '차트 데이터 안 씀' 태그를 단다 — 사주만/점성만 답변에서 가려지지 않게.
 *
 * 무거운 훅(세션·API·업로드·스크롤·저장)은 가짜로 두고, 선택 칩(DataSourceToggles)만 진짜로 렌더한다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import type { Message } from '@/components/destiny-map/chat-constants'

const h = vi.hoisted(() => ({
  loadSession: vi.fn(),
  loadSessionHistory: vi.fn(async () => {}),
  scrollToBottomImmediate: vi.fn(),
  outerSendRef: { current: null as unknown },
  tarotResult: {
    question: 'Will this relationship last?',
    spreadTitle: 'Three Cards',
    cards: [{ name: 'The Star', isReversed: false, position: 'Outcome', image: '/star.png' }],
    overallMessage: 'Hope returns.',
  },
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

// next/dynamic 로 싣는 모달 셋(타로·위기·클래리파이어) — onComplete 를 받는 타로 모달만 버튼으로 흉내.
vi.mock('next/dynamic', () => ({
  default: () =>
    function DynamicStub(props: { onComplete?: (r: unknown) => void }) {
      if (typeof props.onComplete !== 'function') return null
      return (
        <button type="button" onClick={() => props.onComplete?.(h.tarotResult)}>
          finish-tarot
        </button>
      )
    },
}))

vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ t: (_key: string, fallback?: string) => fallback ?? _key }),
}))

vi.mock('@/components/destiny-map/hooks/useChatSession', async () => {
  const React = await import('react')
  return {
    useChatSession: () => {
      const [messages, setMessages] = React.useState<Message[]>([])
      const sessionIdRef = React.useRef<string | null>('sess-new')
      return {
        sessionIdRef,
        messages,
        setMessages,
        sessionLoaded: true,
        sessionHistory: [],
        historyLoading: false,
        loadSessionHistory: h.loadSessionHistory,
        loadSession: h.loadSession,
        deleteSession: vi.fn(),
        renameSession: vi.fn(),
        deleteConfirmId: null,
        setDeleteConfirmId: vi.fn(),
        startNewChat: vi.fn(),
      }
    },
  }
})

vi.mock('@/components/destiny-map/hooks/useChatApi', () => ({
  useChatApi: () => ({
    loading: false,
    retryCount: 0,
    connectionStatus: 'online',
    usedFallback: false,
    followUpQuestions: [],
    setFollowUpQuestions: vi.fn(),
    handleSend: vi.fn(),
    help: { lang: null, open: false, ask: vi.fn(), close: vi.fn(), focusToken: undefined },
    retryLastAnswer: vi.fn(),
    queueResumeText: vi.fn(),
    outerSendRef: h.outerSendRef,
  }),
}))

vi.mock('@/components/destiny-map/hooks/useFileUpload', () => ({
  useFileUpload: () => ({
    cvText: '',
    cvName: '',
    parsingPdf: false,
    handleFileUpload: vi.fn(),
    clearFile: vi.fn(),
  }),
}))

vi.mock('@/components/chat', () => ({ useSeedEvent: () => {} }))
vi.mock('@/hooks/useChatAutoSave', () => ({ useChatAutoSave: () => {} }))
vi.mock('@/hooks/useChatAutoScroll', () => ({
  useChatAutoScroll: () => ({ scrollToBottomImmediate: h.scrollToBottomImmediate }),
}))
vi.mock('@/hooks/useClarifierCard', () => ({
  useClarifierCard: () => ({
    buttonProps: { onClick: vi.fn() },
    isLocked: false,
    modalProps: {},
    reset: vi.fn(),
  }),
}))
vi.mock('@/components/counselor/LastFreeQuestionNotice', () => ({ default: () => null }))
vi.mock('@/lib/chat/pendingChat', () => ({ loadPendingChat: () => null }))

// 메시지 목록·입력창은 껍데기만 — 선택 칩은 진짜(topSlot 로 렌더된다).
vi.mock('@/components/destiny-map/chat-panels', async () => {
  const { DataSourceToggles } =
    await import('@/components/destiny-map/chat-panels/DataSourceToggles')
  return {
    DataSourceToggles,
    MessagesPanel: ({ visibleMessages }: { visibleMessages: Message[] }) => (
      <ul>
        {visibleMessages.map((m, i) => (
          <li
            key={i}
            data-testid={`msg-${m.role}`}
            data-sources={JSON.stringify(m.sources ?? null)}
          >
            {m.content}
          </li>
        ))}
      </ul>
    ),
    ChatInputArea: ({ topSlot }: { topSlot?: React.ReactNode }) => <div>{topSlot}</div>,
  }
})

import Chat from '@/components/destiny-map/Chat'

const radio = (label: string) => screen.getByLabelText(label) as HTMLInputElement

beforeEach(() => {
  h.loadSession.mockReset()
  h.loadSessionHistory.mockClear()
})

describe('Chat — source choice wiring', () => {
  it('resuming an astro-only chat restores the chip and tells the parent', async () => {
    h.loadSession.mockResolvedValue([
      { role: 'user', content: 'How is my year?', sources: { saju: true, astro: true } },
      { role: 'assistant', content: 'Both sides say...', sources: { saju: true, astro: true } },
      { role: 'user', content: 'And love?', sources: { saju: false, astro: true } },
      { role: 'assistant', content: 'Venus...', sources: { saju: false, astro: true } },
    ])
    const onSourcesChange = vi.fn()
    render(
      <Chat
        profile={{}}
        lang="en"
        initialSessionId="sess-astro"
        initialSources={{ saju: true, astro: true }}
        onSourcesChange={onSourcesChange}
      />
    )
    expect(radio('Saju + Astrology').checked).toBe(true)
    await waitFor(() => expect(onSourcesChange).toHaveBeenCalledWith({ saju: false, astro: true }))
    expect(h.loadSession).toHaveBeenCalledWith('sess-astro')
    expect(radio('Astrology only').checked).toBe(true)
  })

  it('an untagged (old) saved chat keeps the current choice', async () => {
    h.loadSession.mockResolvedValue([
      { role: 'user', content: 'How is my year?' },
      { role: 'assistant', content: 'An old answer.' },
    ])
    const onSourcesChange = vi.fn()
    render(
      <Chat
        profile={{}}
        lang="en"
        initialSessionId="sess-old"
        initialSources={{ saju: false, astro: true }}
        onSourcesChange={onSourcesChange}
      />
    )
    await waitFor(() => expect(h.scrollToBottomImmediate).toHaveBeenCalled())
    expect(onSourcesChange).not.toHaveBeenCalled()
    expect(radio('Astrology only').checked).toBe(true)
  })

  it('picking a chip tells the parent', () => {
    const onSourcesChange = vi.fn()
    render(
      <Chat
        profile={{}}
        lang="en"
        initialSources={{ saju: true, astro: true }}
        onSourcesChange={onSourcesChange}
      />
    )
    fireEvent.click(radio('Saju only'))
    expect(onSourcesChange).toHaveBeenLastCalledWith({ saju: true, astro: false })
    expect(radio('Saju only').checked).toBe(true)
  })

  it('the inline tarot summary is tagged as using no chart data', async () => {
    render(<Chat profile={{}} lang="en" initialSources={{ saju: false, astro: true }} />)
    fireEvent.click(screen.getByText('finish-tarot'))
    const row = await screen.findByTestId('msg-assistant')
    expect(row.textContent).toContain('The Star')
    expect(JSON.parse(row.getAttribute('data-sources') ?? 'null')).toEqual({
      saju: false,
      astro: false,
    })
  })
})
