// The contract of the sales AI: what it counts, what it may change, what it keeps. Types and constants only, no
// server import, so pages and the admin screen can read it too.
//
//   report.ts      counts per product and per way in, the leak, the chance of a week without a sale (reads only)
//   store.ts       what is kept: the value at each place, all changes, last plan, stop switch, spent money
//   levers.ts      which value is served on a day, and which may be offered
//   allowed.ts     what the AI may change today
//   verdict.ts     did a change bring more or fewer: decided by rule, not by the AI
//   workOrders.ts  the bigger work it may ask for, one by its number
//   month.ts       once a month: the direction, and what the last month has shown
//   run.ts         the daily run: count, decide whether to think, apply one pick
//   cards.ts       the written cards, English and Korean
//
// Days are US Eastern calendar days, like the other admin tables (src/lib/social/dayKey.ts).
import type { ReachView } from '@/lib/social/reach/types'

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

// ── Ways in ───────────────────────────────────────────────────────────────────

/**
 * The posts of our own accounts. The same word is the `utm_campaign` of the link under a post and the label of its
 * draft (src/lib/social/types.ts, postLabel). Texts carry no link, so nobody arrives by one.
 */
export const LINK_LABELS = [
  'toon_tarot',
  'toon_animals',
  'toon_sky',
  'product_year',
  'product_calendar',
  'product_couple',
  'product_card',
] as const
export const TEXT_LABELS = ['text_year', 'text_card', 'text_moon'] as const
export type LinkLabel = (typeof LINK_LABELS)[number]
export type TextLabel = (typeof TEXT_LABELS)[number]
export type PostLabel = LinkLabel | TextLabel

/** 'bio' every link in a profile, 'search' a search engine, 'other' a mark or a site we do not know, 'none' no trace. */
export const LABELS = [...LINK_LABELS, 'bio', 'search', 'other', 'none'] as const
export type Label = (typeof LABELS)[number]

/**
 * People of one way in, in the order of the steps. Here `pressed` is only a button that leads to paying. All steps are
 * of the same UTC day: a sale on another day or in another browser cannot be joined to a way in, and the page says so.
 */
export const LABEL_STEPS = ['came', 'got', 'pressed', 'signin', 'checkout', 'sold'] as const
export type LabelStep = (typeof LABEL_STEPS)[number]
export type LabelCounts = Record<LabelStep, Count>

export interface LabelDay {
  /** UTC day 'YYYY-MM-DD'. */
  day: string
  /** Only labels with somebody. */
  counts: Partial<Record<Label, LabelCounts>>
}

/**
 * Where people land who open the link of our profile: `path` is the page most of them saw first, and `landed` how many
 * of all `visits`. From PROFILE_LINK_MIN visits on, otherwise 'few'.
 */
export type ProfileLink =
  | { kind: 'path'; path: string; landed: number; visits: number }
  | { kind: 'few'; visits: number }
  | { kind: 'unread' }
export const PROFILE_LINK_MIN = 5

// ── Payment and answers, read only ────────────────────────────────────────────

/** What can be wrong with the way to pay. Only these words leave the reader, never an id or a name. */
export const PAY_FAULTS = [
  'price_missing',
  'currency',
  'amount',
  'price_off',
  'test_mode',
  'wallet_off',
] as const
export type PayFault = (typeof PAY_FAULTS)[number]

export interface PayReport {
  setup: { state: 'ok' } | { state: 'fault'; faults: PayFault[] } | { state: 'unread' }
  /** Payment windows at the payment provider over 'last28'. 'unread' when our key may not list them, never 0. */
  windows: { opened: Count; paid: Count; expired: Count; refused: Count }
  /** People who pressed a button that leads to paying, over 'last28'. */
  pressed: Count
  /** Payments without credits, over 'last28' (watch.ts). */
  paidWithoutCredits: Count
}

/** Over 'last28': paid answers that failed and were given back, and paid answers that are still missing. */
export interface AnswerCounts {
  failed: Count
  missing: Count
}

