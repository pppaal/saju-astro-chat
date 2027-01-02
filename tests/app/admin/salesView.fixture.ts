// MADE-UP numbers for the page "매출 AI". None of them comes from the real site.
import { labelCounts, UNREAD_PARTS } from '@/lib/sales/unread'
import type { ReachDay, ReachNetworkDay, ReachView } from '@/lib/social/reach/types'
import {
  COUNTED_IDS,
  FIRST_VALUES,
  LABELS,
  LABEL_STEPS,
  SALES_PRODUCTS,
  SALES_STEPS,
  SALES_WINDOWS,
  SITE_STEPS,
  type CardChange,
  type CardCount,
  type Count,
  type CountedId,
  type Label,
  type LabelCounts,
  type Leak,
  type MonthRow,
  type SalesPlan,
  type SalesProduct,
  type SalesReport,
  type SalesState,
  type SalesStep,
  type SalesView,
  type SiteStep,
  type ValueId,
  type WindowKey,
} from '@/lib/sales/types'
import { madeUpCounts, madeUpMonth } from '../../lib/sales/madeUpMonth'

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

/** Midnight in New York: an hour earlier in summer. */
const midnight = (date: string): string => `${date}T0${/-0[4-9]-/.test(date) ? 4 : 5}:00:00.000Z`
const day = (from: string, to: string, deadButtons = false) => ({
  from: midnight(from),
  to: midnight(to),
  deadButtons,
})

export const AT = '2027-01-26T08:20:00.000Z'

// came, got, pressed, signin, checkout, sold
const way = (...counts: Count[]) =>
  Object.fromEntries(LABEL_STEPS.map((step, i) => [step, counts[i] ?? 0])) as LabelCounts
const WAYS: Partial<Record<Label, LabelCounts>> = {
  toon_tarot: way(14, 5, 1, 1),
  toon_animals: way(22, 9, 1, 2),
  toon_sky: way(9, 3),
  product_year: way(6, 4, 1, 1, 1),
  bio: way(31, 12, 2, 3),
  search: way(118, 64, 3, 11, 1),
  other: way(47, 20, 1, 5),
  none: way(269, 131, 4, 21, 2),
}

const labelsOf = (ways: Partial<Record<Label, LabelCounts>>) =>
  Object.fromEntries(LABELS.map((label) => [label, ways[label] ?? labelCounts(0)])) as Record<
    Label,
    LabelCounts
  >

/** The parts of the report about ways in, paying and answers, all of them read. */
export const WAYS_IN: typeof UNREAD_PARTS = {
  labels: labelsOf(WAYS),
  labelDays: [
    { day: '2027-01-25', counts: { toon_animals: way(4, 2), search: way(6, 3), none: way(9, 4) } },
    { day: '2027-01-24', counts: { toon_tarot: way(2, 1), search: way(5, 2) } },
  ],
  inApp: { app: way(74, 29, 2, 9), browser: way(442, 219, 11, 35, 4) },
  openedOutside: 3,
  profileLink: { kind: 'path', path: '/free', landed: 12, visits: 31 },
  pay: {
    setup: { state: 'ok' },
    windows: { opened: 4, paid: 0, expired: 3, refused: 0 },
    pressed: 13,
    paidWithoutCredits: 0,
  },
  answers: { failed: 1, missing: 0 },
}

const network = (over: Partial<ReachNetworkDay>): ReachNetworkDay => ({
  planned: 3,
  posts: 3,
  views: null,
  reached: null,
  strangers: null,
  profile: null,
  followers: null,
  sends: null,
  ...over,
})

