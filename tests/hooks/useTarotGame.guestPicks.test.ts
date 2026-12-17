// tests/hooks/useTarotGame.guestPicks.test.ts
// FX-01: 비로그인 방문자가 카드 3장을 다 고르면 예전엔 /api/tarot 가 401 을 내고 '인증이
// 필요합니다' 한국어 에러 화면으로 끝났다. 이제는 뽑기 API 를 부르지 않고 'signin-required'
// 로 넘어가며, 고른 자리를 URL(?picks=)에 실어 로그인 왕복 뒤 같은 자리로 리딩을 이어 간다.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

let currentSearch = ''
let searchCache: { s: string; sp: URLSearchParams } | null = null
const replace = vi.fn((url: string) => {
  currentSearch = url.split('?')[1] || ''
})
const routerObj = { replace, push: vi.fn(), refresh: vi.fn() }

vi.mock('next/navigation', () => ({
  useParams: () => ({ categoryName: 'general', spreadId: 'three-card' }),
  useSearchParams: () => {
    if (!searchCache || searchCache.s !== currentSearch) {
      searchCache = { s: currentSearch, sp: new URLSearchParams(currentSearch) }
    }
    return searchCache.sp
  },
  useRouter: () => routerObj,
  usePathname: () => '/tarot/general/three-card',
}))
vi.mock('@/lib/tarot/tarot-spreads-data', () => ({
  tarotThemes: [
    {
      id: 'general',
      spreads: [{ id: 'three-card', title: 'Three Card', cardCount: 3, positions: [{}, {}, {}] }],
    },
  ],
}))
vi.mock('@/lib/tarot/tarot-storage', () => ({
  loadReadingRestorePayload: () => null,
  storeReadingRestorePayload: () => null,
  formatReadingForSave: () => ({}),
}))
vi.mock('@/lib/tarot/questionFlow', () => ({
  loadQuestionAnalysisSnapshot: () => null,
}))
vi.mock('@/lib/tarot/findCardByName', () => ({
  findCardBySavedName: () => ({}),
}))
vi.mock('@/lib/tarot/cardImagePreload', () => ({
  preloadDrawnCardImages: vi.fn(),
}))
vi.mock('@/lib/logger', () => ({
  tarotLogger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))
const showDepleted = vi.fn()
vi.mock('@/contexts/CreditModalContext', () => ({
  useCreditModal: () => ({ showDepleted, showLowCredits: vi.fn(), checkAndShowModal: vi.fn() }),
}))

type DrawResponse = { ok: boolean; status: number; json: () => Promise<unknown> }
let drawResponse: DrawResponse
const drawData = {
  drawnCards: [0, 1, 2].map((i) => ({ card: { id: i, name: `Card ${i}` }, isReversed: false })),
  spread: { positions: [] },
}
const apiFetch = vi.fn((url: string, _init?: Record<string, unknown>) => {
  if (url === '/api/tarot') return Promise.resolve(drawResponse)
  return Promise.resolve({ ok: true, status: 200, json: async () => ({}) })
})
vi.mock('@/lib/api', () => ({
  apiFetch: (url: string, init?: Record<string, unknown>) => apiFetch(url, init),
}))

import {
  useTarotGame,
  type TarotAuthStatus,
} from '@/app/tarot/[categoryName]/[spreadId]/hooks/useTarotGame'

const drawCalls = () => apiFetch.mock.calls.filter(([url]) => url === '/api/tarot')

async function flush(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

function renderGame(authStatus: TarotAuthStatus) {
  return renderHook(({ status }) => useTarotGame({ authStatus: status }), {
    initialProps: { status: authStatus },
  })
}

describe('useTarotGame — guest picks survive sign-in (FX-01)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    currentSearch = 'question=What%20should%20I%20focus%20on&deck=celestial'
    searchCache = null
    replace.mockClear()
    apiFetch.mockClear()
    showDepleted.mockClear()
    drawResponse = { ok: true, status: 200, json: async () => drawData }
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('guest: does not call the draw API, keeps the picks and asks to sign in', async () => {
    const { result } = renderGame('unauthenticated')
    await flush(900) // 덱 → 카드 화면, 펼침 애니메이션 끝
    expect(result.current.gameState).toBe('picking')

    act(() => {
      result.current.handleCardClick(4)
      result.current.handleCardClick(17)
      result.current.handleCardClick(31)
    })
    await flush(1000)

    expect(drawCalls()).toHaveLength(0)
    expect(result.current.gameState).toBe('signin-required')
    expect(result.current.selectedIndices).toEqual([4, 17, 31])
    expect(result.current.drawError).toBeNull()
    // 고른 자리·덱이 URL 에 실려 로그인 콜백으로 따라간다(질문도 그대로).
    const lastUrl = replace.mock.calls.at(-1)?.[0] as string
    const params = new URL(lastUrl, 'https://x.test').searchParams
    expect(params.get('picks')).toBe('4,17,31')
    expect(params.get('deck')).toBe('celestial')
    expect(params.get('question')).toBe('What should I focus on')
  })

  it('back from sign-in: restores the same picks, draws once, then drops ?picks=', async () => {
    currentSearch += '&picks=5,9,30'
    const { result } = renderGame('authenticated')
    await flush(400)
    expect(result.current.selectedIndices).toEqual([5, 9, 30])
    await flush(1500)

    expect(drawCalls()).toHaveLength(1)
    // 401 은 이 화면이 직접 받는다 — 전역 일반 로그인 모달을 겹쳐 띄우지 않는다.
    expect(drawCalls()[0][1]).toMatchObject({ suppressAuthModal: true, method: 'POST' })
    expect(result.current.readingResult).not.toBeNull()
    const stripped = replace.mock.calls.map(([u]) => u as string).find((u) => !u.includes('picks'))
    expect(stripped).toBeDefined()
    expect(currentSearch).not.toContain('picks')
  })

  it('waits while the session is still loading, then continues', async () => {
    currentSearch += '&picks=1,2,3'
    const { result, rerender } = renderGame('loading')
    await flush(2000)
    expect(drawCalls()).toHaveLength(0)
    expect(result.current.gameState).toBe('picking')

    rerender({ status: 'authenticated' })
    await flush(1500)
    expect(drawCalls()).toHaveLength(1)
  })

  it('a 401 from the draw (expired session) becomes the sign-in prompt, not a Korean error', async () => {
    drawResponse = { ok: false, status: 401, json: async () => ({ code: 'not_authenticated' }) }
    currentSearch += '&picks=1,2,3'
    const { result, rerender } = renderGame('authenticated')
    await flush(2000)
    expect(drawCalls()).toHaveLength(1)
    expect(result.current.gameState).toBe('signin-required')
    expect(result.current.drawError).toBeNull()
    expect(result.current.selectedIndices).toEqual([1, 2, 3])

    // 같은 화면에서 로그인이 끝나면(페이지 이동 없는 로그인) 그대로 이어 뽑는다.
    drawResponse = { ok: true, status: 200, json: async () => drawData }
    rerender({ status: 'unauthenticated' })
    rerender({ status: 'authenticated' })
    await flush(2000)
    expect(drawCalls()).toHaveLength(2)
    expect(result.current.readingResult).not.toBeNull()
  })

  it('a 401 while signed in does not retry in a loop', async () => {
    drawResponse = { ok: false, status: 401, json: async () => ({ code: 'not_authenticated' }) }
    currentSearch += '&picks=1,2,3'
    const { result } = renderGame('authenticated')
    await flush(6000)
    expect(drawCalls()).toHaveLength(1)
    expect(result.current.gameState).toBe('signin-required')
  })

  it('"Pick different cards" goes back to picking and clears ?picks=', async () => {
    const { result, rerender } = renderGame('unauthenticated')
    await flush(900)
    act(() => {
      result.current.handleCardClick(0)
      result.current.handleCardClick(1)
      result.current.handleCardClick(2)
    })
    await flush(1000)
    expect(result.current.gameState).toBe('signin-required')
    expect(currentSearch).toContain('picks=')

    // 실제 라우터는 replace 뒤 다시 렌더한다 — 목 라우터라 한 번 직접 렌더해 searchParams 를 갱신.
    rerender({ status: 'unauthenticated' })
    act(() => {
      result.current.handleRedraw()
    })
    await flush(10)
    expect(result.current.gameState).toBe('picking')
    expect(result.current.selectedIndices).toEqual([])
    expect(currentSearch).not.toContain('picks')
  })

  it('ignores tampered picks (wrong count / out of range) and lets the visitor pick again', async () => {
    currentSearch += '&picks=1,2,99'
    const { result } = renderGame('authenticated')
    await flush(2000)
    expect(result.current.selectedIndices).toEqual([])
    expect(drawCalls()).toHaveLength(0)
    expect(result.current.gameState).toBe('picking')
  })
})
