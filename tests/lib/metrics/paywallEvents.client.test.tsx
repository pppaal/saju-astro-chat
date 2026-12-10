/**
 * 결제 길목 이벤트 — 클라이언트 쪽. trackFunnelEvent 가 pathname 만 싣고 keepalive 로
 * 보내는지, claimOnce 가 키당 1회인지, 그리고 로그인 안내·크레딧 소진 모달이 열릴 때
 * 실제로 이벤트를 보내는지(어디서 막혔는지 context 포함).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import React from 'react'

vi.mock('@/components/ui/CreditDepletedModal', () => ({ default: vi.fn(() => null) }))
vi.mock('@/components/auth/LoginRequiredModal', () => ({ default: vi.fn(() => null) }))

import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'
import { claimOnce } from '@/lib/metrics/claimOnce'
import { CreditModalProvider, useCreditModal } from '@/contexts/CreditModalContext'
import { LoginModalProvider, useLoginModal } from '@/contexts/LoginModalContext'
import { CREDIT_MODAL_EVENT } from '@/lib/api/ApiClient'

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated' }) }))

let fetchMock: ReturnType<typeof vi.fn>

function sentBodies(): Array<Record<string, unknown>> {
  return fetchMock.mock.calls
    .filter((c) => c[0] === '/api/track/event')
    .map((c) => JSON.parse(String((c[1] as RequestInit).body)))
}

beforeEach(() => {
  fetchMock = vi.fn(async () => new Response('{}'))
  vi.stubGlobal('fetch', fetchMock)
  window.localStorage.clear()
  window.history.replaceState(null, '', '/destiny?date=1990-01-01&time=08:00#top')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('trackFunnelEvent', () => {
  it('posts the type with the pathname only, as a keepalive beacon', () => {
    trackFunnelEvent('starter_offer_clicked', { source: 'low_notice', pack: 'starter' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/track/event')
    expect(init).toMatchObject({ method: 'POST', keepalive: true })
    expect(JSON.parse(String(init.body))).toEqual({
      type: 'starter_offer_clicked',
      path: '/destiny',
      source: 'low_notice',
      pack: 'starter',
    })
    expect(String(init.body)).not.toContain('1990')
  })

  it('never throws when fetch rejects', () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    expect(() => trackFunnelEvent('checkout_started')).not.toThrow()
  })
})

describe('claimOnce', () => {
  it('is true the first time for a key and false afterwards', () => {
    expect(claimOnce('k:1')).toBe(true)
    expect(claimOnce('k:1')).toBe(false)
    expect(claimOnce('k:2')).toBe(true)
  })
})

describe('modal events', () => {
  it('records credits_depleted_shown when the out-of-credits modal opens', () => {
    const { result } = renderHook(() => useCreditModal(), {
      wrapper: ({ children }) => <CreditModalProvider>{children}</CreditModalProvider>,
    })
    act(() => result.current.showDepleted())
    expect(sentBodies()).toEqual([{ type: 'credits_depleted_shown', path: '/destiny' }])
  })

  it('records login_prompt_shown with the context of an explicit prompt', () => {
    const { result } = renderHook(() => useLoginModal(), {
      wrapper: ({ children }) => <LoginModalProvider>{children}</LoginModalProvider>,
    })
    act(() => result.current.showLogin(undefined, 'counselor'))
    expect(sentBodies()).toEqual([
      { type: 'login_prompt_shown', path: '/destiny', context: 'counselor' },
    ])
  })

  it('records login_prompt_shown for a 401 signal, once while the prompt stays open', () => {
    renderHook(() => useLoginModal(), {
      wrapper: ({ children }) => <LoginModalProvider>{children}</LoginModalProvider>,
    })
    act(() => {
      window.dispatchEvent(
        new CustomEvent(CREDIT_MODAL_EVENT, { detail: { kind: 'guest', context: 'tarot' } })
      )
      window.dispatchEvent(
        new CustomEvent(CREDIT_MODAL_EVENT, { detail: { kind: 'guest', context: 'tarot' } })
      )
    })
    expect(sentBodies()).toEqual([
      { type: 'login_prompt_shown', path: '/destiny', context: 'tarot', source: 'api_401' },
    ])
  })
})
