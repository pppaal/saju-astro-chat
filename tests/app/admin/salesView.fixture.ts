// MADE-UP numbers for the page "매출 AI". None of them comes from the real site.
import { UNREAD_PARTS } from '@/lib/sales/unread'
import {
  COUNTED_IDS,
  FIRST_VALUES,
  SALES_PRODUCTS,
  SALES_STEPS,
  SALES_WINDOWS,
  SITE_STEPS,
  type CardCount,
  type Count,
  type CountedId,
  type Leak,
  type SalesPlan,
  type SalesProduct,
  type SalesReport,
  type SalesState,
  type SalesStep,
  type SalesView,
  type SiteStep,
  type WindowKey,
} from '@/lib/sales/types'

type Steps = Record<SalesStep, Count>
type Site = Record<SiteStep, Count>

// came, got, pressed, signin, stopped, unclear, inapp, no_credits, checkout, used, used_paid, sold
const row = (...counts: Count[]) =>
  Object.fromEntries(SALES_STEPS.map((step, i) => [step, counts[i] ?? 0])) as Steps
// visitors, members, checkout, buyers, sales, cents
const site = (...counts: Count[]) =>
  Object.fromEntries(SITE_STEPS.map((step, i) => [step, counts[i] ?? 0])) as Site
const perWindow = <T>(make: (key: WindowKey) => T) =>
  Object.fromEntries(SALES_WINDOWS.map((key) => [key, make(key)])) as Record<WindowKey, T>

/** About a quarter of the 28 days, so the windows stay plausible beside each other. */
const quarter = (steps: Steps): Steps =>
  row(
    ...SALES_STEPS.map((s) => (typeof steps[s] === 'number' ? Math.floor(steps[s] / 4) : steps[s]))
  )

const MONTH: Record<SalesProduct, Steps> = {
  tarot: row(212, 'new', 41, 33, 18, 2, 4, 6, 1, 14, 0, 0),
  year: row(187, 96, 4, 3, 2, 0, 1, 1, 1, 1, 0, 0),
  couple: row(143, 88, 23, 19, 15, 1, 6, 2, 0, 3, 0, 0),
  counselor: row(96, 'none', 44, 36, 30, 0, 8, 5, 1, 7, 1, 0),
  calendar: row(268, 171, 38, 12, 7, 0, 2, 0, 0, 'none', 'none', 0),
}
const LEAKS: Record<SalesProduct, Leak> = {
  tarot: { kind: 'few', at: 'checkout', from: 6, fineBefore: true },
  year: { kind: 'leak', at: 'pressed', from: 96, to: 4, share: 0.1 },
  couple: { kind: 'few', at: 'signin', from: 18, fineBefore: true },
  counselor: { kind: 'leak', at: 'signin', from: 36, to: 6, share: 0.3 },
  calendar: { kind: 'ok' },
}

const day = (from: string, to: string, deadButtons = false) => ({
  from: `${from}T05:00:00.000Z`,
  to: `${to}T05:00:00.000Z`,
  deadButtons,
})

export const AT = '2027-01-26T08:20:00.000Z'

export function report(over: Partial<SalesReport> = {}): SalesReport {
  const cards = Object.fromEntries(
    COUNTED_IDS.map((id) => [id, { shown: 0, pressed: 0 }])
  ) as Record<CountedId, CardCount>
  // The card in the calendar changed the day before.
  cards.calendar_year = { shown: 11, pressed: 1 }
  cards.calendar_today = { shown: 158, pressed: 5 }
  cards.couple_today = { shown: 88, pressed: 21 }
  cards.daily_today = { shown: 64, pressed: 7 }
  return {
    at: AT,
    windows: {
      today: day('2027-01-26', '2027-01-27'),
      yesterday: day('2027-01-25', '2027-01-26'),
      last7: day('2027-01-19', '2027-01-26'),
      prev7: day('2027-01-12', '2027-01-19'),
      last28: day('2026-12-29', '2027-01-26', true),
    },
    products: Object.fromEntries(
      SALES_PRODUCTS.map((product) => [
        product,
        perWindow((key) => (key === 'last28' ? MONTH[product] : quarter(MONTH[product]))),
      ])
    ) as SalesReport['products'],
    site: {
      today: site(11, 0, 0, 0, 0, 0),
      yesterday: site(19, 1, 0, 0, 0, 0),
      last7: site(138, 5, 2, 0, 0, 0),
      prev7: site(121, 4, 1, 0, 0, 0),
      last28: site(516, 17, 4, 0, 0, 0),
    },
    unknownSales: perWindow(() => 0),
    unpricedSales: perWindow(() => 0),
    leaks: LEAKS,
    cards,
    ...UNREAD_PARTS,
    recentSales: [],
    daysWithoutSale: 26,
    noSaleChance: 50,
    ...over,
  }
}

