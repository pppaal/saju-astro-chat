/**
 * 퍼널 이벤트 · 라벨 스키마(funnelEvents.ts) — 돈 경로 기준선(S0c).
 *
 * 라벨은 고정 값(팩 id · 표면 · 1..10 장)만, 이벤트마다 허용된 키만 남는다. 이벤트 이름과
 * 라벨 값 목록은 서버 z.enum 과 클라 타입이 같은 배열에서 나온다(trackFunnel.route.test 와 짝).
 */
import { describe, it, expect } from 'vitest'
import { CREDIT_PACKS } from '@/lib/config/pricing'
import {
  FUNNEL_EVENTS,
  FUNNEL_PACKS,
  FUNNEL_SURFACES,
  funnelSurfaceForPath,
  isFunnelPack,
  isFunnelSurface,
  pickFunnelLabels,
  type FunnelEvent,
} from '@/lib/metrics/funnelEvents'

const S0C_EVENTS = [
  'pricing.viewed',
  'pricing.pack_clicked',
  'checkout.started',
  'checkout.cancel_returned',
  'checkout.credits_arrived',
  'paywall.shown',
  'paywall.starter_clicked',
  'paywall.pack_clicked',
  'paywall.dismissed',
  'signin.shown',
  'signin.completed',
  'counselor.first_message',
  'counselor.suggested_chip',
  'tarot.spread_selected',
  'compat.compare_submitted',
] as const satisfies readonly FunnelEvent[]

describe('FUNNEL_EVENTS — S0c 기준선', () => {
  it('brief §5 S0c 의 15 개 이벤트가 모두 allowlist 에 있다', () => {
    for (const event of S0C_EVENTS) expect(FUNNEL_EVENTS).toContain(event)
  })

  it('중복 없음 (카운터 이름이 겹치지 않는다)', () => {
    expect(new Set(FUNNEL_EVENTS).size).toBe(FUNNEL_EVENTS.length)
  })

  it('이벤트 이름은 소문자 점 표기 — 사용자 값이 끼어들 자리가 없다', () => {
    for (const event of FUNNEL_EVENTS) expect(event).toMatch(/^[a-z0-9_]+(\.[a-z0-9_]+)+$/)
  })
})

describe('라벨 값 목록', () => {
  it('팩 목록은 pricing.ts(SSOT)의 팩 id 그대로', () => {
    expect([...FUNNEL_PACKS].sort()).toEqual(Object.keys(CREDIT_PACKS).sort())
  })

  it('표면 목록은 고정 · 중복 없음', () => {
    expect(new Set(FUNNEL_SURFACES).size).toBe(FUNNEL_SURFACES.length)
    expect(FUNNEL_SURFACES).toContain('paywall')
    expect(FUNNEL_SURFACES).toContain('pricing')
  })

  it('isFunnelPack / isFunnelSurface 는 목록 밖 값을 거른다', () => {
    expect(isFunnelPack('starter')).toBe(true)
    expect(isFunnelPack('giant')).toBe(false)
    expect(isFunnelPack(null)).toBe(false)
    expect(isFunnelSurface('counselor')).toBe(true)
    expect(isFunnelSurface('/destiny-counselor')).toBe(false)
    expect(isFunnelSurface(3)).toBe(false)
  })
})

describe('이벤트별 허용 라벨 (pickFunnelLabels)', () => {
  const ALL = { pack: 'mini', surface: 'other', cards: 1 } as const

  it('어느 이벤트든 남는 키는 pack · surface · cards 중 일부뿐', () => {
    for (const event of FUNNEL_EVENTS) {
      const kept = pickFunnelLabels(event, ALL) ?? {}
      for (const key of Object.keys(kept)) expect(['pack', 'surface', 'cards']).toContain(key)
    }
  })

  it('brief 가 정한 라벨: checkout.started {pack, surface}, tarot 장수, 팩 선택 {pack}', () => {
    expect(Object.keys(pickFunnelLabels('checkout.started', ALL) ?? {})).toEqual([
      'pack',
      'surface',
    ])
    expect(pickFunnelLabels('tarot.spread_selected', ALL)).toEqual({ cards: 1 })
    expect(pickFunnelLabels('pricing.pack_clicked', ALL)).toEqual({ pack: 'mini' })
    expect(pickFunnelLabels('paywall.shown', ALL)).toEqual({ surface: 'other' })
    expect(pickFunnelLabels('signin.completed', ALL)).toEqual({ surface: 'other' })
  })

  it('예전 이벤트(무료 퍼널 · v9 홈)는 라벨 없이 그대로', () => {
    for (const event of [
      'home.cta_clicked',
      'compat_free.report_viewed',
      'pricing.viewed',
    ] as const)
      expect(pickFunnelLabels(event, ALL)).toBeUndefined()
  })

  it('허용 키만 남기고, 남는 게 없으면 undefined', () => {
    expect(
      pickFunnelLabels('checkout.started', { pack: 'plus', surface: 'pricing', cards: 3 })
    ).toEqual({ pack: 'plus', surface: 'pricing' })
    expect(pickFunnelLabels('paywall.shown', { pack: 'plus' })).toBeUndefined()
    expect(pickFunnelLabels('tarot.spread_selected', { cards: 7 })).toEqual({ cards: 7 })
  })
})

describe('funnelSurfaceForPath — 경로 → 표면 (경로 · 쿼리는 보내지 않는다)', () => {
  it.each([
    ['/', 'home'],
    ['/destiny-counselor', 'counselor'],
    ['/destiny-counselor?q=hello', 'counselor'],
    ['/compatibility/free', 'compat_free'],
    ['/compatibility/counselor', 'compat'],
    ['/compatibility', 'compat'],
    ['/tarot', 'tarot'],
    ['/tarot/love/past-present-future', 'tarot'],
    ['/pricing', 'pricing'],
    ['/calendar', 'calendar'],
    ['/destiny', 'life'],
    ['/integrated-report', 'report'],
    ['/profile', 'other'],
    ['/destinyx', 'other'],
    ['', 'other'],
  ])('%s → %s', (path, surface) => {
    expect(funnelSurfaceForPath(path)).toBe(surface)
  })

  it('경로를 모르면(null · undefined) other', () => {
    expect(funnelSurfaceForPath(null)).toBe('other')
    expect(funnelSurfaceForPath(undefined)).toBe('other')
  })
})
