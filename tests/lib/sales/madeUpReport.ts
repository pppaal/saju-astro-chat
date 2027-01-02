// A report with made-up numbers, complete, so that a test only names what it is about.
import { UNREAD_PARTS, labelCounts } from '@/lib/sales/unread'
import { salesWindows } from '@/lib/sales/windows'
import {
  COUNTED_IDS,
  LABELS,
  SALES_PRODUCTS,
  SALES_STEPS,
  SALES_WINDOWS,
  SITE_STEPS,
  type CardCount,
  type Count,
  type CountedId,
  type Label,
  type LabelCounts,
  type Leak,
  type SalesProduct,
  type SalesReport,
  type SalesStep,
  type SiteStep,
  type WindowKey,
} from '@/lib/sales/types'

const each = <K extends string, V>(keys: readonly K[], value: (key: K) => V) =>
  Object.fromEntries(keys.map((key) => [key, value(key)])) as Record<K, V>

export interface MadeUp {
  products?: Partial<
    Record<SalesProduct, Partial<Record<WindowKey, Partial<Record<SalesStep, Count>>>>>
  >
  site?: Partial<Record<WindowKey, Partial<Record<SiteStep, Count>>>>
  leaks?: Partial<Record<SalesProduct, Leak>>
  cards?: Partial<Record<CountedId, CardCount>>
  labels?: Partial<Record<Label, Partial<LabelCounts>>>
  pay?: Partial<SalesReport['pay']>
  recentSales?: SalesReport['recentSales']
  daysWithoutSale?: SalesReport['daysWithoutSale']
  noSaleChance?: SalesReport['noSaleChance']
}

export function madeUpReport(now: Date, over: MadeUp = {}): SalesReport {
  return {
    at: now.toISOString(),
    windows: salesWindows(now),
    products: each(SALES_PRODUCTS, (product) =>
      each(SALES_WINDOWS, (key) => ({
        ...each(SALES_STEPS, (): Count => 0),
        ...over.products?.[product]?.[key],
      }))
    ),
    site: each(SALES_WINDOWS, (key) => ({
      ...each(SITE_STEPS, (): Count => 0),
      ...over.site?.[key],
    })),
    unknownSales: each(SALES_WINDOWS, () => 0),
    unpricedSales: each(SALES_WINDOWS, () => 0),
    leaks: each(SALES_PRODUCTS, (product) => over.leaks?.[product] ?? { kind: 'ok' }),
    cards: {
      ...each(COUNTED_IDS, () => ({ shown: 100, pressed: 10 })),
      ...over.cards,
    },
    ...UNREAD_PARTS,
    labels: each(LABELS, (label) => ({ ...labelCounts(0), ...over.labels?.[label] })),
    openedOutside: 0,
    pay: {
      setup: { state: 'ok' },
      windows: { opened: 0, paid: 0, expired: 0, refused: 0 },
      pressed: 0,
      paidWithoutCredits: 0,
      ...over.pay,
    },
    answers: { failed: 0, missing: 0 },
    recentSales: over.recentSales ?? [],
    daysWithoutSale: over.daysWithoutSale ?? 0,
    noSaleChance: over.noSaleChance ?? 50,
  }
}
