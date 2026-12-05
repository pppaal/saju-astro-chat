/**
 * fetchLatestSessionId — 맨몸 /destiny-counselor · /compatibility(/counselor) 진입 시
 * "마지막 채팅 이어 띄우기"용 백그라운드 읽기 (S0a).
 *
 * 게스트에게 session/list 는 401 을 준다. 예전엔 이 401 이 apiFetch 의 전역 신호
 * (CREDIT_MODAL_EVENT kind:'guest')로 번져, 아무것도 누르지 않은 게스트에게 진입하자마자
 * 로그인 모달이 떴다. 이제 이 조회는 조용히 null 만 돌려주고, 로그인 요청은 사용자가
 * 질문을 보낼 때(유료 호출의 401)만 뜬다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fetchLatestSessionId } from '@/lib/counselor/latestSession'
import { apiFetch, CREDIT_MODAL_EVENT } from '@/lib/api/client'

vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

const mockFetch = vi.fn()

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function listenModalSignal() {
  const spy = vi.fn()
  window.addEventListener(CREDIT_MODAL_EVENT, spy)
  return { spy, stop: () => window.removeEventListener(CREDIT_MODAL_EVENT, spy) }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', mockFetch)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchLatestSessionId', () => {
  it.each(['destiny', 'compat'] as const)(
    'a guest 401 on session/list (%s) returns null and does not signal the sign-in modal',
    async (type) => {
      mockFetch.mockResolvedValueOnce(jsonResponse({ error: 'unauthorized' }, 401))
      const { spy, stop } = listenModalSignal()

      const id = await fetchLatestSessionId(type)
      stop()

      expect(id).toBeNull()
      expect(spy).not.toHaveBeenCalled()
      expect(mockFetch).toHaveBeenCalledWith(
        `/api/counselor/session/list?limit=1&type=${type}`,
        expect.objectContaining({ credentials: 'include' })
      )
    }
  )

  it('a 402 on the background read stays silent too (no top-up sheet on entry)', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({}, 402))
    const { spy, stop } = listenModalSignal()

    expect(await fetchLatestSessionId('destiny')).toBeNull()
    stop()

    expect(spy).not.toHaveBeenCalled()
  })

  it('a paid call that gets 401 still signals the sign-in modal (send path unchanged)', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({}, 401))
    const { spy, stop } = listenModalSignal()

    await apiFetch('/api/counselor/realtime', { method: 'POST' })
    stop()

    expect(spy).toHaveBeenCalledOnce()
    expect((spy.mock.calls[0][0] as CustomEvent).detail.kind).toBe('guest')
  })

  it('returns the first session id for a signed-in user ({ sessions: [...] } shape)', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ sessions: [{ id: 's-1' }, { id: 's-0' }] }))
    expect(await fetchLatestSessionId('destiny')).toBe('s-1')
  })

  it('accepts a bare array response', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse([{ id: 'c-9' }]))
    expect(await fetchLatestSessionId('compat')).toBe('c-9')
  })

  it('returns null when the list is empty or the id is not a string', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ sessions: [] }))
    expect(await fetchLatestSessionId('destiny')).toBeNull()

    mockFetch.mockResolvedValueOnce(jsonResponse({ sessions: [{ id: 42 }] }))
    expect(await fetchLatestSessionId('destiny')).toBeNull()
  })

  it('returns null when the network fails', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    expect(await fetchLatestSessionId('compat')).toBeNull()
  })
})
