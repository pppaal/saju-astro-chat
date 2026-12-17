/**
 * fetchLatestSessionId — 상담사 페이지 진입 시 '최근 채팅 이어보기' 조회.
 * 비로그인 방문자의 401 이 전역 로그인 모달을 띄우면 안 된다(FX-02) → suppressAuthModal.
 * API 의 인증 검사 자체는 그대로(401 → null).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiFetch = vi.fn()
vi.mock('@/lib/api', () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn() } }))

import { fetchLatestSessionId } from '@/lib/counselor/latestSession'

beforeEach(() => apiFetch.mockReset())

describe('fetchLatestSessionId', () => {
  it('asks quietly — a guest 401 must not open the global sign-in modal', async () => {
    apiFetch.mockResolvedValue(new Response('{}', { status: 401 }))
    await expect(fetchLatestSessionId('destiny')).resolves.toBeNull()
    expect(apiFetch).toHaveBeenCalledWith(
      '/api/counselor/session/list?limit=1&type=destiny',
      expect.objectContaining({ suppressAuthModal: true })
    )
  })

  it('returns the newest session id for a signed-in user', async () => {
    apiFetch.mockResolvedValue(
      new Response(JSON.stringify({ sessions: [{ id: 'sess-1' }, { id: 'sess-0' }] }), {
        status: 200,
      })
    )
    await expect(fetchLatestSessionId('compat')).resolves.toBe('sess-1')
    expect(apiFetch.mock.calls[0][0]).toBe('/api/counselor/session/list?limit=1&type=compat')
  })
})
