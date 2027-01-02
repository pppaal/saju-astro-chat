// Which cards the sales AI may pick today. Pure: asked once to write the numbered list, and once more under the lock
// before the change is written. Days are US Eastern calendar days, so "seven days later" is the same weekday, whatever
// second the daily job starts.
import { socialDayKey } from '@/lib/social/dayKey'
import { CARDS } from './cards'
import {
  CARDS_AT,
  CARD_PLACES,
  CHANGES_PER_DAY,
  CHANGES_PER_WEEK,
  PLACE_REST_DAYS,
  type CardId,
  type CardPlace,
  type SalesState,
  type WrittenCardId,
} from './types'

export interface Allowed {
  /** The number the AI gives back, from 1. */
  n: number
  place: CardPlace
  card: CardId
}

const dayNumber = (at: Date) => Date.parse(`${socialDayKey(at)}T00:00:00Z`) / 86_400_000
export const daysSince = (iso: string, now: Date) => dayNumber(now) - dayNumber(new Date(iso))

const isYearCard = (card: CardId) => CARDS[card as WrittenCardId]?.goal === 'year'

/** Empty when the day or the week is used up. */
export function allowedCards(state: SalesState, now: Date, yearOnSale: boolean): Allowed[] {
  const ages = state.changes.map((change) => daysSince(change.at, now))
  if (ages.filter((age) => age < 1).length >= CHANGES_PER_DAY) return []
  if (ages.filter((age) => age < 7).length >= CHANGES_PER_WEEK) return []

  return CARD_PLACES.flatMap((place) => {
    const own = state.changes.filter((change) => change.place === place)
    if (own.some((change) => daysSince(change.undoneAt ?? change.at, now) < PLACE_REST_DAYS))
      return []
    const takenBack = new Set(own.filter((change) => change.undoneAt).map((change) => change.to))
    return (CARDS_AT[place] as readonly CardId[])
      .filter((card) => card !== state.cards[place] && !takenBack.has(card))
      .filter((card) => yearOnSale || !isYearCard(card))
      .map((card) => ({ place, card }))
  }).map((choice, i) => ({ n: i + 1, ...choice }))
}
