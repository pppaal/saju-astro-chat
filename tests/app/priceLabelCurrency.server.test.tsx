// tests/app/priceLabelCurrency.server.test.tsx
//
// 'Credits from …' 통화 == 결제 통화(PR 본문 A22).
//
// 홈(/) · 인생 흐름(/destiny) · 캘린더(/calendar)의 가격 줄은 예전에 currencyForLocale(locale)로
// 통화를 골라, 영어 전용(오너 결정 20)에선 늘 '$4.99' 를 그렸다. 그런데 /pricing 과 /api/checkout 은
// resolveCheckoutCurrency(locale)를 써서 USD Stripe Price(STRIPE_PRICE_CREDIT_*_USD)가 여섯 팩
// 전부에 없으면 KRW 로 폴백한다 — 홈은 '$', 요금제와 결제창은 '₩' 가 됐다.
//
// 이제 세 서버 페이지가 resolveCheckoutCurrency 로 통화를 확정해 클라이언트에 내려준다. 여기서는
// 환경변수 세 갈래(USD 없음 · 여섯 다 · 하나 빠짐)마다 각 페이지가 내려준 통화와 그 통화의 라벨이
// /pricing 이 보여 주는 통화 · 금액, 그리고 /api/checkout 이 청구하는 통화와 같은지 본다.
// 로케일 스위치는 기본값(영어 전용) 그대로 — 실제 배포 상태다.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { creditsFromLabel, packAmount, cheapestRegularPack } from '@/lib/config/pricing'
import type { Currency } from '@/lib/config/pricing'

