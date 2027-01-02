// The contract of the sales AI: what it counts, what it may change, what it keeps. Types and constants only, no
// server import, so pages and the admin screen can read it too.
//
//   report.ts   counts per product, the leak, the chance of a week without a sale (no AI, reads only)
//   store.ts    what is kept: card per place, list of changes, last plan, stop switch, spent money
//   run.ts      the daily run: count, decide whether to think, apply one pick
//   cards.ts    the written cards, English and Korean
//
// Days are US Eastern calendar days, like the other admin tables (src/lib/social/dayKey.ts).

// ── Counting ──────────────────────────────────────────────────────────────────

/** 'couple' is the free page for two people plus the couple counselor. */
export const SALES_PRODUCTS = ['tarot', 'year', 'couple', 'counselor', 'calendar'] as const
export type SalesProduct = (typeof SALES_PRODUCTS)[number]

/** The steps of one product, in the order people take them. Each is a number of people, `sold` of purchases. */
export const SALES_STEPS = [
  /** Opened a page of the product. */
  'came',
  /** Saw the free result. */
  'got',
  /** Pressed the way on to a next thing, free or paid, or was already at one of the steps below. */
  'pressed',
  /** Saw the sign-in window. */
  'signin',
  /** Of those: not signed in later the same day. */
  'stopped',
  /** Of those too: perhaps signed in where we cannot see it, in another browser or after the day had ended. */
  'unclear',
  /** Pressed the Google button inside an app that blocks it. */
  'inapp',
  /** Was told that the credits are not enough. */
  'no_credits',
  /** Was sent to the payment window. */
  'checkout',
  /** Used credits on it, given or bought. */
  'used',
  /** Used bought credits on it. */
  'used_paid',
  /** Packs bought with this product as the last page before the payment window. */
  'sold',
] as const
export type SalesStep = (typeof SALES_STEPS)[number]

/** The whole site. All are people, except `sales` (purchases) and `cents` (US cents at list price). */
export const SITE_STEPS = ['visitors', 'members', 'checkout', 'buyers', 'sales', 'cents'] as const
export type SiteStep = (typeof SITE_STEPS)[number]

/**
 * A number, or why there is none. Never 0 for "we do not know".
 *   'unread'  the query failed
 *   'none'    this product has no such step
 *   'new'     the event is younger than the window, so the number would be too small
 */
export type Count = number | 'unread' | 'none' | 'new'

/** 'today' is still running. All others are whole days that have ended; 'prev7' are the seven days before 'last7'. */
export const SALES_WINDOWS = ['today', 'yesterday', 'last7', 'prev7', 'last28'] as const
export type WindowKey = (typeof SALES_WINDOWS)[number]

export interface SalesWindow {
  /** First moment, ISO. */
  from: string
  /** First moment after it, ISO. */
  to: string
  /** DEAD_BUTTONS lies inside, so the numbers after the first step are too low. */
  deadButtons: boolean
}

/** Nothing on the site reacted to a press in this time. */
export const DEAD_BUTTONS = {
  from: '2027-01-01T02:02:00.000Z',
  to: '2027-01-01T10:04:00.000Z',
} as const

/** Fewer people than this at a step say nothing about the next one. */
export const LEAK_MIN_PEOPLE = 30

/** The pairs the leak rule looks at, and the smallest share that should go on. Our own first guesses. */
export const LEAK_PAIRS = [
  { id: 'got', share: 0.4 },
  { id: 'pressed', share: 0.1 },
  { id: 'signin', share: 0.3 },
  { id: 'checkout', share: 0.1 },
] as const
export type LeakPair = (typeof LEAK_PAIRS)[number]['id']

/**
 *   'leak'    the first pair where clearly fewer go on than should
 *   'few'     not enough people to say; `at` is the first pair where that is so, `fineBefore` that the pairs before it
 *             were measured and are fine
 *   'new'     a step is not counted for the whole time yet; `at` is the first pair where that is so
 *   'ok'      no leak to be seen
 *   'unread'  a number that is needed could not be read
 */
export type Leak =
  | { kind: 'leak'; at: LeakPair; from: number; to: number; share: number }
  | { kind: 'few'; at: LeakPair; from: number; fineBefore: boolean }
  | { kind: 'new'; at: LeakPair }
  | { kind: 'ok' }
  | { kind: 'unread' }

/** "One in so many visitors buys", for the line about chance. An assumption, and the page says so. */
export const ONE_BUYS_IN = 200

export interface CardCount {
  shown: Count
  pressed: Count
}

export interface SalesReport {
  /** When it was counted, ISO. */
  at: string
  windows: Record<WindowKey, SalesWindow>
  products: Record<SalesProduct, Record<WindowKey, Record<SalesStep, Count>>>
  site: Record<WindowKey, Record<SiteStep, Count>>
  /** Purchases whose product the data does not show. */
  unknownSales: Record<WindowKey, Count>
  /** Purchases of a pack size that is not sold any more. They are in `sales` and not in `cents`. */
  unpricedSales: Record<WindowKey, Count>
  /** Over 'last28'. */
  leaks: Record<SalesProduct, Leak>
  /** Over 'last28' plus today. */
  cards: Record<CardId, CardCount>
  /** Whole days since the last sale. A sale today or yesterday gives 0. */
  daysWithoutSale: number | 'never' | 'unread'
  /**
   * Chance in percent that as many visitors as in 'last7' bring no sale, if one in ONE_BUYS_IN buys. From 1 to 99:
   * 1 stands for "1 or less", 99 for "99 or more".
   */
  noSaleChance: number | 'unread'
}

// ── The one lever: the card after a free result ───────────────────────────────

