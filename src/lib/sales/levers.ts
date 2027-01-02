// Which value is served on a day, and which value may be offered to the AI. Pure.
//
// What is kept stays as it was chosen. What is served can be another value: after the Lunar New Year, or while the
// 2027 report is not on sale, nothing we post and no card may lead there.
import { leadsToYear } from './cards'
import {
  CARD_PLACES,
  FIRST_VALUES,
  VALUES_AT,
  YEAR_POSTS_UNTIL,
  type CardId,
  type CardPlace,
  type Place,
  type PostExample,
  type PostGoal,
  type ServedCards,
  type ValueId,
  type Values,
  type YearTop,
} from './types'

/** 'year_inside' shows a piece of the real report. It is offered once its example is written. */
const NOT_READY: readonly ValueId[] = ['year_inside']

export const standsAt = (place: Place, value: unknown): value is ValueId =>
  (VALUES_AT[place] as readonly unknown[]).includes(value)

const isCardPlace = (place: Place): place is CardPlace =>
  (CARD_PLACES as readonly Place[]).includes(place)

/** What posts show and where they lead, for the social day 'YYYY-MM-DD' of the post. */
export function goalServed(value: PostGoal, day: string, yearOnSale: boolean): PostGoal {
  return value === 'goal_year' && (!yearOnSale || day > YEAR_POSTS_UNTIL) ? 'goal_calendar' : value
}
export function exampleServed(value: PostExample, day: string, yearOnSale: boolean): PostExample {
  return value === 'ex_year' && (!yearOnSale || day > YEAR_POSTS_UNTIL) ? 'ex_calendar' : value
}
const yearTopServed = (value: YearTop, yearOnSale: boolean): YearTop =>
  yearOnSale ? value : 'year_none'

/** The value of a place as it is served on a day. */
export function servedValue(
  place: Place,
  value: ValueId,
  day: string,
  yearOnSale: boolean
): ValueId {
  switch (place) {
    case 'post_goal':
      return goalServed(value as PostGoal, day, yearOnSale)
    case 'post_example':
      return exampleServed(value as PostExample, day, yearOnSale)
    case 'year_top':
      return yearTopServed(value as YearTop, yearOnSale)
    default:
      return yearOnSale || !leadsToYear(value as CardId) ? value : FIRST_VALUES[place]
  }
}

/** What the free pages show: the three cards and the line on the 2027 page. */
export function servedOnPages(values: Values, yearOnSale: boolean): ServedCards {
  const at = <P extends CardPlace | 'year_top'>(place: P) =>
    servedValue(place, values[place], '', yearOnSale) as Values[P]
  return {
    calendar: at('calendar'),
    couple: at('couple'),
    daily: at('daily'),
    year_top: at('year_top'),
  }
}

/** The values that would make a difference at this place today, apart from rest times and what was taken back. */
export function valuesToOffer(
  place: Place,
  present: ValueId,
  day: string,
  yearOnSale: boolean
): ValueId[] {
  const now = servedValue(place, present, day, yearOnSale)
  return (VALUES_AT[place] as readonly ValueId[]).filter(
    (value) =>
      value !== present &&
      value !== now &&
      !NOT_READY.includes(value) &&
      // A value that would be served as another one today is no choice.
      servedValue(place, value, day, yearOnSale) === value
  )
}

/**
 * A card place whose every written card stood there once. `tried` are the values of its changes. Then somebody has to
 * write new ones (workOrders.ts, 'new_lines').
 */
export function triedEverything(
  place: Place,
  present: ValueId,
  tried: ReadonlySet<ValueId>,
  day: string,
  yearOnSale: boolean
): boolean {
  return (
    isCardPlace(place) &&
    valuesToOffer(place, present, day, yearOnSale).every(
      (value) => value === FIRST_VALUES[place] || tried.has(value)
    )
  )
}
