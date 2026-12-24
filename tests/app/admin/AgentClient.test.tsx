import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import AgentClient from '@/app/admin/agent/AgentClient'
import type {
  AgentBootstrap,
  ConversationDetail,
  PauseStateView,
  PublishCardView,
} from '@/lib/social/agent/contract'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

// ---------------------------------------------------------------------------
// fixtures
// ---------------------------------------------------------------------------

const PAUSE_RUNNING: PauseStateView = {
  readable: true,
  flags: {},
  effective: {
    threads: { paused: false, by: null, until: null },
    instagram: { paused: false, by: null, until: null },
    replies: { paused: false, by: null, until: null },
    drafts: { paused: false, by: null, until: null },
  },
}

const PAUSE_ALL: PauseStateView = {
  readable: true,
  flags: {
    all: {
      scope: 'all',
      until: null,
      reason: '',
      setBy: 'owner@x.com',
      via: 'button',
      setAt: '2026-12-09T13:00:00.000Z',
    },
  },
  effective: {
    threads: { paused: true, by: 'all', until: null },
    instagram: { paused: true, by: 'all', until: null },
    replies: { paused: true, by: 'all', until: null },
    drafts: { paused: true, by: 'all', until: null },
  },
}

function bootstrap(over: Partial<AgentBootstrap> = {}): AgentBootstrap {
  return {
    agent: { enabled: true, reason: 'ok' },
    budget: {
      mode: 'full',
      reason: 'ok',
      monthSpentUsd: 41.2,
      monthBudgetUsd: 200,
      agentTodayUsd: 0.84,
      agentDailyCapUsd: 5,
      agentMonthUsd: 12.1,
      agentMonthlyCapUsd: 50,
      agentAllowed: true,
      agentBlockReason: 'ok',
    },
    pause: PAUSE_RUNNING,
    direction: {
      text: 'Lean into love and relationships this week.',
      focusCategories: ['compatibility'],
      until: '2026-12-14T04:59:00.000Z',
      setBy: 'owner@x.com',
      via: 'agent',
      setAt: '2026-12-09T13:00:00.000Z',
    },
    conversations: [
      {
        id: 'c_1',
        title: '오늘 상태',
        createdAt: '2026-12-09T12:00:00.000Z',
        updatedAt: '2026-12-09T13:00:00.000Z',
        closed: null,
        turns: 1,
        totalUsd: 0.03,
      },
    ],
    recentActions: [
      {
        at: '2026-12-09T13:00:00.000Z',
        adminEmail: 'owner@x.com',
        action: 'social.agent.pause',
        targetId: 'threads',
        via: 'agent',
        success: true,
        summaryKo: '쓰레드 일시정지: 12/10 09:00 ET까지',
      },
    ],
    pendingCards: [],
    ...over,
  }
}

function detail(
  over: Partial<ConversationDetail['conversation']> = {},
  items: ConversationDetail['items'] = [],
  cards: PublishCardView[] = []
): ConversationDetail {
  return {
    conversation: {
      id: 'c_1',
      title: '오늘 상태',
      createdAt: '2026-12-09T12:00:00.000Z',
      updatedAt: '2026-12-09T13:00:00.000Z',
      closed: null,
      turns: 1,
      totalUsd: 0.03,
      state: 'idle',
      maxSteps: 8,
      ...over,
    },
    items,
    cards,
  }
}

const CARD: PublishCardView = {
  cardId: 'k_abc',
  conversationId: 'c_1',
  draftId: 'd_12',
  date: '2026-12-09',
  platforms: ['threads'],
  hook: 'Your Saju knows why you text first.',
  preview: { threads: 'Your Saju knows why you text first.\n\nFull caption here.' },
  status: 'pending',
  createdAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
  createdBy: 'owner@x.com',
  pausedWarning: null,
}

// ---------------------------------------------------------------------------
// fake server
// ---------------------------------------------------------------------------

function json(data: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (k: string) => (k.toLowerCase() === 'content-type' ? 'application/json' : null),
    },
    body: null,
    json: async () => (status >= 200 && status < 300 ? { success: true, data } : data),
  }
}

