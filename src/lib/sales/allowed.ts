// What the sales AI may change today, over all six places. The week may pick at five of them; where the posts lead is the
// direction of a month and only the month review may pick it. Pure: asked once to write the numbered list, and once more
// under the lock before the change is written. Days are US Eastern calendar days, so "seven days later" is the same
// weekday, whatever second the daily job starts.
//
//   one change a day, two in seven days        start values do not count, a change that was taken back does
//   every place rests (REST_DAYS)              after a change, a start value or an undo
//   a sale protects SALE_PROTECTS_DAYS days    what stood where the buyer came from stays
//   a value that was taken back never returns
//   few people saw what stands there now       nobody could tell later whether the new value is better
import { servedValue, valuesToOffer } from './levers'
import { PRODUCT_OF_PLACE } from './products'
import {
  CARD_PLACES,
  CHANGES_PER_DAY,
  CHANGES_PER_WEEK,
  LEAK_MIN_PEOPLE,
  LINK_LABELS,
  ORDERS_READ_DAYS,
  PLACES,
  REST_DAYS,
  SALE_PROTECTS_DAYS,
  type CardChange,
  type CountedId,
  type CountedPlace,
  type Count,
  type Place,
  type RecentSale,
  type SalesReport,
  type SalesState,
  type ValueId,
} from './types'
import { daysSince } from './windows'
import { socialDayKey } from '@/lib/social/dayKey'

export interface Allowed {
  /** The number the AI gives back, from 1. */
  n: number
  place: Place
  card: ValueId
}

/** What the limits look at. */
export type LimitsReport = Pick<
  SalesReport,
  'cards' | 'products' | 'labels' | 'recentSales' | 'daysWithoutSale'
>

/** The captions of the first week are approved word for word, so a new goal of the posts is seen from this day on. */
export const POST_GOAL_SEEN_FROM = '2027-01-09T05:00:00.000Z'

/** When a change began to be seen. */
export const seenFrom = ({ place, at }: Pick<CardChange, 'place' | 'at'>): Date =>
  new Date(place === 'post_goal' ? Math.max(Date.parse(at), Date.parse(POST_GOAL_SEEN_FROM)) : at)

const rests = (change: CardChange, now: Date) =>
  daysSince(change.undoneAt ?? seenFrom(change), now) < REST_DAYS[change.place]

const COUNTED_PLACES: CountedPlace[] = [...CARD_PLACES, 'year_top']
const POST_PLACES: Place[] = ['post_goal', 'post_example']

/** Where this buyer came from. What is not known protects everything it could have been. */
function placesOfSale({ product, label, pressed }: RecentSale): Place[] {
  const onPages: Place[] =
    product === null
      ? pressed.length > 0
        ? pressed
        : COUNTED_PLACES
      : [
          ...pressed,
          ...(product === 'year' ? (['year_top'] as const) : []),
          ...CARD_PLACES.filter((place) => PRODUCT_OF_PLACE[place] === product),
        ]
  const byPosts: Place[] =
    label === null || label === 'none'
      ? POST_PLACES
      : label === 'bio' || label.startsWith('toon_')
        ? ['post_goal']
        : label.startsWith('product_')
          ? POST_PLACES
          : []
  return [...onPages, ...byPosts]
}

/** Places that stay as they are because of a sale. All of them while the sales cannot be read. */
export function protectedPlaces(sales: SalesReport['recentSales'], now: Date): Set<Place> {
  if (sales === 'unread') return new Set(PLACES)
  return new Set(
    sales.filter((sale) => daysSince(sale.at, now) < SALE_PROTECTS_DAYS).flatMap(placesOfSale)
  )
}

/** People who came by the links under our posts. */
function cameByPosts(labels: LimitsReport['labels']): Count {
  const came = LINK_LABELS.map((label) => labels[label].came)
  return came.every((n) => typeof n === 'number') ? came.reduce((a, b) => a + b, 0) : 'unread'
}

/** How many people saw what is served at this place now, in the last 28 days. */
function sawPresent(place: Place, served: ValueId, report: LimitsReport): Count {
  if (place === 'post_goal' || place === 'post_example') return cameByPosts(report.labels)
  // No line is no event: everybody with the free result of 2027 saw the page without it.
  if (served === 'year_none') return report.products.year.last28.got
  return report.cards[served as CountedId].shown
}

/** Somebody reads the work orders, so after two weeks without a sale the order comes first and no value is changed. */
function orderComesFirst(
  { ordersReadAt }: Pick<SalesState, 'ordersReadAt'>,
  dry: SalesReport['daysWithoutSale'],
  now: Date
): boolean {
  const read = ordersReadAt !== null && daysSince(ordersReadAt, now) <= ORDERS_READ_DAYS
  return read && (dry === 'never' || (typeof dry === 'number' && dry >= SALE_PROTECTS_DAYS))
}

/** Who picks: the thinking of a week, or the look at a month. All other limits are the same for both. */
export type Review = 'week' | 'month'
const placesOf = (review: Review): Place[] =>
  PLACES.filter((place) => (place === 'post_goal') === (review === 'month'))

/** Empty when the day or the week is used up, or when nothing may move. */
export function allowedCards(
  state: SalesState,
  now: Date,
  yearOnSale: boolean,
  report: LimitsReport,
  review: Review = 'week'
): Allowed[] {
  const ages = state.changes
    .filter((change) => !change.start)
    .map((change) => daysSince(change.at, now))
  if (ages.filter((age) => age < 1).length >= CHANGES_PER_DAY) return []
  if (ages.filter((age) => age < 7).length >= CHANGES_PER_WEEK) return []
  if (review === 'week' && orderComesFirst(state, report.daysWithoutSale, now)) return []

  const day = socialDayKey(now)
  const stays = protectedPlaces(report.recentSales, now)
  return placesOf(review)
    .filter((place) => !stays.has(place))
    .flatMap((place) => {
      const own = state.changes.filter((change) => change.place === place)
      if (own.some((change) => rests(change, now))) return []
      const present = state.cards[place]
      const saw = sawPresent(place, servedValue(place, present, day, yearOnSale), report)
      if (typeof saw !== 'number' || saw < LEAK_MIN_PEOPLE) return []
      const takenBack = new Set(own.filter((change) => change.undoneAt).map((change) => change.to))
      return valuesToOffer(place, present, day, yearOnSale)
        .filter((card) => !takenBack.has(card))
        .map((card) => ({ place, card }))
    })
    .map((choice, i) => ({ n: i + 1, ...choice }))
}