/** One sale of the last SALE_PROTECTS_DAYS days, as far as it says what must stay where it is. */
export interface RecentSale {
  /** ISO. */
  at: string
  /** null: not known. */
  product: SalesProduct | null
  /** The way in on the day of the sale. null: not known. */
  label: Label | null
  /** Places whose card she pressed on the day of the sale. */
  pressed: CountedPlace[]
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
  cards: Record<CountedId, CardCount>
  /** Over 'last28'. */
  labels: Record<Label, LabelCounts>
  /** The same per day, newest first, at most 28. */
  labelDays: LabelDay[]
  /** Over 'last28': inside the browser of a social app, and everywhere else. */
  inApp: Record<'app' | 'browser', LabelCounts>
  /** People who pressed "Open in Safari/Chrome" there, over 'last28'. */
  openedOutside: Count
  profileLink: ProfileLink
  pay: PayReport
  answers: AnswerCounts
  /** Newest first. */
  recentSales: RecentSale[] | 'unread'
  /** Whole days since the last sale. A sale today or yesterday gives 0. */
  daysWithoutSale: number | 'never' | 'unread'
  /**
   * Chance in percent that as many visitors as in 'last7' bring no sale, if one in ONE_BUYS_IN buys. From 1 to 99:
   * 1 stands for "1 or less", 99 for "99 or more".
   */
  noSaleChance: number | 'unread'
}

// ── What may stand where: the cards after a free result ───────────────────────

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
export type CardChoice = Pick<Values, CardPlace>

export const FIRST_CARDS: CardChoice = {
  calendar: 'calendar_today',
  couple: 'couple_today',
  daily: 'daily_today',
}

/** Public, cached for a short time: `{ cards: ServedCards }`. */
export const NEXT_CARD_API = '/api/next-card'

// ── What may stand where: all six places ──────────────────────────────────────

/**
 * Where the posts of our own accounts lead: the direction of a month, so only the month review may pick it. 'goal_own': every series to its own page.
 * Read by the social code through store.ts postGoal(day).
 */
export const POST_GOALS = ['goal_own', 'goal_year', 'goal_calendar'] as const
/**
 * What the one example post a day shows: a result of our own calculation for a made-up person. 'ex_none': no such post.
 * Read by the social code through store.ts postExample(day).
 */
export const POST_EXAMPLES = ['ex_none', 'ex_year', 'ex_calendar', 'ex_couple', 'ex_card'] as const
/** The line at the top of the free 2027 result. 'year_none': no line. Its ids are labels of the two card events too. */
export const YEAR_TOPS = ['year_none', 'year_price', 'year_inside'] as const
export type PostGoal = (typeof POST_GOALS)[number]
export type PostExample = (typeof POST_EXAMPLES)[number]
export type YearTop = (typeof YEAR_TOPS)[number]

/** Everything the AI may set. Every value is a text or a rule that was written beforehand. */
export const VALUES_AT = {
  ...CARDS_AT,
  post_goal: POST_GOALS,
  post_example: POST_EXAMPLES,
  year_top: YEAR_TOPS,
} as const
export type Place = keyof typeof VALUES_AT
export type ValueAt<P extends Place> = (typeof VALUES_AT)[P][number]
export type ValueId = ValueAt<Place>
export const PLACES = Object.keys(VALUES_AT) as Place[]

/** What stands at each of the six places. */
export type Values = { [P in Place]: ValueAt<P> }

/** What was live before the sales AI. Served whenever it is off or stopped or the store does not answer. */
export const FIRST_VALUES: Values = {
  calendar: 'calendar_today',
  couple: 'couple_today',
  daily: 'daily_today',
  post_goal: 'goal_own',
  post_example: 'ex_none',
  year_top: 'year_none',
}

/** What we start with. Written once by store.ts writeStartValues, for places nobody has touched. */
export const START_VALUES: Values = {
  calendar: 'calendar_year',
  couple: 'couple_today',
  daily: 'daily_today',
  post_goal: 'goal_year',
  post_example: 'ex_year',
  year_top: 'year_price',
}

/** Counted with the events next_card_shown and next_card_pressed. */
export type CountedPlace = CardPlace | 'year_top'
export type CountedId = CardId | YearTop
export const COUNTED_IDS: CountedId[] = [...Object.values(CARDS_AT).flat(), ...YEAR_TOPS]

/** The public answer of NEXT_CARD_API. The two places of the posts are nobody's business there. */
export type ServedCards = Pick<Values, CountedPlace>