/** Sixteen days back from `last`: few views on Threads, more on Instagram, but hardly any per post. */
const sixteenDays = (last: string): ReachDay[] =>
  Array.from({ length: 16 }, (_, i) => {
    const date = new Date(Date.parse(last) - i * 86_400_000).toISOString().slice(0, 10)
    const wave = (i * 7) % 5
    return {
      day: date,
      instagram: network({
        views: 84 + wave * 6,
        reached: 52 + wave * 4,
        strangers: 48 + wave * 4,
        profile: 2 + (i % 2),
        followers: 23 - Math.floor(i / 4),
      }),
      threads: network({
        planned: 5,
        posts: 5,
        views: 38 + wave * 5,
        profile: i % 3 === 0 ? 1 : 0,
        followers: 6,
      }),
    }
  })
export const REACH: ReachView = {
  days: sixteenDays('2027-01-25'),
  threads: { planned: 5, limit: 6 },
  topicRefused: null,
  reached: {
    toon_tarot: 410,
    toon_animals: 530,
    toon_sky: 365,
    product_year: 120,
    text_year: 96,
    text_moon: 71,
  },
}

export function report(over: Partial<SalesReport> = {}): SalesReport {
  const cards = Object.fromEntries(
    COUNTED_IDS.map((id) => [id, { shown: 0, pressed: 0 }])
  ) as Record<CountedId, CardCount>
  // The card in the calendar changed the day before.
  cards.calendar_year = { shown: 11, pressed: 1 }
  cards.calendar_today = { shown: 158, pressed: 5 }
  cards.couple_today = { shown: 88, pressed: 21 }
  cards.daily_today = { shown: 64, pressed: 7 }
  cards.year_price = { shown: 104, pressed: 6 }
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
    ...WAYS_IN,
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
  week: '캘린더를 본 사람이 가장 많아서, 거기에 2027 미리보기를 보여 줘요.',
  pick: 'calendar_year',
  order: { id: 'card', counts: '본 사람 70명 가운데 2명이 갔어요.' },
  proposal: '',
  fromCode: [],
}

/** One change of our own start values. */
const started = (
  id: string,
  place: 'post_goal' | 'post_example' | 'year_top',
  to: ValueId,
  why: string,
  over: Partial<CardChange> = {}
): CardChange => ({
  id,
  at: '2027-01-04T06:10:20.000Z',
  place,
  from: FIRST_VALUES[place],
  to,
  why,
  start: true,
  ...over,
})

export function state(over: Partial<SalesState> = {}): SalesState {
  return {
    v: 1,
    cards: {
      ...FIRST_VALUES,
      calendar: 'calendar_year',
      post_goal: 'goal_year',
      post_example: 'ex_year',
      year_top: 'year_price',
    },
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
      started('s3', 'year_top', 'year_price', '값이 아래에 숨어 있어서요.', {
        verdict: {
          at: '2027-01-19T06:10:20.000Z',
          is: 'cannot_tell',
          because: 'numbers',
          before: { seen: 92, pressed: 3 },
          after: { seen: 104, pressed: 6 },
        },
      }),
      started('s2', 'post_example', 'ex_year', '우리가 파는 것을 보여 주는 글이 없어서요.'),
      started('s1', 'post_goal', 'goal_year', '글이 세 곳으로 흩어져 있어서요.'),
    ],
    fixed: [{ id: 'f1', at: '2027-01-05T09:00:00.000Z', what: 'threads_places' }],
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
    reach: REACH,
    months: [],
    yearOnSale: true,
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
      pay: { ...base.pay, windows: { opened: 5, paid: 1, expired: 3, refused: 0 } },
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
    state: state({ cards: FIRST_VALUES, changes: [], fixed: [], plan: null, lastRun: null }),
    reach: { ...REACH, days: [], reached: {} },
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
      inApp: { app: way(5, 2), browser: way(69, 31, 0, 3) },
      openedOutside: 0,
      profileLink: { kind: 'path', path: '/free', landed: 2, visits: 3 },
      pay: {
        setup: { state: 'ok' },
        windows: { opened: 0, paid: 0, expired: 0, refused: 0 },
        pressed: 2,
        paidWithoutCredits: 0,
      },
      leaks,
      cards,
      labels: labelsOf({ bio: way(3, 1), search: way(9, 4), none: way(62, 28, 0, 3) }),
      labelDays: [],
      daysWithoutSale: 'never',
      noSaleChance: 86,
    }),
  })
}

