import type { SiteLocale } from '@/components/site/links'
import { findCardImageBySavedName } from '@/lib/tarot/cardNameIndex'
import type { SavedTarotReading } from './historyClientUtils'
import { HISTORY_WORDS } from './words'

export type SavedCard = Pick<SavedTarotReading['cards'][number], 'name' | 'nameKo' | 'isReversed'>

/** Its number in the deck, for the picture. Below zero when no card has this name. */
export const cardIdOf = (card: SavedCard): number => findCardImageBySavedName(card, 0).id

/** 'Six of Cups'. A saved reading may hold the name in the other language only. */
export function plainName(card: SavedCard, locale: SiteLocale): string {
  const known = findCardImageBySavedName(card, 0)
  return locale === 'ko' ? card.nameKo || known.nameKo : known.name
}

/** 'Six of Cups (reversed)' */
export function cardName(card: SavedCard, locale: SiteLocale): string {
  const name = plainName(card, locale)
  return card.isReversed ? HISTORY_WORDS[locale].reversed(name) : name
}

export const spreadName = ({ spread }: SavedTarotReading, locale: SiteLocale) =>
  (locale === 'ko' && spread.titleKo) || spread.title

/** The question, or the name of the spread when none was asked. */
export const readingTitle = (reading: SavedTarotReading, locale: SiteLocale): string =>
  reading.question || spreadName(reading, locale)

/** For <Facts>: the day, the spread, where it was done. What the title says already is left out. */
export function readingFacts(reading: SavedTarotReading, locale: SiteLocale, day: string) {
  const spread = spreadName(reading, locale)
  return [
    day,
    spread !== readingTitle(reading, locale) && spread,
    HISTORY_WORDS[locale].sources[reading.source ?? ''],
  ].filter((fact) => typeof fact === 'string')
}

/** Does the question or a card hold these words? Both languages count. */
export function matches(reading: SavedTarotReading, search: string): boolean {
  const wanted = search.trim().toLowerCase()
  return [reading.question, ...reading.cards.flatMap(({ name, nameKo }) => [name, nameKo])].some(
    (text) => text?.toLowerCase().includes(wanted)
  )
}

export interface DrawnCard {
  card: SavedCard
  drawn: number
  reversed: number
}

/** The cards that came more than once, the most frequent first. */
export function mostDrawn(readings: readonly SavedTarotReading[], atMost: number): DrawnCard[] {
  const counts = new Map<string, DrawnCard>()
  for (const card of readings.flatMap(({ cards }) => cards)) {
    const count = counts.get(card.name) ?? { card, drawn: 0, reversed: 0 }
    count.drawn += 1
    if (card.isReversed) count.reversed += 1
    counts.set(card.name, count)
  }
  return [...counts.values()]
    .filter(({ drawn }) => drawn > 1)
    .sort((a, b) => b.drawn - a.drawn)
    .slice(0, atMost)
}