/** After a change, a start value or an undo, a place is left alone for so many days. */
export const REST_DAYS: Record<Place, number> = {
  calendar: 7,
  couple: 7,
  daily: 7,
  post_goal: 28,
  post_example: 14,
  year_top: 14,
}
export const CHANGES_PER_DAY = 1
/** In any seven days, over all places. */
export const CHANGES_PER_WEEK = 2
/** What stood where a buyer came from stays so many days. */
export const SALE_PROTECTS_DAYS = 14
/** The last social day on which a post may lead to /2027 or show it. */
export const YEAR_POSTS_UNTIL = '2027-02-06'

// ── What is kept (Redis, without expiry) ──────────────────────────────────────

export const SALES_KEYS = {
  /** One JSON: SalesState. Card values and the list of changes stand in one value, so they always agree. */
  state: 'sales:state',
  /** One JSON: MonthRow[], newest first. */
  months: 'sales:months',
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

/** A change of the value at one of the six places. */
export interface CardChange {
  id: string
  /** ISO. */
  at: string
  place: Place
  from: ValueId
  to: ValueId
  /** Why, in Korean. */
  why: string
  /** A start value: set by us, not by the AI. It can be taken back and is judged, but does not use up the week. */
  start?: true
  /** ISO. An undone value is not offered again as long as the change is in the list. */
  undoneAt?: string
  /** Once, when the rest of the place is over. */
  verdict?: ChangeVerdict
}

// ── Did a change help? (verdict.ts) ───────────────────────────────────────────

/**
 *   'more' / 'fewer'  clear in the numbers. 'fewer' puts the old value back by itself
 *   'cannot_tell'     the difference may be chance, or something else changed in those days
 *   'too_few'         fewer than LEAK_MIN_PEOPLE people on one side
 */
export type Verdict = 'more' | 'fewer' | 'cannot_tell' | 'too_few'
/** 'numbers' the test decided · 'overlap' a fixed change lies in those days · 'nothing_before' there was no such post. */
export type VerdictBecause = 'numbers' | 'overlap' | 'nothing_before'

/** People on one side of a change. Posts have arrivals only: `pressed` is 'none' there. */
export interface Side {
  seen: Count
  pressed: Count
}

export interface ChangeVerdict {
  /** ISO. */
  at: string
  is: Verdict
  because: VerdictBecause
  before: Side
  after: Side
}

/** A piece of time, ISO, the first moment included and the last not. */
export interface Span {
  from: string
  to: string
}

/**
 * Changes of the machine that are no lever. Each is noted once (store.ts noteFixedChange), so that no lever gets the
 * credit for it, and the page lists it. Ids are kept, so they never change their meaning.
 *   'threads_places'  Threads gets five places a day
 *   'follow_reason'   new comics say that more comes, and more of them are about the reader
 *   'look_release'    comics go out after an AI looked at them, without a tap
 *   'text_stopped'    the written post a day stopped by itself
 */
export const FIXED_CHANGES = [
  'threads_places',
  'follow_reason',
  'look_release',
  'text_stopped',
] as const
export type FixedWhat = (typeof FIXED_CHANGES)[number]
/** These can be taken back with a tap. The others have a switch of their own. */
export const UNDOABLE_FIXED: readonly FixedWhat[] = ['text_stopped']

export interface FixedChange {
  id: string
  /** ISO. */
  at: string
  what: FixedWhat
  /** ISO. */
  undoneAt?: string
}

// ── Bigger work (workOrders.ts) ───────────────────────────────────────────────

/** In the order of urgency. */
export const ORDER_IDS = [
  'pay_broken',
  'door',
  'path',
  'pay_page',
  'card',
  'new_lines',
  'visitors',
  'after_goat',
  'none',
] as const
export type OrderId = (typeof ORDER_IDS)[number]

/** The order of a plan. The AI gave only the number; `counts` is the sentence with the numbers, from code. */
export interface PlannedOrder {
  id: OrderId
  /** Korean. */
  counts: string
}
/** After so many days without a look at the orders, the page says that nobody has picked them up. */
export const ORDERS_READ_DAYS = 8

// ── The month (month.ts) ──────────────────────────────────────────────────────

/** The bigger work of a month, in the order of urgency. */
export const MONTH_ORDER_IDS = [
  'month_offer',
  'month_signin',
  'month_credits',
  'month_report',
  'month_couple',
  'month_pages',
  'month_none',
] as const
export type MonthOrderId = (typeof MONTH_ORDER_IDS)[number]
export interface PlannedMonthOrder {
  id: MonthOrderId
  /** Korean, from code. */
  counts: string
}

/** One full calendar month, US Eastern. */
export interface MonthCounts {
  products: Record<SalesProduct, Record<SalesStep, Count>>
  site: Record<SiteStep, Count>
  labels: Record<Label, LabelCounts>
}

/**
 * What is kept of a month for good, because the single rows behind it are cleaned up after a while. Written once by
 * store.ts saveMonth and never again.
 */
export interface MonthRow {
  /** 'YYYY-MM'. */
  month: string
  /** ISO. When it was looked at. */
  at: string
  /** Every count ran from the first day on. If not, the month is named as such and never compared. */
  whole: boolean
  /** DEAD_BUTTONS lies inside. */
  deadButtons: boolean
  counts: MonthCounts
  /** The changes of that month, with what was known about them by then. */
  changes: Omit<CardChange, 'id' | 'why'>[]
  fixed: Omit<FixedChange, 'id'>[]
  /** The direction from here on: where the posts lead (place post_goal). */
  goal: PostGoal
  /** Korean, checked like the plan of a week: why this direction, what helped, what did not, what nobody can tell. */
  why: string
  helped: string
  failed: string
  unclear: string
  order: PlannedMonthOrder | null
  /** A change of a product or a price, for the owner to decide. '' unless EMPTY_MONTHS say so. */
  proposal: string
  /** The words above come from code, because the ones of the AI did not pass the check. */
  fromCode: boolean
}
/** After so many months without a sale, with so many people in them, the review must propose a change of the offer. */
export const EMPTY_MONTHS = { months: 2, people: 500 } as const
/** The first day of a review. Later ones are on the first Monday of each month. */
export const FIRST_REVIEW_DAY = '2027-02-01'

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
  /** The value it picked and the site took, or null. */
  pick: ValueId | null
  /** The one piece of bigger work. null only in plans of the first version. */
  order: PlannedOrder | null
  /** Bigger work in the words of the first version. '' since there are orders. */
  proposal: string
  /** These parts failed the check and come from code instead. */
  fromCode: ('analysis' | 'proposal' | 'order')[]
}