function frame(event: string, data: unknown, id: number): string {
  return `id: ${id}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}

/** SSE 응답 — gateBefore 번째 청크 앞에서 gate 가 풀릴 때까지 멈춘다(스트림 중 화면 확인용). */
function sse(chunks: string[], gate?: { before: number; wait: Promise<void> }) {
  const enc = new TextEncoder()
  let i = 0
  return {
    ok: true,
    status: 200,
    headers: {
      get: (k: string) =>
        k.toLowerCase() === 'content-type' ? 'text/event-stream; charset=utf-8' : null,
    },
    body: {
      getReader: () => ({
        read: async () => {
          if (gate && i === gate.before) await gate.wait
          return i < chunks.length
            ? { value: enc.encode(chunks[i++]), done: false }
            : { value: undefined, done: true }
        },
        releaseLock: () => {},
      }),
    },
    json: async () => ({}),
  }
}

type Responder = (url: string, init?: RequestInit) => unknown

function serve(routes: Record<string, Responder>) {
  mockFetch.mockImplementation(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const path = String(url).split('?')[0]
    const key = `${method} ${path}`
    const handler = routes[key]
    if (!handler) throw new Error(`unexpected fetch ${key}`)
    return handler(String(url), init)
  })
}

function called(method: string, path: string) {
  return mockFetch.mock.calls.filter(
    ([url, init]) => (init?.method ?? 'GET') === method && String(url).split('?')[0] === path
  )
}

const BOOT = 'GET /api/admin/social/agent'
const DETAIL = 'GET /api/admin/social/agent/conversations/c_1'
const MESSAGES = 'POST /api/admin/social/agent/conversations/c_1/messages'
const CONTINUE = 'POST /api/admin/social/agent/conversations/c_1/continue'

describe('AgentClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    try {
      window.localStorage.clear()
    } catch {
      /* ignore */
    }
  })

  it('renders the bootstrap: budget, pause, direction, recent actions, conversation', async () => {
    serve({
      [BOOT]: () => json(bootstrap()),
      [DETAIL]: () =>
        json(
          detail({}, [
            { kind: 'user', id: 'u1', text: '오늘 상태 알려줘', at: '2026-12-09T13:00:00.000Z' },
            {
              kind: 'assistant',
              id: 'a1',
              text: '오늘 초안 12개, 게시 3개예요.',
              at: '2026-12-09T13:00:05.000Z',
              turnId: 't_1',
              step: 1,
            },
          ])
        ),
    })
    render(<AgentClient />)

    await waitFor(() =>
      expect(screen.getByText('오늘 초안 12개, 게시 3개예요.')).toBeInTheDocument()
    )
    expect(screen.getByText('오늘 상태 알려줘')).toBeInTheDocument()
    expect(screen.getByTestId('agent-budget-line')).toHaveTextContent(
      'AI 비서 오늘 $0.84 / $5 · 이번 달 $12.10 / $50'
    )
    expect(screen.getByText('Lean into love and relationships this week.')).toBeInTheDocument()
    expect(screen.getByText('쓰레드 일시정지: 12/10 09:00 ET까지')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '⏹ 전체 정지' })).toBeEnabled()
    expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toBeEnabled()
    // 부트스트랩이 정지 상태를 줬으니 정지 라우트를 따로 부르지 않는다.
    expect(called('GET', '/api/admin/social/pause')).toHaveLength(0)
  })

  it('streams a turn (tool chip → assistant text → confirm card → done) and re-fetches the conversation', async () => {
    let releaseDone!: () => void
    const gateWait = new Promise<void>((r) => {
      releaseDone = r
    })
    let detailCalls = 0
    const finalItems: ConversationDetail['items'] = [
      { kind: 'user', id: 'u2', text: '이 초안 지금 올려줘', at: '2026-12-09T13:10:00.000Z' },
      {
        kind: 'tool',
        id: 'v_tool',
        name: 'request_publish_now',
        labelKo: '게시 확인 카드',
        ok: true,
        summaryKo: '게시 확인 카드를 만들었어요',
        errorCode: null,
        at: '2026-12-09T13:10:02.000Z',
        turnId: 't_2',
        step: 1,
      },
      {
        kind: 'assistant',
        id: 'v_a',
        text: '카드를 확인하고 눌러 주세요. (저장본)',
        at: '2026-12-09T13:10:04.000Z',
        turnId: 't_2',
        step: 2,
      },
      { kind: 'card', id: 'v_card', cardId: 'k_abc', at: '2026-12-09T13:10:02.000Z' },
      {
        kind: 'turn_end',
        id: 'v_end',
        turnId: 't_2',
        status: 'complete',
        steps: 2,
        usd: 0.04,
        at: '2026-12-09T13:10:05.000Z',
      },
    ]
    const chunks = [
      frame('turn_started', { conversationId: 'c_1', turnId: 't_2', kind: 'message', at: 'x' }, 1),
      frame('step_started', { turnId: 't_2', step: 1, maxSteps: 8 }, 2) +
        frame(
          'tool_call',
          {
            turnId: 't_2',
            step: 1,
            toolUseId: 'tu_1',
            name: 'request_publish_now',
            labelKo: '게시 확인 카드',
            inputSummary: { draft_id: 'd_12' },
          },
          3
        ),
      frame(
        'tool_result',
        {
          turnId: 't_2',
          step: 1,
          toolUseId: 'tu_1',
          name: 'request_publish_now',
          ok: true,
          summaryKo: '게시 확인 카드를 만들었어요',
          errorCode: null,
        },
        4
      ) + frame('confirm_card', { card: CARD }, 5),
      frame(
        'cost',
        {
          turnId: 't_2',
          step: 2,
          usd: 0.02,
          turnUsd: 0.04,
          agentTodayUsd: 0.88,
          agentDailyCapUsd: 5,
          inputTokens: 1,
          outputTokens: 1,
          cacheReadTokens: 0,
          cacheWriteTokens: 0,
          model: 'm',
          fallback: false,
        },
        6
      ) +
        frame(
          'assistant_text',
          { turnId: 't_2', step: 2, itemId: 'i_1', text: '카드를 확인하고 눌러 주세요.' },
          7
        ),
      frame('done', { turnId: 't_2', status: 'complete', steps: 2, turnUsd: 0.04 }, 8),
    ]
    serve({
      [BOOT]: () => json(bootstrap()),
      [DETAIL]: () => {
        detailCalls += 1
        return json(detailCalls === 1 ? detail() : detail({ turns: 2 }, finalItems, [CARD]))
      },
      [MESSAGES]: () => sse(chunks, { before: 4, wait: gateWait }),
      'POST /api/admin/social/agent/cards/k_abc/confirm': () =>
        json({
          card: {
            ...CARD,
            status: 'published',
            results: [{ platform: 'threads', ok: true, url: 'https://www.threads.net/@dp/post/1' }],
            handledBy: 'owner@x.com',
            handledAt: '2026-12-09T13:11:00.000Z',
          },
          pausedWarning: null,
        }),
    })
    render(<AgentClient />)
    await waitFor(() => expect(detailCalls).toBe(1))
    await waitFor(() => expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toBeEnabled())

    fireEvent.change(screen.getByLabelText('AI 비서에게 보낼 메시지'), {
      target: { value: '이 초안 지금 올려줘' },
    })
    fireEvent.click(screen.getByRole('button', { name: '보내기' }))

    // 스트림 중: 사용자 말풍선, 도구 칩, 카드, 어시스턴트 글, 진행 줄, 실시간 예산
    await waitFor(() =>
      expect(screen.getByText('카드를 확인하고 눌러 주세요.')).toBeInTheDocument()
    )
    expect(screen.getByText('이 초안 지금 올려줘')).toBeInTheDocument()
    expect(screen.getByText('· 게시 확인 카드를 만들었어요')).toBeInTheDocument()
    expect(screen.getByRole('article', { name: '게시 확인 카드' })).toHaveTextContent(
      'Your Saju knows why you text first.'
    )
    expect(screen.getByRole('button', { name: '중지' })).toBeInTheDocument()
    expect(screen.getByTestId('agent-budget-line')).toHaveTextContent('AI 비서 오늘 $0.88 / $5')
    expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toBeDisabled()

    const post = called('POST', '/api/admin/social/agent/conversations/c_1/messages')[0]
    const body = JSON.parse(post[1].body as string)
    expect(body.text).toBe('이 초안 지금 올려줘')
    expect(body.clientMessageId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    )

    releaseDone()
    // done 후: 대화를 다시 읽어 저장본으로 교체 + 부트스트랩 새로고침
    await waitFor(() =>
      expect(screen.getByText('카드를 확인하고 눌러 주세요. (저장본)')).toBeInTheDocument()
    )
    expect(detailCalls).toBe(2)
    await waitFor(() =>
      expect(called('GET', '/api/admin/social/agent').length).toBeGreaterThanOrEqual(2)
    )
    expect(screen.queryByText('카드를 확인하고 눌러 주세요.')).not.toBeInTheDocument()
    expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toBeEnabled()

    // [지금 게시] → confirm 라우트
    fireEvent.click(screen.getByRole('button', { name: '지금 게시' }))
    await waitFor(() =>
      expect(called('POST', '/api/admin/social/agent/cards/k_abc/confirm')).toHaveLength(1)
    )
    const link = await screen.findByRole('link', { name: '✓ 게시됨 — 보기 ↗' })
    expect(link).toHaveAttribute('href', 'https://www.threads.net/@dp/post/1')
  })

  it('shows the draft_changed message when the card no longer matches the draft', async () => {
    serve({
      [BOOT]: () => json(bootstrap()),
      [DETAIL]: () =>
        json(detail({}, [{ kind: 'card', id: 'v_card', cardId: 'k_abc', at: 'x' }], [CARD])),
      'POST /api/admin/social/agent/cards/k_abc/confirm': () =>
        json({ success: false, error: { code: 'draft_changed', message: 'draft_changed' } }, 409),
    })
    render(<AgentClient />)
    fireEvent.click(await screen.findByRole('button', { name: '지금 게시' }))
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        '그사이 초안이 바뀌었어요. AI 비서에게 다시 말해 주세요.'
      )
    )
  })

  it.each([
    [
      'the answer got lost',
      () => {
        throw new TypeError('Failed to fetch')
      },
    ],
    [
      'the server stopped half-way',
      () => ({
        ok: false,
        status: 504,
        json: async () => {
          throw new SyntaxError('<!DOCTYPE html>')
        },
      }),
    ],
  ])('after pressing 지금 게시 says the outcome is unknown when %s', async (_name, confirm) => {
    let serverCard: PublishCardView = CARD
    serve({
      [BOOT]: () => json(bootstrap()),
      [DETAIL]: () =>
        json(detail({}, [{ kind: 'card', id: 'v_card', cardId: 'k_abc', at: 'x' }], [serverCard])),
      'POST /api/admin/social/agent/cards/k_abc/confirm': confirm,
    })
    render(<AgentClient />)
    fireEvent.click(await screen.findByRole('button', { name: '지금 게시' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('올라갔는지 알 수 없어요. 쓰레드 앱에서 먼저 확인해 주세요.')
    expect(alert).toHaveTextContent('확인하기 전에는 다시 누르지 마세요.')
    expect(alert).not.toHaveTextContent(/보내지 못했어요|다시 시도/)
    // 카드를 다시 읽는다. 결과를 알게 되면 "알 수 없어요"는 사라진다.
    await waitFor(() =>
      expect(called('GET', '/api/admin/social/agent/conversations/c_1').length).toBeGreaterThan(1)
    )
    serverCard = {
      ...CARD,
      status: 'published',
      results: [{ platform: 'threads', ok: true, url: 'https://www.threads.net/@dp/post/1' }],
    }
    fireEvent.click(screen.getByRole('button', { name: '지금 게시' }))
    expect(await screen.findByRole('link', { name: /게시됨/ })).toBeInTheDocument()
    expect(screen.queryByText(/올라갔는지 알 수 없어요/)).not.toBeInTheDocument()
  })

  it('does not call a post failed when the platform stopped answering while posting', async () => {
    const done: PublishCardView = {
      ...CARD,
      platforms: ['threads', 'instagram'],
      status: 'failed',
      results: [
        { platform: 'threads', ok: false, error: 'publish: 502 {"error":"bad gateway"}' },
        { platform: 'instagram', ok: false, error: 'not_configured' },
      ],
    }
    serve({
      [BOOT]: () => json(bootstrap()),
      [DETAIL]: () =>
        json(detail({}, [{ kind: 'card', id: 'v_card', cardId: 'k_abc', at: 'x' }], [done])),
    })
    render(<AgentClient />)
    const card = await screen.findByLabelText('게시 확인 카드')
    expect(card).toHaveTextContent('올라갔는지 알 수 없어요. 앱에서 먼저 확인해 주세요.')
    expect(card).toHaveTextContent('✕ 이 플랫폼은 연결돼 있지 않아요')
    expect(card).not.toHaveTextContent('bad gateway')
  })

  it('adopts the current card state from error.details.card when the card was already handled', async () => {
    // 서버에서는 이미 다른 창에서 취소된 상태 — 409 응답과 다시 읽은 대화 모두 취소됨을 보여야 한다.
    let serverCard: PublishCardView = CARD
    serve({
      [BOOT]: () => json(bootstrap()),
      [DETAIL]: () =>
        json(detail({}, [{ kind: 'card', id: 'v_card', cardId: 'k_abc', at: 'x' }], [serverCard])),
      'POST /api/admin/social/agent/cards/k_abc/cancel': () => {
        serverCard = { ...CARD, status: 'cancelled' }
        return json(
          {
            success: false,
            error: {
              code: 'already_handled',
              message: '이미 다른 곳에서 처리된 카드예요.',
              status: 409,
              details: { card: serverCard },
            },
          },
          409
        )
      },
    })
    render(<AgentClient />)
    fireEvent.click(await screen.findByRole('button', { name: '취소' }))
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('이미 다른 곳에서 처리된 카드예요.')
    )
    expect(screen.queryByRole('button', { name: '지금 게시' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('게시 확인 카드')).toHaveTextContent('취소됨')
  })

  it('disables the composer when the agent is off, while the pause controls still work', async () => {
    serve({
      [BOOT]: () =>
        json(
          bootstrap({
            agent: { enabled: false, reason: 'agent_off' },
            conversations: [],
          })
        ),
      'POST /api/admin/social/pause': () => json(PAUSE_ALL),
    })
    render(<AgentClient />)
    await waitFor(() =>
      expect(screen.getByText(/AI 비서가 꺼져 있어요 \(관리자 설정\)/)).toBeInTheDocument()
    )
    expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toBeDisabled()
    expect(screen.getByRole('button', { name: '보내기' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '오늘 상태' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: '⏹ 전체 정지' }))
    await waitFor(() => expect(screen.getByText('전체 정지됨')).toBeInTheDocument())
    const post = called('POST', '/api/admin/social/pause')[0]
    expect(JSON.parse(post[1].body as string)).toEqual({ scope: 'all', until: null })
    // 모바일 상단 칩도 반영
    expect(screen.getAllByText('전체 정지').length).toBeGreaterThan(0)
  })

  it('falls back to the plain pause route when the bootstrap fails', async () => {
    serve({
      [BOOT]: () => json({ success: false, error: { code: 'INTERNAL_ERROR' } }, 500),
      'GET /api/admin/social/pause': () => json(PAUSE_RUNNING),
    })
    render(<AgentClient />)
    await waitFor(() => expect(called('GET', '/api/admin/social/pause')).toHaveLength(1))
    expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toBeDisabled()
    expect(screen.getByRole('button', { name: '⏹ 전체 정지' })).toBeEnabled()
    // 스스로 읽은 정지 상태가 모바일 상단 칩까지 올라간다(컨트롤 헤더 칩 + 상단 칩).
    await waitFor(() => expect(screen.getAllByText('자동 진행 중')).toHaveLength(2))
    // 못 읽었다고 말하고, 누르면 다시 읽는다.
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('소셜 에이전트를 불러오지 못했어요.')
    expect(alert).not.toHaveTextContent('INTERNAL_ERROR')
    // 아직 쓸 수 없는 '새 대화' 안내는 보이지 않는다.
    expect(screen.queryByText(/무엇을 할까요/)).not.toBeInTheDocument()
    // 제어판도 못 읽은 것을 '없다'고 말하지 않는다.
    expect(screen.queryByText('아직 기록이 없어요.')).not.toBeInTheDocument()
    expect(screen.queryByText('아직 대화가 없어요.')).not.toBeInTheDocument()
    expect(within(screen.getByLabelText('최근 동작')).getByText('불러오지 못했어요.')).toBeVisible()

    serve({ [BOOT]: () => json(bootstrap()), [DETAIL]: () => json(detail()) })
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    await waitFor(() => expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toBeEnabled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says that the pause state is unknown, not that it is still checking, when nothing could be read', async () => {
    const failed = () => json({ success: false, error: { code: 'INTERNAL_ERROR' } }, 500)
    serve({ [BOOT]: failed, 'GET /api/admin/social/pause': failed })
    render(<AgentClient />)
    // 컨트롤 헤더 칩과 폰 상단 칩 둘 다.
    await waitFor(() => expect(screen.getAllByText('정지 상태 모름')).toHaveLength(2))
    expect(screen.queryByText('정지 상태 확인 중')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '⏹ 전체 정지' })).toBeEnabled()
  })

  it('names a recent action in Korean when the log has no sentence for it', async () => {
    const [action] = bootstrap().recentActions
    serve({
      [BOOT]: () =>
        json(
          bootstrap({
            recentActions: [
              { ...action, summaryKo: '' },
              { ...action, summaryKo: '', action: 'social.something_new' },
            ],
          })
        ),
      [DETAIL]: () => json(detail()),
    })
    render(<AgentClient />)
    const recent = await screen.findByLabelText('최근 동작')
    await waitFor(() => expect(within(recent).getByText('AI: 소셜 멈추기')).toBeInTheDocument())
    expect(within(recent).getByText('기타 작업')).toBeInTheDocument()
    expect(recent).not.toHaveTextContent('social.')
  })

  it('says that an old chat could not be read instead of showing an empty new one', async () => {
    let ok = false
    serve({
      [BOOT]: () => json(bootstrap()),
      [DETAIL]: () =>
        ok
          ? json(
              detail({}, [
                { kind: 'user', id: 'u1', text: '지난번에 한 말', at: '2026-12-09T13:00:00.000Z' },
              ])
            )
          : json({ success: false, error: { code: 'INTERNAL_ERROR' } }, 500),
    })
    render(<AgentClient />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('이 대화를 불러오지 못했어요.')
    expect(screen.queryByText(/무엇을 할까요/)).not.toBeInTheDocument()

    // 쓰던 글은 다시 불러와도 그대로 있다.
    fireEvent.change(screen.getByLabelText('AI 비서에게 보낼 메시지'), {
      target: { value: '쓰던 글' },
    })
    ok = true
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('지난번에 한 말')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toHaveValue('쓰던 글')
  })

  it('shows the 다른 창 message on 409 busy and puts the text back', async () => {
    serve({
      [BOOT]: () => json(bootstrap()),
      [DETAIL]: () => json(detail()),
      [MESSAGES]: () => json({ success: false, error: { code: 'busy', message: 'busy' } }, 409),
    })
    render(<AgentClient />)
    await waitFor(() => expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toBeEnabled())
    fireEvent.change(screen.getByLabelText('AI 비서에게 보낼 메시지'), {
      target: { value: '궁합 글 2개 더 써줘' },
    })
    fireEvent.click(screen.getByRole('button', { name: '보내기' }))

    await waitFor(() =>
      expect(screen.getByText(/다른 창에서 이 대화가 진행 중이에요/)).toBeInTheDocument()
    )
    expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toHaveValue('궁합 글 2개 더 써줘')
  })

  it('restores the text after a pre-stream budget_off refusal', async () => {
    serve({
      [BOOT]: () => json(bootstrap()),
      [DETAIL]: () => json(detail()),
      [MESSAGES]: () =>
        json(
          {
            success: false,
            error: { code: 'SERVICE_UNAVAILABLE', message: 'budget_off', status: 503 },
          },
          503
        ),
    })
    render(<AgentClient />)
    await waitFor(() => expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: '오늘 상태' }))
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        '이번 달 AI 예산을 거의 다 써서 AI 비서는 쉬는 중이에요'
      )
    )
    expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toHaveValue('오늘 상태 알려줘')
  })

  it('sends on Enter, but not on Shift+Enter or while a Korean IME is composing', async () => {
    serve({
      [BOOT]: () => json(bootstrap()),
      [DETAIL]: () => json(detail()),
      [MESSAGES]: () =>
        sse([frame('done', { turnId: 't', status: 'complete', steps: 1, turnUsd: 0 }, 1)]),
    })
    render(<AgentClient />)
    const box = screen.getByLabelText('AI 비서에게 보낼 메시지')
    await waitFor(() => expect(box).toBeEnabled())
    fireEvent.change(box, { target: { value: '쓰레드는 내일 아침까지 멈춰' } })

    fireEvent.keyDown(box, { key: 'Enter', isComposing: true })
    fireEvent.keyDown(box, { key: 'Enter', keyCode: 229 })
    fireEvent.keyDown(box, { key: 'Enter', shiftKey: true })
    expect(called('POST', '/api/admin/social/agent/conversations/c_1/messages')).toHaveLength(0)

    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() =>
      expect(called('POST', '/api/admin/social/agent/conversations/c_1/messages')).toHaveLength(1)
    )
  })

  it('offers [이어서 진행] for a can_continue conversation and posts to the continue route', async () => {
    serve({
      [BOOT]: () => json(bootstrap()),
      [DETAIL]: () => json(detail({ state: 'can_continue' })),
      [CONTINUE]: () =>
        sse([
          frame(
            'turn_started',
            { conversationId: 'c_1', turnId: 't_3', kind: 'continue', at: 'x' },
            1
          ),
          frame('done', { turnId: 't_3', status: 'complete', steps: 3, turnUsd: 0.01 }, 2),
        ]),
    })
    render(<AgentClient />)
    const btn = await screen.findByRole('button', { name: '이어서 진행' })
    fireEvent.click(btn)
    await waitFor(() =>
      expect(called('POST', '/api/admin/social/agent/conversations/c_1/continue')).toHaveLength(1)
    )
    const [, init] = called('POST', '/api/admin/social/agent/conversations/c_1/continue')[0]
    expect(JSON.parse(init.body as string)).toEqual({})
  })

  it('marks a closed conversation read-only and offers a new conversation', async () => {
    serve({
      [BOOT]: () => json(bootstrap()),
      [DETAIL]: () => json(detail({ closed: 'size_cap' })),
      'POST /api/admin/social/agent/conversations': () => json({ id: 'c_2' }),
      'GET /api/admin/social/agent/conversations/c_2': () =>
        json(detail({ id: 'c_2', title: '', turns: 0, totalUsd: 0 })),
    })
    render(<AgentClient />)
    await waitFor(() => expect(screen.getByText(/대화가 너무 길어졌어요/)).toBeInTheDocument())
    expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toBeDisabled()
    const dock = screen.getByText(/대화가 너무 길어졌어요/).parentElement as HTMLElement
    fireEvent.click(within(dock).getByRole('button', { name: '새 대화' }))
    await waitFor(() =>
      expect(called('GET', '/api/admin/social/agent/conversations/c_2')).toHaveLength(1)
    )
    await waitFor(() => expect(screen.getByLabelText('AI 비서에게 보낼 메시지')).toBeEnabled())
  })
})