/**
 * Every card that may stand at a place. The first is what stood there before the sales AI; it is shown whenever
 * nothing else is known. An id is also the `source` label of the two card events, so it never changes its meaning.
 */
export const CARDS_AT = {
  calendar: ['calendar_today', 'calendar_year', 'calendar_ask'],
  couple: ['couple_today', 'couple_ask', 'couple_start', 'couple_year'],
  daily: ['daily_today', 'daily_ask', 'daily_three', 'daily_year'],
} as const
export type CardPlace = keyof typeof CARDS_AT
export type CardId = (typeof CARDS_AT)[CardPlace][number]
export type FirstCardId = (typeof CARDS_AT)[CardPlace][0]
export type WrittenCardId = Exclude<CardId, FirstCardId>

export const CARD_PLACES = Object.keys(CARDS_AT) as CardPlace[]

/** What stands at each place. */
export type CardChoice = Record<CardPlace, CardId>

export const FIRST_CARDS: CardChoice = {
  calendar: 'calendar_today',
  couple: 'couple_today',
  daily: 'daily_today',
}

/** Public, cached for a short time: `{ cards: CardChoice }`. */
export const NEXT_CARD_API = '/api/next-card'

/** After a change or an undo, a place is left alone for so many days. */
export const PLACE_REST_DAYS = 7
export const CHANGES_PER_DAY = 1
/** In any seven days. */
export const CHANGES_PER_WEEK = 2

// ── What is kept (Redis, without expiry) ──────────────────────────────────────

export const SALES_KEYS = {
  /** One JSON: SalesState. Card values and the list of changes stand in one value, so they always agree. */
  state: 'sales:state',
  /** Present while the owner has stopped it. */
  stop: 'sales:stop',
  /** Held while the state is rewritten. */
  stateLock: 'sales:lock:state',
  /** Held while a run is going. */
  runLock: 'sales:lock:run',
  /** Micro-USD, UTC month 'YYYY-MM'. */
  monthSpend: (month: string) => `sales:spend:${month}`,
  /** Micro-USD, UTC day 'YYYY-MM-DD'. */
  daySpend: (day: string) => `sales:spend:day:${day}`,
} as const

export const SALES_DAY_CAP_USD = 2
export const SALES_MONTH_CAP_USD = 5
/** The button may use only so much of both, so that it never takes the money of the Mondays. */
export const ASKED_DAY_CAP_USD = 1
export const ASKED_MONTH_CAP_USD = 3
/** Older changes fall out of the list. Every change also has its line in AdminAuditLog. */
export const MAX_CHANGES = 60

export interface CardChange {
  id: string
  /** ISO. */
  at: string
  place: CardPlace
  from: CardId
  to: CardId
  /** Why, in Korean. */
  why: string
  /** ISO. An undone card is not offered again as long as the change is in the list. */
  undoneAt?: string
}

/** 'weekly' Monday, 'dry' every seventh day without a sale, 'asked' the button. */
export type PlanReason = 'weekly' | 'dry' | 'asked'

/** What the AI said. Korean, for the admin only. */
export interface SalesPlan {
  at: string
  reason: PlanReason
  /** What is stuck. */
  stuck: string
  /** Why probably. */
  cause: string
  /** What to do this week. */
  week: string
  /** The card it picked and the site took, or null. */
  pick: CardId | null
  /** One piece of bigger work, to copy. */
  proposal: string
  /** These parts failed the check and come from code instead. */
  fromCode: ('analysis' | 'proposal')[]
}

export type RunOutcome =
  /** Counted only: no reason to think today. */
  | 'looked'
  /** Counted and thought. */
  | 'thought'
  /** The numbers it needs could not be read, so nothing was asked and nothing changed. */
  | 'unread'
  /** No reservation in the money guard, so no call. */
  | 'no_money'
  /** The call or its answer failed. Nothing was changed. */
  | 'ai_failed'
  /** Another run is going. */
  | 'locked'
  | 'stopped'
  | 'off'
  | 'no_store'

export interface SalesState {
  v: 1
  cards: CardChoice
  /** Newest first, at most MAX_CHANGES. */
  changes: CardChange[]
  plan: SalesPlan | null
  lastRun: { at: string; outcome: RunOutcome } | null
}

// ── The admin page ────────────────────────────────────────────────────────────

/**
 *   'on'        thinks and changes
 *   'stopped'   the button
 *   'off'       SALES_AI=off
 *   'no_store'  Redis does not answer
 * In all but 'on' nothing is thought or changed and the free pages show FIRST_CARDS. Counting goes on.
 */
export type SalesMode = 'on' | 'stopped' | 'off' | 'no_store'

/** What store.ts knows. `state` and `spentUsd` are null when Redis does not answer. */
export interface SalesStore {
  mode: SalesMode
  state: SalesState | null
  spentUsd: { day: number; month: number } | null
}

/** GET /api/admin/sales. */
export interface SalesView extends SalesStore {
  report: SalesReport
}

/** The answer to a POST. Only 'analyze' counts again; the other buttons change no number and answer at once. */
export interface SalesAnswer extends SalesStore {
  report?: SalesReport
}

export type SalesAction =
  | { action: 'stop' }
  | { action: 'start' }
  | { action: 'analyze' }
  | { action: 'undo'; id: string }

/** Who pressed. The sales AI itself has no account: its lines in AdminAuditLog carry AI_ACTOR. */
export interface SalesActor {
  email: string
  userId?: string
}
export const AI_ACTOR: SalesActor = { email: 'sales-ai' }

/** `action` in AdminAuditLog. */
export const SALES_AUDIT = {
  change: 'sales_card_change',
  undo: 'sales_card_undo',
  stop: 'sales_stop',
  start: 'sales_start',
} as const