export type RunOutcome =
  /** Counted only: no reason to think today. */
  | 'looked'
  /** Counted and thought. */
  | 'thought'
  /** Counted and looked at the last month. */
  | 'reviewed'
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

/**
 * The first version kept only `v`, the three cards, `changes`, `plan` and `lastRun`, under the same names, so each
 * version can read what the other wrote.
 */
export interface SalesState {
  v: 1
  /** The value at each of the six places. */
  cards: Values
  /** ISO. When the start values were written. null: not yet. */
  startedAt: string | null
  /** Newest first, at most MAX_CHANGES. */
  changes: CardChange[]
  /** Newest first, one per kind. */
  fixed: FixedChange[]
  /** When it was stopped, or switched off for days, and ran again. Newest first, at most MAX_PAUSES. */
  pauses: Span[]
  plan: SalesPlan | null
  /** The orders that were given, newest first, at most MAX_ORDERS. */
  orders: { at: string; id: OrderId }[]
  /** ISO. When a repair session last read the orders. Nobody writes it yet. */
  ordersReadAt: string | null
  lastRun: { at: string; outcome: RunOutcome } | null
}
export const MAX_ORDERS = 30
export const MAX_PAUSES = 20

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
  /**
   * How many people our posts reach, to look at only. It stands beside the report and not in it, because the AI, the
   * limits and the verdicts read the report. null: not read.
   */
  reach: ReachView | null
  /** Newest first. */
  months: MonthRow[] | 'unread'
  /** The report on 2027 can be bought. While it cannot, nothing leads to its page, whatever was picked. */
  yearOnSale: boolean
}

/** The answer to a POST. Only 'analyze' counts again; the other buttons change no number and answer at once. */
export interface SalesAnswer extends SalesStore {
  report?: SalesReport
  reach?: ReachView | null
  months?: MonthRow[] | 'unread'
  yearOnSale?: boolean
}

export type SalesAction =
  | { action: 'stop' }
  | { action: 'start' }
  | { action: 'analyze' }
  /** The id of a change, or of a fixed change that can be taken back. */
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
  fixed: 'sales_fixed_change',
} as const
