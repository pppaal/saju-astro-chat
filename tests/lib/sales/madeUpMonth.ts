// A month with made-up numbers, complete, so that a test only names what it is about.
import { labelCounts } from '@/lib/sales/unread'
import {
  LABELS,
  SALES_PRODUCTS,
  SALES_STEPS,
  SITE_STEPS,
  type Count,
  type MonthCounts,
  type MonthRow,
  type SalesProduct,
  type SalesStep,
  type SiteStep,
} from '@/lib/sales/types'

const each = <K extends string, V>(keys: readonly K[], value: (key: K) => V) =>
  Object.fromEntries(keys.map((key) => [key, value(key)])) as Record<K, V>

export interface MadeUpCounts {
  products?: Partial<Record<SalesProduct, Partial<Record<SalesStep, Count>>>>
  site?: Partial<Record<SiteStep, Count>>
}

export const madeUpCounts = ({ products = {}, site = {} }: MadeUpCounts = {}): MonthCounts => ({
  products: each(SALES_PRODUCTS, (product) => ({
    ...each(SALES_STEPS, (): Count => 0),
    ...products[product],
  })),
  site: { ...each(SITE_STEPS, (): Count => 0), ...site },
  labels: each(LABELS, () => labelCounts(0)),
})

export const madeUpMonth = (over: Partial<MonthRow> = {}): MonthRow => ({
  month: '2027-01',
  at: '2027-02-01T06:10:00.000Z',
  whole: true,
  deadButtons: false,
  counts: madeUpCounts(),
  changes: [],
  fixed: [],
  goal: 'goal_year',
  why: '가',
  helped: '나',
  failed: '다',
  unclear: '라',
  order: { id: 'month_pages', counts: '마' },
  proposal: '',
  fromCode: false,
  ...over,
})
