/**
 * 페이지를 건너는 퍼널 표식(funnelMarkers.ts) — S0c.
 *
 * Stripe · Google OAuth 를 거쳐 돌아오는 단계는 출발 쪽이 sessionStorage 에 작은 표식(팩 id ·
 * 표면 · 시각)을 남기고 돌아온 쪽이 한 번 꺼낸다. 표식은 한 번만 쓰이고, 만료되며, 값은 고정
 * 목록으로 다시 검증된다. 서버로는 trackFunnel 의 라벨만 간다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const trackFunnel = vi.fn()
vi.mock('@/lib/metrics/trackFunnel', () => ({
  trackFunnel: (...a: unknown[]) => trackFunnel(...a),
}))

import {
  claimArrivalOnce,
  markSigninStarted,
  recordCheckoutCancelReturn,
  recordCheckoutStarted,
  takeCheckoutMarker,
  takeSigninMarker,
} from '@/lib/metrics/funnelMarkers'

const T0 = Date.UTC(2026, 10, 30, 12, 0, 0)
/** 표식 수명(funnelMarkers 의 TTL_MS) — 1시간. */
const TTL_MS = 60 * 60 * 1000

beforeEach(() => {
  trackFunnel.mockReset()
  window.sessionStorage.clear()
  window.localStorage.clear()
})

describe('체크아웃 표식', () => {
  it('recordCheckoutStarted — checkout.started {pack, surface} 를 쏘고 표식을 남긴다', () => {
    recordCheckoutStarted('starter', 'paywall', T0)
    expect(trackFunnel).toHaveBeenCalledWith('checkout.started', {
      pack: 'starter',
      surface: 'paywall',
    })
    const raw = window.sessionStorage.getItem('dp_funnel_checkout')
    expect(JSON.parse(raw ?? '{}')).toEqual({ pack: 'starter', surface: 'paywall', ts: T0 })
  })

  it('표식은 한 번만 꺼낸다', () => {
    recordCheckoutStarted('plus', 'pricing', T0)
    expect(takeCheckoutMarker(T0 + 1000)).toEqual({ pack: 'plus', surface: 'pricing' })
    expect(takeCheckoutMarker(T0 + 2000)).toBeNull()
  })

  it('만료된 표식 · 깨진 값 · 목록 밖 값은 버린다', () => {
    recordCheckoutStarted('mini', 'pricing', T0)
    expect(takeCheckoutMarker(T0 + TTL_MS + 1)).toBeNull()

    window.sessionStorage.setItem('dp_funnel_checkout', '{not json')
    expect(takeCheckoutMarker(T0)).toBeNull()

    window.sessionStorage.setItem(
      'dp_funnel_checkout',
      JSON.stringify({ pack: 'giant', surface: 'https://evil', ts: T0 })
    )
    expect(takeCheckoutMarker(T0)).toEqual({})
  })

  it('취소 복귀 — 표식이 남은 채 /success 가 아닌 곳에 오면 checkout.cancel_returned 한 번', () => {
    recordCheckoutStarted('standard', 'paywall', T0)
    trackFunnel.mockReset()
    expect(recordCheckoutCancelReturn('/pricing', T0 + 60_000)).toBe(true)
    expect(trackFunnel).toHaveBeenCalledWith('checkout.cancel_returned', {
      pack: 'standard',
      surface: 'paywall',
    })
    // 두 번째 로드에선 표식이 없다.
    expect(recordCheckoutCancelReturn('/pricing', T0 + 61_000)).toBe(false)
    expect(trackFunnel).toHaveBeenCalledTimes(1)
  })

  it('/success 에선 취소로 세지 않고 표식도 건드리지 않는다(/success 가 직접 꺼낸다)', () => {
    recordCheckoutStarted('standard', 'pricing', T0)
    trackFunnel.mockReset()
    expect(recordCheckoutCancelReturn('/success', T0 + 1000)).toBe(false)
    expect(trackFunnel).not.toHaveBeenCalled()
    expect(takeCheckoutMarker(T0 + 2000)).toEqual({ pack: 'standard', surface: 'pricing' })
  })

  it('표식이 없으면 아무 일도 없다', () => {
    expect(recordCheckoutCancelReturn('/pricing', T0)).toBe(false)
    expect(trackFunnel).not.toHaveBeenCalled()
  })
})

describe('로그인 표식', () => {
  it('모달에서 떠난 로그인만 표식이 있고, 한 번만 꺼낸다', () => {
    expect(takeSigninMarker(T0)).toBeNull()
    markSigninStarted('counselor', T0)
    expect(takeSigninMarker(T0 + 5000)).toEqual({ surface: 'counselor' })
    expect(takeSigninMarker(T0 + 6000)).toBeNull()
  })

  it('만료된 로그인 표식은 버린다', () => {
    markSigninStarted('tarot', T0)
    expect(takeSigninMarker(T0 + TTL_MS + 1)).toBeNull()
  })
})

describe('claimArrivalOnce — 같은 결제를 두 번 세지 않는다', () => {
  it('같은 키는 처음 한 번만 true', () => {
    expect(claimArrivalOnce('cs_test_123')).toBe(true)
    expect(claimArrivalOnce('cs_test_123')).toBe(false)
    expect(claimArrivalOnce('cs_test_456')).toBe(true)
  })
})

describe('분석 거부 — 기기에 표식을 남기지 않는다(비콘은 기존 퍼널 이벤트와 같은 경로)', () => {
  it('배너에서 거부했으면 checkout.started 는 쏘되 표식은 없다', () => {
    window.localStorage.setItem('destinypal-consent', 'denied')
    recordCheckoutStarted('mini', 'pricing', T0)
    expect(trackFunnel).toHaveBeenCalledWith('checkout.started', {
      pack: 'mini',
      surface: 'pricing',
    })
    expect(window.sessionStorage.getItem('dp_funnel_checkout')).toBeNull()
    markSigninStarted('counselor', T0)
    expect(window.sessionStorage.getItem('dp_funnel_signin')).toBeNull()
    expect(claimArrivalOnce('cs_denied')).toBe(true)
    expect(window.sessionStorage.length).toBe(0)
  })

  it('거부 전에 남은 표식도 꺼내지 않는다(취소 복귀로 세지 않는다)', () => {
    recordCheckoutStarted('mini', 'pricing', T0)
    trackFunnel.mockReset()
    window.localStorage.setItem('destinypal-consent', 'denied')
    expect(recordCheckoutCancelReturn('/pricing', T0 + 1000)).toBe(false)
    expect(trackFunnel).not.toHaveBeenCalled()
  })

  it('동의했거나 아직 안 골랐으면 표식을 쓴다', () => {
    window.localStorage.setItem('destinypal-consent', 'granted')
    recordCheckoutStarted('mini', 'pricing', T0)
    expect(window.sessionStorage.getItem('dp_funnel_checkout')).not.toBeNull()
  })

  it('ConsentProvider 의 deny() 가 쓰는 키와 같은 키를 본다', async () => {
    const React = await import('react')
    const { render, act, cleanup } = await import('@testing-library/react')
    const { ConsentProvider, useConsent } = await import('@/contexts/ConsentContext')
    let deny: (() => void) | null = null
    function Grab() {
      deny = useConsent().deny
      return null
    }
    render(React.createElement(ConsentProvider, null, React.createElement(Grab)))
    await act(async () => {
      deny?.()
    })
    recordCheckoutStarted('plus', 'paywall', T0)
    expect(window.sessionStorage.getItem('dp_funnel_checkout')).toBeNull()
    cleanup()
  })
})