// ── 서버 페이지 주변 목: 클라이언트 트리는 props 만 받는 빈 컴포넌트로, 엔진 · DB 는 막는다. ──
vi.mock('next/headers', () => ({ headers: async () => new Map() }))
vi.mock('@/i18n/server', () => ({
  detectServerLocale: vi.fn(async () => 'en'),
  getServerI18n: vi.fn(async () => ({ locale: 'en', messages: {} })),
  getServerTranslation: vi.fn(() => ''),
}))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn() }))
vi.mock('@/components/v9/server/V9Root', () => ({
  default: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('@/app/(main)/home/homeDial', () => ({
  buildHomeDial: vi.fn(() => ({ dial: { en: {}, ko: {} }, backYear: { ganji: '', year: 0 } })),
}))
vi.mock('@/app/(main)/MainPageClient', () => ({ default: () => null }))
vi.mock('@/app/pricing/PricingPageClient', () => ({ default: () => null }))
vi.mock('@/app/destiny/LifeFlow', () => ({ default: () => null }))
vi.mock('@/app/calendar/CalendarClient', () => ({ default: () => null }))
vi.mock('@/app/calendar/birth-required', () => ({ default: () => null }))
vi.mock('@/components/birth/BirthGate', () => ({ default: () => null }))
vi.mock('@/components/push/DailyFortunePushBanner', () => ({ default: () => null }))
vi.mock('@/lib/calendar-view/lifetimeViewModel', () => ({
  buildLifetimeViewModel: vi.fn(() => ({})),
}))
vi.mock('@/lib/calendar-view/monthViewModel', () => ({ buildMonthViewModel: vi.fn(() => ({})) }))
vi.mock('@/lib/calendar-view/dayViewModel', () => ({ buildDayViewModel: vi.fn(() => ({})) }))
vi.mock('@/app/calendar/loadTierData', () => {
  const base = {
    kind: 'ok' as const,
    lang: 'en' as const,
    topbar: { ilganHanja: '壬' },
    user: { sex: '여', ilgan: { hanja: '壬' } },
    birthStamp: { birthDate: '1997-03-21', birthTime: '14:30', city: 'Seoul' },
  }
  return {
    BIRTH_QUERY_KEYS: [],
    hasBirthQuery: vi.fn(() => false),
    parseBirthOverride: vi.fn(() => null),
    loadLifetimeData: vi.fn(async () => ({ ...base, lifetime: {}, todayIso: '2026-11-29' })),
    loadTierData: vi.fn(async () => ({ ...base, month: {}, day: { isMinor: false } })),
  }
})

const PACKS = ['STARTER', 'MINI', 'STANDARD', 'PLUS', 'MEGA', 'ULTIMATE'] as const
const KRW_ENV = PACKS.map((p) => `STRIPE_PRICE_CREDIT_${p}`)
const USD_ENV = PACKS.map((p) => `STRIPE_PRICE_CREDIT_${p}_USD`)
const allKrw = () => Object.fromEntries(KRW_ENV.map((k) => [k, `price_${k.toLowerCase()}`]))
const allUsd = () => Object.fromEntries(USD_ENV.map((k) => [k, `price_${k.toLowerCase()}`]))

/** prices.ts 는 모듈 로드 시 env 를 읽는다 — env 를 심고 모듈을 새로 불러온다. */
async function loadWithEnv(env: Record<string, string>) {
  vi.resetModules()
  for (const k of [...KRW_ENV, ...USD_ENV]) vi.stubEnv(k, '')
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
  const [prices, home, pricing, destiny, calendar] = await Promise.all([
    import('@/lib/payments/prices'),
    import('@/app/(main)/page'),
    import('@/app/pricing/page'),
    import('@/app/destiny/page'),
    import('@/app/calendar/page'),
  ])
  return { prices, home, pricing, destiny, calendar }
}

/** 렌더하지 않고 엘리먼트 트리에서 첫 `currency`/`usdEnabled` prop 을 찾는다. */
function findProp<T>(node: ReactNode, key: string): T | undefined {
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = findProp<T>(n, key)
      if (hit !== undefined) return hit
    }
    return undefined
  }
  if (!isValidElement(node)) return undefined
  const props = (node as ReactElement<Record<string, unknown>>).props
  if (key in props) return props[key] as T
  return findProp<T>(props.children as ReactNode, key)
}

/** /pricing 이 그리는 통화(PricingPageClient: `isKo || !usdEnabled ? KRW : USD`, 영어 전용이라 isKo=false). */
const pricingDisplayCurrency = (usdEnabled: boolean): Currency => (usdEnabled ? 'USD' : 'KRW')
/** /pricing 그리드의 금액 표기(PricingPageClient formatKrw · formatUsd). */
const pricingMoney = (value: number, currency: Currency) =>
  currency === 'KRW' ? `₩${value.toLocaleString('ko-KR')}` : `$${value.toFixed(2)}`

async function surfaces(env: Record<string, string>) {
  const { prices, home, pricing, destiny, calendar } = await loadWithEnv(env)
  const sp = { searchParams: Promise.resolve({}) }
  const homeEl = await home.default()
  const pricingEl = await pricing.default()
  const destinyEl = await destiny.default(sp)
  const calendarEl = await calendar.default(sp)
  const usdEnabled = findProp<boolean>(pricingEl, 'usdEnabled')
  expect(typeof usdEnabled).toBe('boolean')
  return {
    checkout: prices.resolveCheckoutCurrency('en'),
    pricing: pricingDisplayCurrency(usdEnabled!),
    home: findProp<Currency>(homeEl, 'currency'),
    destiny: findProp<Currency>(destinyEl, 'currency'),
    calendar: findProp<Currency>(calendarEl, 'currency'),
  }
}

function expectAllSame(s: Awaited<ReturnType<typeof surfaces>>, want: Currency) {
  expect(s).toEqual({ checkout: want, pricing: want, home: want, destiny: want, calendar: want })
  // 라벨 = /pricing 그리드에 찍히는 그 팩의 금액(같은 통화 · 같은 숫자).
  const mini = cheapestRegularPack()
  expect(creditsFromLabel('en', want)).toBe(pricingMoney(packAmount(mini.id, want), want))
}

beforeEach(() => {
  vi.resetModules()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe("'Credits from …' 통화 == /pricing == /api/checkout (A22)", () => {
  it('USD Price 가 없으면 — 영어 화면도 세 페이지 모두 KRW(₩5,900)', async () => {
    const s = await surfaces(allKrw())
    expectAllSame(s, 'KRW')
    expect(creditsFromLabel('en', s.home!)).toBe('₩5,900')
  })

  it('USD Price 가 여섯 팩 전부에 있으면 — USD($4.99)', async () => {
    const s = await surfaces({ ...allKrw(), ...allUsd() })
    expectAllSame(s, 'USD')
    expect(creditsFromLabel('en', s.home!)).toBe('$4.99')
  })

  it('USD Price 가 하나라도 빠지면 — KRW (isCheckoutCurrencySupported 의 all-or-nothing)', async () => {
    const partial = { ...allKrw(), ...allUsd() }
    delete partial.STRIPE_PRICE_CREDIT_MEGA_USD
    const s = await surfaces(partial)
    const { prices } = await loadWithEnv(partial)
    expect(prices.isCheckoutCurrencySupported('USD')).toBe(false)
    expectAllSame(s, 'KRW')
  })
})
