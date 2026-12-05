/**
 * 운명 상담사 채팅(Chat.tsx) — 퍼널 계측(S0c).
 *  - counselor.first_message {surface:counselor}: 이 대화의 첫 질문(아직 user 메시지가 없을 때) 한 번.
 *    재시도(isRetry)와 로그인/구매 왕복 뒤 자동 재전송(드래프트 복원 → queueResumeText)은 세지 않는다.
 *  - counselor.suggested_chip {surface:counselor}: '이어서 물어보기' 칩.
 * 질문 · 칩 문구는 비콘에 실리지 않는다. 전송 경로(useChatApi.handleSend)는 그대로 불린다.
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

type Msg = { role: 'system' | 'user' | 'assistant'; content: string; id?: string }

const state = vi.hoisted(() => ({
  messages: [] as Msg[],
  draft: null as null | { messages: Msg[] },
}))
const apiHandleSend = vi.hoisted(() => vi.fn(async () => {}))
const queueResumeText = vi.hoisted(() => vi.fn())
const panelProps = vi.hoisted(() => ({
  input: null as null | Record<string, unknown>,
  messages: null as null | Record<string, unknown>,
}))
const mockTrackFunnel = vi.hoisted(() => vi.fn())

vi.mock('@/lib/metrics/trackFunnel', () => ({
  trackFunnel: (...a: unknown[]) => mockTrackFunnel(...a),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next/dynamic', () => ({ default: () => () => null }))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: 'en', t: (_k: string, f?: string) => f ?? _k }),
}))
vi.mock('@/lib/chat/pendingChat', () => ({ loadPendingChat: () => state.draft }))
vi.mock('@/components/destiny-map/hooks/useChatSession', () => ({
  useChatSession: () => ({
    sessionIdRef: { current: 'sess-1' },
    messages: state.messages,
    setMessages: (next: Msg[] | ((prev: Msg[]) => Msg[])) => {
      state.messages = typeof next === 'function' ? next(state.messages) : next
    },
    sessionLoaded: true,
    sessionHistory: [],
    historyLoading: false,
    loadSessionHistory: vi.fn(async () => {}),
    loadSession: vi.fn(async () => {}),
    deleteSession: vi.fn(),
    renameSession: vi.fn(),
    deleteConfirmId: null,
    setDeleteConfirmId: vi.fn(),
    startNewChat: vi.fn(),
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
vi.mock('@/components/destiny-map/hooks/useChatApi', () => ({
  useChatApi: () => ({
    loading: false,
    retryCount: 0,
    connectionStatus: 'online',
    usedFallback: false,
    followUpQuestions: ['What about next month?'],
    setFollowUpQuestions: vi.fn(),
    handleSend: apiHandleSend,
    showCrisisModal: false,
    setShowCrisisModal: vi.fn(),
    retryLastAnswer: vi.fn(),
    queueResumeText,
    outerSendRef: { current: null },
  }),
}))
vi.mock('@/components/chat', () => ({ useSeedEvent: () => {} }))
vi.mock('@/components/destiny-map/chat-panels', () => ({
  MessagesPanel: (props: Record<string, unknown>) => {
    panelProps.messages = props
    return null
  },
  ChatInputArea: (props: Record<string, unknown>) => {
    panelProps.input = props
    return null
  },
  DataSourceToggles: () => null,
}))
vi.mock('@/hooks/useClarifierCard', () => ({
  useClarifierCard: () => ({
    buttonProps: { onClick: vi.fn() },
    isLocked: false,
    modalProps: {},
  }),
}))
vi.mock('@/hooks/useChatAutoScroll', () => ({
  useChatAutoScroll: () => ({ scrollToBottomImmediate: vi.fn() }),
}))
vi.mock('@/hooks/useChatAutoSave', () => ({ useChatAutoSave: () => {} }))

import Chat from '@/components/destiny-map/Chat'

const firstMessageCalls = () =>
  mockTrackFunnel.mock.calls.filter((c) => c[0] === 'counselor.first_message')

async function typeAndSend(text: string) {
  await act(async () => {
    ;(panelProps.input!.onInputChange as (v: string) => void)(text)
  })
  await act(async () => {
    ;(panelProps.input!.onSend as () => void)()
  })
}

beforeEach(() => {
  state.messages = [{ role: 'system', content: 'ctx' }]
  state.draft = null
  apiHandleSend.mockClear()
  queueResumeText.mockClear()
  mockTrackFunnel.mockReset()
  panelProps.input = null
  panelProps.messages = null
})

afterEach(() => cleanup())

describe('Chat — counselor.first_message', () => {
  it('대화의 첫 질문이면 한 번 — 질문 내용은 싣지 않고, 전송은 그대로', async () => {
    render(<Chat lang="en" />)
    await typeAndSend('Will I move this year?')
    expect(firstMessageCalls()).toEqual([['counselor.first_message', { surface: 'counselor' }]])
    expect(apiHandleSend).toHaveBeenCalledWith('Will I move this year?', undefined)
    expect(JSON.stringify(mockTrackFunnel.mock.calls)).not.toContain('move this year')
  })

  it('이미 user 메시지가 있는 대화의 다음 질문은 세지 않는다', async () => {
    state.messages = [
      { role: 'system', content: 'ctx' },
      { role: 'user', content: 'earlier' },
      { role: 'assistant', content: 'answer' },
    ]
    render(<Chat lang="en" />)
    await typeAndSend('And next year?')
    expect(firstMessageCalls()).toHaveLength(0)
    expect(apiHandleSend).toHaveBeenCalledTimes(1)
  })

  it('로그인/구매 왕복 뒤 자동 재전송(드래프트의 마지막 질문)은 다시 세지 않는다', async () => {
    state.draft = { messages: [{ role: 'user', content: 'Pending question' }] }
    render(<Chat lang="en" />)
    expect(queueResumeText).toHaveBeenCalledWith('Pending question')
    // 공용 훅이 인증 확인 뒤 outerSendRef(= Chat.handleSend)로 같은 질문을 다시 보낸다.
    await typeAndSend('Pending question')
    expect(firstMessageCalls()).toHaveLength(0)
    expect(apiHandleSend).toHaveBeenCalledWith('Pending question', undefined)
  })
})

describe('Chat — counselor.suggested_chip', () => {
  it('이어서 물어보기 칩 → suggested_chip {surface:counselor}, 칩 문구는 싣지 않는다', async () => {
    render(<Chat lang="en" />)
    await act(async () => {
      ;(panelProps.messages!.onFollowUp as (q: string) => void)('What about next month?')
    })
    expect(mockTrackFunnel).toHaveBeenCalledWith('counselor.suggested_chip', {
      surface: 'counselor',
    })
    expect(JSON.stringify(mockTrackFunnel.mock.calls)).not.toContain('next month')
  })
})
