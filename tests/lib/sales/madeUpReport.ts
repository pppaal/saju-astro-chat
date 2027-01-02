// A report with made-up numbers, complete, so that a test only names what it is about.
import { salesWindows } from '@/lib/sales/windows'
import {
  CARDS_AT,
  CARD_PLACES,
  SALES_PRODUCTS,
  SALES_STEPS,
  SALES_WINDOWS,
  SITE_STEPS,
  type CardCount,
  type CardId,
  type Count,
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
  cards?: Partial<Record<CardId, CardCount>>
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
      ...each(
        CARD_PLACES.flatMap((place) => [...CARDS_AT[place]] as CardId[]),
        () => ({ shown: 100, pressed: 10 })
      ),
      ...over.cards,
    },
    daysWithoutSale: over.daysWithoutSale ?? 0,
    noSaleChance: over.noSaleChance ?? 50,
  }
}