export const PLAN: SalesPlan = {
  at: '2027-01-25T06:11:00.000Z',
  reason: 'weekly',
  stuck:
    '2027 리포트에서 가장 많은 사람이 멈춘 것 같아요. 무료 결과를 96명이 봤는데, 다음 단계로 간 사람은 4명이에요.',
  cause: '무료 결과 끝에서 다음에 무엇을 할 수 있는지 잘 안 보이는 것 같아요.',
  week: '휴대폰으로 2027 미리보기를 끝까지 내려가 보고, 다음에 누를 버튼이 바로 보이는지 봐 주세요.',
  pick: 'calendar_year',
  order: null,
  proposal:
    '2027 무료 미리보기의 맨 끝을 고쳐 주세요.\n\n휴대폰 크기로 열어 끝까지 내려가 보고, 다음에 누를 버튼이 한눈에 보이게 해 주세요. 버튼 위에는 전체 리포트에서 무엇을 더 볼 수 있는지 한 줄로 적어 주세요.\n\n고치기 전과 뒤의 화면을 나란히 보여 주면 다 된 거예요. 가격, 크레딧, 결제, 환불, 로그인 규칙은 바꾸지 말고, 다 만든 뒤 화면을 먼저 보여 주세요.',
  fromCode: [],
}

export function state(over: Partial<SalesState> = {}): SalesState {
  return {
    v: 1,
    cards: { ...FIRST_VALUES, calendar: 'calendar_year' },
    startedAt: '2027-01-04T06:10:20.000Z',
    changes: [
      {
        id: 'c2',
        at: '2027-01-25T06:12:00.000Z',
        place: 'calendar',
        from: 'calendar_today',
        to: 'calendar_year',
        why: '캘린더를 본 사람이 가장 많아서요.',
      },
      {
        id: 'c1',
        at: '2027-01-11T06:12:00.000Z',
        place: 'couple',
        from: 'couple_today',
        to: 'couple_start',
        why: '무엇을 물을지 모르는 사람이 있을 것 같아서요.',
        undoneAt: '2027-01-13T02:00:00.000Z',
      },
    ],
    fixed: [],
    pauses: [],
    plan: PLAN,
    orders: [],
    ordersReadAt: null,
    lastRun: { at: '2027-01-26T06:10:20.000Z', outcome: 'looked' },
    ...over,
  }
}

/** A normal week without a sale. */
export function view(over: Partial<SalesView> = {}): SalesView {
  return {
    mode: 'on',
    state: state(),
    spentUsd: { day: 0, month: 1.18 },
    report: report(),
    reach: null,
    months: [],
    ...over,
  }
}

/** One sale in the last seven days. */
export function saleWeek(): SalesView {
  const base = report()
  const sold = (key: WindowKey, steps: Steps): Steps =>
    key === 'last7' || key === 'last28'
      ? { ...steps, checkout: 3, used: 2, used_paid: 1, sold: 1 }
      : steps
  return view({
    report: report({
      site: {
        ...base.site,
        last7: site(164, 7, 3, 1, 1, 999),
        last28: site(542, 19, 5, 1, 1, 999),
      },
      products: {
        ...base.products,
        year: perWindow((key) => sold(key, base.products.year[key])),
      },
      daysWithoutSale: 2,
      noSaleChance: 44,
    }),
  })
}

/** Nothing has run yet, and only a few people came. */
export function firstDay(): SalesView {
  const month: Record<SalesProduct, Steps> = {
    tarot: row(19, 'new', 4, 3, 3),
    year: row(27, 12, 1, 1, 1),
    couple: row(14, 9, 2, 2, 1),
    counselor: row(11, 'none', 5, 4, 4),
    calendar: row(28, 16, 3, 1, 1, 0, 0, 0, 0, 'none', 'none'),
  }
  const leaks = Object.fromEntries(
    SALES_PRODUCTS.map((p) => [
      p,
      {
        kind: 'few',
        at: typeof month[p].got === 'number' ? 'got' : 'pressed',
        from: month[p].came,
        fineBefore: false,
      },
    ])
  ) as Record<SalesProduct, Leak>
  const cards = report().cards
  for (const id of Object.keys(cards) as CountedId[]) cards[id] = { shown: 'new', pressed: 'new' }
  return view({
    state: state({ cards: FIRST_VALUES, changes: [], plan: null, lastRun: null }),
    spentUsd: { day: 0, month: 0 },
    report: report({
      at: '2027-01-03T02:00:00.000Z',
      windows: {
        today: day('2027-01-02', '2027-01-03'),
        yesterday: day('2027-01-01', '2027-01-02'),
        last7: day('2026-12-26', '2027-01-02', true),
        prev7: day('2026-12-19', '2026-12-26'),
        last28: day('2026-12-05', '2027-01-02', true),
      },
      products: Object.fromEntries(
        SALES_PRODUCTS.map((product) => [
          product,
          perWindow((key) => (key === 'last28' ? month[product] : quarter(month[product]))),
        ])
      ) as SalesReport['products'],
      site: {
        today: site(5),
        yesterday: site(6),
        last7: site(31, 1),
        prev7: site(22, 2),
        last28: site(74, 3),
      },
      leaks,
      cards,
      daysWithoutSale: 'never',
      noSaleChance: 86,
    }),
  })
}

export const storeAway = (): SalesView => view({ mode: 'no_store', state: null, spentUsd: null })
