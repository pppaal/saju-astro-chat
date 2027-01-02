// The longest request there can be: every list full, every number large, every note shown. All of it is made up.
import type { Allowed } from '@/lib/sales/allowed'
import type { MonthInput } from '@/lib/sales/month'
import type { FactsInput } from '@/lib/sales/prompt'
import { labelCounts } from '@/lib/sales/unread'
import {
  COUNTED_IDS,
  LABELS,
  LABEL_STEPS,
  MAX_ORDERS,
  PLACES,
  SALES_PRODUCTS,
  SALES_STEPS,
  SALES_WINDOWS,
  SITE_STEPS,
  VALUES_AT,
  type CardChange,
  type FixedChange,
  type MonthCounts,
  type MonthOrderId,
  type MonthRow,
  type OrderId,
  type ValueId,
} from '@/lib/sales/types'
import { MONTH_ORDERS, WORK_ORDERS, type OrderChoice } from '@/lib/sales/workOrders'
import { madeUpReport } from './madeUpReport'
import { madeUpState } from './madeUpState'

const NOW = new Date('2027-03-08T11:10:00Z')
const MANY = 1_234_567
const each = <K extends string, V>(keys: readonly K[], value: V) =>
  Object.fromEntries(keys.map((key) => [key, value])) as Record<K, V>

const counts: MonthCounts = {
  products: each(SALES_PRODUCTS, each(SALES_STEPS, MANY)),
  site: each(SITE_STEPS, MANY),
  labels: each(LABELS, each(LABEL_STEPS, MANY)),
}
/** The longest of each place's names. */
const changes: CardChange[] = Array.from({ length: 60 }, (_, i) => {
  const place = PLACES[i % PLACES.length]
  const [from, to] = [...VALUES_AT[place]].slice(-2) as ValueId[]
  return {
    id: `c${i}`,
    at: '2027-02-10T11:10:00Z',
    undoneAt: '2027-02-20T11:10:00Z',
    place,
    from,
    to,
    why: '가'.repeat(240),
    start: true,
    verdict: {
      at: '2027-02-20T11:10:00Z',
      is: 'cannot_tell',
      because: 'nothing_before',
      before: { seen: MANY, pressed: MANY },
      after: { seen: MANY, pressed: MANY },
    },
  }
})
const fixed: FixedChange[] = Array.from({ length: 20 }, (_, i) => ({
  id: `f${i}`,
  at: '2027-02-10T11:10:00Z',
  undoneAt: '2027-02-20T11:10:00Z',
  what: 'text_stopped',
}))
const state = madeUpState({
  startedAt: '2027-01-04T06:10:00Z',
  changes,
  fixed,
  orders: Array.from({ length: MAX_ORDERS }, () => ({
    at: '2027-02-10T11:10:00Z',
    id: 'after_goat' as const,
  })),
})

const report = madeUpReport(NOW, {
  products: each(SALES_PRODUCTS, each(SALES_WINDOWS, each(SALES_STEPS, MANY))),
  site: each(SALES_WINDOWS, each(SITE_STEPS, MANY)),
  leaks: each(SALES_PRODUCTS, { kind: 'leak', at: 'signin', from: MANY, to: MANY, share: 0.3 }),
  cards: each(COUNTED_IDS, { shown: MANY, pressed: MANY }),
  labels: each(LABELS, labelCounts(MANY)),
  pay: {
    setup: {
      state: 'fault',
      faults: ['price_missing', 'currency', 'amount', 'price_off', 'test_mode', 'wallet_off'],
    },
    windows: { opened: MANY, paid: MANY, expired: MANY, refused: MANY },
    pressed: MANY,
    paidWithoutCredits: MANY,
  },
  daysWithoutSale: MANY,
  noSaleChance: 99,
})
for (const window of Object.values(report.windows)) window.deadButtons = true
for (const key of SALES_WINDOWS) {
  report.unknownSales[key] = MANY
  report.unpricedSales[key] = MANY
}
report.site.last7.visitors = 499
report.inApp = { app: labelCounts(MANY), browser: labelCounts(MANY) }
report.openedOutside = MANY
report.profileLink = {
  kind: 'path',
  path: '/a-path-that-is-rather-long/for-a-page',
  landed: MANY,
  visits: MANY,
}
report.answers = { failed: MANY, missing: MANY }

/** Every value of every place at once, which the rules never allow. */
const allowed: Allowed[] = PLACES.flatMap((place) =>
  [...VALUES_AT[place]].map((card) => ({ place, card: card as ValueId }))
).map((choice, i) => ({ n: i + 1, ...choice }))

const SENTENCE = `지난 28일 동안 로그인 창을 본 사람은 ${MANY}명, 그날 로그인한 사람은 ${MANY}명이에요.`
/** All of them at once; the rules stop at three. */
const choices = <I extends OrderId | MonthOrderId>(ids: readonly I[]) =>
  ids.map((id, i) => ({ n: i + 1, id, counts: SENTENCE }))

export const LONGEST_WEEK: FactsInput = {
  report,
  state,
  allowed,
  orders: choices(Object.keys(WORK_ORDERS) as OrderId[]) as OrderChoice[],
  yearOnSale: true,
  reason: 'dry',
  now: NOW,
}

const row = (month: string): MonthRow => ({
  month,
  at: '2027-02-01T11:10:00Z',
  whole: true,
  deadButtons: true,
  counts: { ...counts, site: { ...counts.site, sales: 0 } },
  changes: [],
  fixed: [],
  goal: 'goal_own',
  why: '가'.repeat(320),
  helped: '',
  failed: '',
  unclear: '',
  order: null,
  proposal: '',
  fromCode: false,
})

export const LONGEST_MONTH: MonthInput = {
  seen: { ...row('2027-02'), changes, fixed },
  before: row('2027-01'),
  rows: ['2027-01', '2026-12', '2026-11', '2026-10', '2026-09', '2026-08', '2026-07'].map(row),
  given: state.orders,
  goal: 'goal_year',
  allowed,
  orders: choices(Object.keys(MONTH_ORDERS) as MonthOrderId[]),
  reason: 'weekly',
  now: new Date('2027-02-01T11:10:00Z'),
}
