// Which product a page, an event, a charge and a sale belong to. Pure. What the data does not show stays null.
import type { FunnelEventType } from '@/lib/metrics/funnelEventTypes'
import type { FunnelEvent } from '@/lib/metrics/trackFunnel'
import { SALES_PRODUCTS, type CardPlace, type SalesProduct } from './types'
import { DAY_MS } from './windows'

/** Read by JavaScript and by Postgres (`~`), so only what both understand the same way. */
export const PRODUCT_PATHS: Record<SalesProduct, string> = {
  // The card dictionary, the list of old readings and the closed couple reading are not the product.
  tarot: '^/tarot(?!/(cards|history|couple)(/|$))(/|$)',
  year: '^/(2027|year-report)(/|$)',
  couple: '^/compatibility/(free|counselor)(/|$)',
  counselor: '^/destiny-counselor(/|$)',
  calendar: '^/calendar(/|$)',
}
const TESTS = SALES_PRODUCTS.map(
  (product) => [product, new RegExp(PRODUCT_PATHS[product])] as const
)

export function productOfPath(path: string | null | undefined): SalesProduct | null {
  return TESTS.find(([, test]) => path && test.test(path))?.[0] ?? null
}

/** `metadata.apiRoute` of a charge. The calendar charges nothing. */
export const PRODUCT_OF_CHARGE: Record<string, SalesProduct> = {
  'tarot/interpret-stream': 'tarot',
  'tarot/followup': 'tarot',
  'year-report': 'year',
  'compatibility/counselor': 'couple',
  'counselor/realtime': 'counselor',
}

/** Events that belong to one product wherever they happen, by the step they show. */
export const OWN_EVENTS = {
  got: {
    'compat_free.report_viewed': 'couple',
    'calendar.shown': 'calendar',
    'year.preview_view': 'year',
  },
  pressed: {
    'compat_free.counselor_cta': 'couple',
    'calendar.counselor_cta': 'calendar',
    'calendar.counselor_question': 'calendar',
    'calendar.counselor_day': 'calendar',
    'calendar.year_click': 'calendar',
    'year.unlock_click': 'year',
  },
} as const satisfies Record<string, Partial<Record<FunnelEvent, SalesProduct>>>

/** Events that belong to the product of the page they happen on. */
export const PAGE_EVENTS = {
  signin: 'login_prompt_shown',
  inapp: 'inapp_google_blocked',
  no_credits: 'credits_depleted_shown',
} as const satisfies Record<string, FunnelEventType>

/** On the page of a bought report the sign-in window opens by itself. Nobody pressed anything, and nothing is sold. */
export const SIGNIN_BY_ITSELF = '^/year-report(/|$)'

export const CHECKOUT_EVENT: FunnelEventType = 'checkout_started'
/** Buttons that lead to paying. Who opened the payment window another way pressed one of them, too. */
export const PAY_EVENTS: readonly (FunnelEventType | FunnelEvent)[] = [
  'year.unlock_click',
  'starter_offer_clicked',
  'last_free_notice_clicked',
  CHECKOUT_EVENT,
]
export const CARD_SHOWN: FunnelEventType = 'next_card_shown'
export const CARD_PRESSED: FunnelEventType = 'next_card_pressed'

/** The place in a card id ('daily_ask') says whose free result it stood under. */
export const PRODUCT_OF_PLACE = {
  calendar: 'calendar',
  couple: 'couple',
  daily: 'tarot',
} as const satisfies Record<CardPlace, SalesProduct>

/** One way into the payment window. */
export interface Checkout {
  at: Date
  /** Member, or the mark of the day when nobody was signed in. */
  who: string
  product: SalesProduct | null
}

/** The product of the buyer's last payment window in the 24 hours before the sale. No window, or none of ours: null. */
export function productOfSale(
  sale: { at: Date; userId: string },
  checkouts: readonly Checkout[]
): SalesProduct | null {
  let last: Checkout | null = null
  for (const c of checkouts) {
    const age = sale.at.getTime() - c.at.getTime()
    if (c.who !== sale.userId || age < 0 || age > DAY_MS) continue
    if (!last || c.at > last.at) last = c
  }
  return last?.product ?? null
}