export const storeAway = (): SalesView =>
  view({ mode: 'no_store', state: null, spentUsd: null, months: 'unread' })

/** Paying is broken, and somebody paid without getting credits. */
export const payBroken = (): SalesView =>
  view({
    report: report({
      pay: {
        ...WAYS_IN.pay,
        setup: { state: 'fault', faults: ['currency', 'wallet_off'] },
        paidWithoutCredits: 1,
      },
    }),
    state: state({
      plan: {
        ...PLAN,
        order: { id: 'pay_broken', counts: '돈은 냈는데 크레딧이 안 들어간 사람이 1명이에요.' },
      },
    }),
  })

const MONTHS: MonthRow[] = (
  [
    ['2027-06', 1480, 690, 9, 2, 1998],
    ['2027-05', 1210, 545, 7, 1, 999],
    ['2027-04', 980, 431, 5, 1, 999],
    ['2027-03', 1105, 502, 6, 0, 0],
    ['2027-02', 860, 377, 4, 1, 199],
    ['2027-01', 516, 241, 4, 0, 0],
  ] as const
).map(([month, visitors, got, checkout, sales, cents]) =>
  madeUpMonth({
    month,
    at: '2027-07-05T06:10:00.000Z',
    whole: month !== '2027-01',
    deadButtons: month === '2027-01',
    goal: 'goal_calendar',
    counts: madeUpCounts({
      products: { year: { got } },
      site: { visitors, checkout, sales, cents },
    }),
    why: '캘린더를 본 사람이 가장 많아서, 글을 계속 캘린더로 보내요.',
    helped: '캘린더 아래 카드를 바꾼 뒤 누른 사람이 늘었어요.',
    failed: '커플 카드를 바꿨는데 누른 사람이 줄어서 되돌렸어요.',
    unclear: '글이 판매에 도움이 됐는지는 아직 몰라요.',
    order: { id: 'month_couple', counts: '커플 무료 결과를 본 사람이 64명이에요.' },
  })
)

/** July: six months are kept, and the orders were read today. */
export function halfYear(over: Partial<SalesView> = {}): SalesView {
  const at = '2027-07-13T08:20:00.000Z'
  return view({
    report: report({
      at,
      windows: {
        today: day('2027-07-13', '2027-07-14'),
        yesterday: day('2027-07-12', '2027-07-13'),
        last7: day('2027-07-06', '2027-07-13'),
        prev7: day('2027-06-29', '2027-07-06'),
        last28: day('2027-06-15', '2027-07-13'),
      },
      labelDays: [],
      daysWithoutSale: 9,
    }),
    reach: { ...REACH, days: sixteenDays('2027-07-12') },
    months: MONTHS,
    state: state({
      cards: { ...FIRST_VALUES, calendar: 'calendar_year', post_goal: 'goal_calendar' },
      changes: [
        started('m2', 'post_goal', 'goal_calendar', '캘린더를 본 사람이 가장 많아서요.', {
          at: '2027-07-05T06:10:20.000Z',
          start: undefined,
        }),
        {
          id: 'm1',
          at: '2027-05-17T06:10:20.000Z',
          place: 'calendar',
          from: 'calendar_today',
          to: 'calendar_year',
          why: '캘린더를 본 사람이 가장 많아서요.',
          verdict: {
            at: '2027-05-31T06:10:20.000Z',
            is: 'more',
            because: 'numbers',
            before: { seen: 310, pressed: 9 },
            after: { seen: 342, pressed: 31 },
          },
        },
      ],
      fixed: [],
      plan: { ...PLAN, at: '2027-07-12T06:11:00.000Z' },
      ordersReadAt: '2027-07-13T01:00:00.000Z',
      lastRun: { at: '2027-07-13T06:10:20.000Z', outcome: 'looked' },
    }),
    ...over,
  })
}
