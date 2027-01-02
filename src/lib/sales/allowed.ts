// Which cards the sales AI may pick today. Pure: asked once to write the numbered list, and once more under the lock
// before the change is written. Days are US Eastern calendar days, so "seven days later" is the same weekday, whatever
// second the daily job starts.
//
// A place where few people saw the present card is left alone: nobody could tell later whether the new one is better.
import { leadsToYear } from './cards'
import {
  CARDS_AT,
  CARD_PLACES,
  CHANGES_PER_DAY,
  CHANGES_PER_WEEK,
  LEAK_MIN_PEOPLE,
  PLACE_REST_DAYS,
  type CardId,
  type CardPlace,
  type SalesReport,
  type SalesState,
} from './types'
import { daysSince } from './windows'

export interface Allowed {
  /** The number the AI gives back, from 1. */
  n: number
  place: CardPlace
  card: CardId
}

/** Empty when the day or the week is used up, or when no place had enough people. */
export function allowedCards(
  state: SalesState,
  now: Date,
  yearOnSale: boolean,
  { cards }: Pick<SalesReport, 'cards'>
): Allowed[] {
  const ages = state.changes.map((change) => daysSince(change.at, now))
  if (ages.filter((age) => age < 1).length >= CHANGES_PER_DAY) return []
  if (ages.filter((age) => age < 7).length >= CHANGES_PER_WEEK) return []

  return CARD_PLACES.flatMap((place) => {
    const own = state.changes.filter((change) => change.place === place)
    if (own.some((change) => daysSince(change.undoneAt ?? change.at, now) < PLACE_REST_DAYS))
      return []
    const { shown } = cards[state.cards[place]]
    if (typeof shown !== 'number' || shown < LEAK_MIN_PEOPLE) return []
    const takenBack = new Set(own.filter((change) => change.undoneAt).map((change) => change.to))
    return (CARDS_AT[place] as readonly CardId[])
      .filter((card) => card !== state.cards[place] && !takenBack.has(card))
      .filter((card) => yearOnSale || !leadsToYear(card))
      .map((card) => ({ place, card }))
  }).map((choice, i) => ({ n: i + 1, ...choice }))
}
