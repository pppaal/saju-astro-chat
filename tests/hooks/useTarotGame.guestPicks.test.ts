// tests/hooks/useTarotGame.guestPicks.test.ts
// FX-01: 비로그인 방문자가 카드 3장을 다 고르면 예전엔 /api/tarot 가 401 을 내고 '인증이
// 필요합니다' 한국어 에러 화면으로 끝났다. 이제는 뽑기 API 를 부르지 않고 'signin-required'
// 로 넘어가며, 고른 자리를 URL(?picks=)에 실어 로그인 왕복 뒤 같은 자리로 리딩을 이어 간다.
// 로그인 사용자는 이 탭에 남긴 '내가 고른 자리' 표시가 있을 때만 이어 뽑는다(남이 보낸 링크로
// 리딩·차감이 시작되지 않게).
//
// 목 라우터는 실제 next/navigation 처럼 replace 를 *다음 틱*에 주소에 반영하고, 반영되면
// useSearchParams 를 쓰는 컴포넌트를 다시 렌더한다 — 동기 목은 '다른 카드 고르기' 직후 옛
// ?picks= 가 남은 렌더를 숨겨 버린다(검증에서 잡힌 회귀).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useSyncExternalStore } from 'react'

const ROUTER_DELAY_MS = 120
let currentSearch = ''
let searchCache: { s: string; sp: URLSearchParams } | null = null
const listeners = new Set<() => void>()
function setSearch(next: string) {
  currentSearch = next
  listeners.forEach((l) => l())
}
const replace = vi.fn((url: string) => {
  const next = url.split('?')[1] || ''
  setTimeout(() => setSearch(next), ROUTER_DELAY_MS)
})
const routerObj = { replace, push: vi.fn(), refresh: vi.fn() }
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
function snapshot() {
  if (!searchCache || searchCache.s !== currentSearch) {
    searchCache = { s: currentSearch, sp: new URLSearchParams(currentSearch) }
  }
  return searchCache.sp
}

vi.mock('next/navigation', () => ({
  useParams: () => ({ categoryName: 'general', spreadId: 'three-card' }),
  useSearchParams: () => useSyncExternalStore(subscribe, snapshot, snapshot),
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
import {
  PENDING_PICKS_MARKER_KEY,
  hasPendingPicksMarker,
  rememberPendingPicks,
} from '@/lib/tarot/pendingPicks'

const PATH = '/tarot/general/three-card'
const drawCalls = () => apiFetch.mock.calls.filter(([url]) => url === '/api/tarot')
const picksInUrl = () => new URLSearchParams(currentSearch).get('picks')

async function flush(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

function renderGame(authStatus: TarotAuthStatus | undefined) {
  return renderHook(({ status }) => useTarotGame({ authStatus: status }), {
    initialProps: { status: authStatus },
  })
}

/** 이 탭에서 비로그인으로 이 자리까지 골라 가입 안내를 받은 뒤 로그인하고 돌아온 상태. */
function arriveBackFromSignIn(picks: number[]) {
  rememberPendingPicks(PATH, picks)
  currentSearch += `&picks=${picks.join(',')}`
}

describe('useTarotGame — guest picks survive sign-in (FX-01)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    currentSearch = 'question=What%20should%20I%20focus%20on&deck=celestial'
    searchCache = null
    listeners.clear()
    window.sessionStorage.clear()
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
    const params = new URLSearchParams(currentSearch)
    expect(params.get('picks')).toBe('4,17,31')
    expect(params.get('deck')).toBe('celestial')
    expect(params.get('question')).toBe('What should I focus on')
    // 이 탭에 '내가 고른 자리' 표시가 남는다 — 로그인하고 돌아오면 이걸 보고 이어 뽑는다.
    expect(hasPendingPicksMarker(PATH, [4, 17, 31])).toBe(true)
  })

  it('back from sign-in in the same tab: restores the same picks, draws once, then drops ?picks=', async () => {
    arriveBackFromSignIn([5, 9, 30])
    const { result } = renderGame('authenticated')
    await flush(400)
    expect(result.current.selectedIndices).toEqual([5, 9, 30])
    await flush(1500)

    expect(drawCalls()).toHaveLength(1)
    // 401 은 이 화면이 직접 받는다 — 전역 일반 로그인 모달을 겹쳐 띄우지 않는다.
    expect(drawCalls()[0][1]).toMatchObject({ suppressAuthModal: true, method: 'POST' })
    expect(result.current.readingResult).not.toBeNull()
    expect(picksInUrl()).toBeNull()
    // 표시는 한 번만 쓰인다.
    expect(window.sessionStorage.getItem(PENDING_PICKS_MARKER_KEY)).toBeNull()
  })

  it('signed in + a ?picks= link this tab never saved: no draw (no charge), picks dropped, free to pick', async () => {
    currentSearch += '&picks=1,2,3'
    const { result } = renderGame('authenticated')
    await flush(3000)

    expect(drawCalls()).toHaveLength(0)
    expect(result.current.readingResult).toBeNull()
    expect(result.current.gameState).toBe('picking')
    expect(result.current.selectedIndices).toEqual([])
    expect(picksInUrl()).toBeNull()

    // 본인이 직접 고르면 그때 뽑는다.
    act(() => {
      result.current.handleCardClick(7)
      result.current.handleCardClick(8)
      result.current.handleCardClick(9)
    })
    await flush(1500)
    expect(drawCalls()).toHaveLength(1)
  })

  it('a marker for other picks or another spread does not unlock a ?picks= link', async () => {
    rememberPendingPicks(PATH, [4, 17, 31])
    rememberPendingPicks('/tarot/love/three-card', [1, 2, 3])
    currentSearch += '&picks=1,2,3'
    const { result } = renderGame('authenticated')
    await flush(3000)
    expect(drawCalls()).toHaveLength(0)
    expect(result.current.selectedIndices).toEqual([])
  })

  it('an expired marker does not unlock the draw', async () => {
    rememberPendingPicks(PATH, [1, 2, 3], Date.now() - 3 * 60 * 60 * 1000)
    currentSearch += '&picks=1,2,3'
    renderGame('authenticated')
    await flush(3000)
    expect(drawCalls()).toHaveLength(0)
  })

  it('without a session hint (embed/test use) a ?picks= link still needs the marker', async () => {
    currentSearch += '&picks=1,2,3'
    const { result } = renderGame(undefined)
    await flush(3000)
    expect(drawCalls()).toHaveLength(0)
    expect(result.current.selectedIndices).toEqual([])
  })

  it('guest opening a ?picks= link (e.g. from an in-app browser): cards shown, still no draw until they sign in', async () => {
    currentSearch += '&picks=1,2,3'
    const { result } = renderGame('unauthenticated')
    await flush(3000)
    expect(drawCalls()).toHaveLength(0)
    expect(result.current.selectedIndices).toEqual([1, 2, 3])
    expect(result.current.gameState).toBe('signin-required')
    // 가입 안내까지 왔으니 이제 이 탭의 자리 — 본인이 가입하고 돌아오면 이어 뽑는다.
    expect(hasPendingPicksMarker(PATH, [1, 2, 3])).toBe(true)
  })

  it('waits while the session is still loading, then continues', async () => {
    arriveBackFromSignIn([1, 2, 3])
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
    arriveBackFromSignIn([1, 2, 3])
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
    arriveBackFromSignIn([1, 2, 3])
    const { result } = renderGame('authenticated')
    await flush(6000)
    expect(drawCalls()).toHaveLength(1)
    expect(result.current.gameState).toBe('signin-required')
  })

  // 검증에서 잡힌 회귀: '다른 카드 고르기'를 누르면 router.replace 가 반영되기 전 렌더에서
  // 복원 effect 가 옛 ?picks= 를 다시 집어 들어 3/3·가입 창이 되살아나고, 새 카드를 못 골랐다.
  it.each([
    ['picked in this visit', false],
    ['reloaded with ?picks= in the URL', true],
  ])(
    '"Pick different cards" really starts over (%s), even before the URL update lands',
    async (_label, arrivedWithPicks) => {
      if (arrivedWithPicks) currentSearch += '&picks=0,1,2'
      const { result } = renderGame('unauthenticated')
      await flush(900)
      if (!arrivedWithPicks) {
        act(() => {
          result.current.handleCardClick(0)
          result.current.handleCardClick(1)
          result.current.handleCardClick(2)
        })
        await flush(1000)
      }
      expect(result.current.gameState).toBe('signin-required')
      expect(picksInUrl()).toBe('0,1,2')

      act(() => {
        result.current.handleRedraw()
      })
      // 주소가 아직 옛 ?picks= 인 동안에도, 그리고 반영된 뒤에도 계속 0장·카드 화면이어야 한다.
      for (const step of [10, 50, 100, 300, 600, 1500]) {
        await flush(step)
        expect(result.current.gameState).toBe('picking')
        expect(result.current.selectedIndices).toEqual([])
      }
      expect(picksInUrl()).toBeNull()
      expect(window.sessionStorage.getItem(PENDING_PICKS_MARKER_KEY)).toBeNull()

      // 새 카드 3장을 실제로 고를 수 있다 → 새 자리로 가입 안내.
      act(() => {
        result.current.handleCardClick(10)
        result.current.handleCardClick(20)
        result.current.handleCardClick(30)
      })
      await flush(1000)
      expect(result.current.selectedIndices).toEqual([10, 20, 30])
      expect(result.current.gameState).toBe('signin-required')
      expect(picksInUrl()).toBe('10,20,30')
      expect(drawCalls()).toHaveLength(0)
    }
  )

  it('ignores tampered picks (wrong count / out of range) and lets the visitor pick again', async () => {
    currentSearch += '&picks=1,2,99'
    rememberPendingPicks(PATH, [1, 2, 99])
    const { result } = renderGame('authenticated')
    await flush(2000)
    expect(result.current.selectedIndices).toEqual([])
    expect(drawCalls()).toHaveLength(0)
    expect(result.current.gameState).toBe('picking')
    expect(picksInUrl()).toBeNull()
  })
})
