import type { MouseEvent } from 'react'
import { Facts } from '@/components/site/Article'
import { IconButton } from '@/components/site/Button'
import { CloseMark } from '@/components/site/icons'
import type { SiteLocale } from '@/components/site/links'
import { Prose } from '@/components/site/Prose'
import { Hand } from './Hand'
import type { SavedTarotReading } from './historyClientUtils'
import styles from './history.module.css'
import { cardName, readingFacts, readingTitle } from './readingWords'
import { addressOf } from './useOpenReading'
import { HISTORY_WORDS } from './words'

const NAMES = 5

export const rowId = (reading: SavedTarotReading) => `row-${reading.id}`

export interface ReadingRowsProps {
  readings: readonly SavedTarotReading[]
  locale: SiteLocale
  dayOf: (timestamp: number) => string
  onOpen: (reading: SavedTarotReading) => void
  onDelete: (reading: SavedTarotReading) => void
}

/** One row for each reading: the question, the day, the cards. The whole row opens it. */
export function ReadingRows({ readings, locale, dayOf, onOpen, onDelete }: ReadingRowsProps) {
  const words = HISTORY_WORDS[locale]
  const open = (reading: SavedTarotReading) => (event: MouseEvent) => {
    // With a key held down the browser opens a new tab, as with any other link.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    onOpen(reading)
  }
  return (
    <ul className={styles.rows}>
      {readings.map((reading) => {
        const title = readingTitle(reading, locale)
        const names = reading.cards.slice(0, NAMES).map((card) => cardName(card, locale))
        const rest = reading.cards.length - names.length
        return (
          <li key={reading.id} className={styles.row}>
            <Prose>
              <h3>
                <a id={rowId(reading)} href={addressOf(reading.id)} onClick={open(reading)}>
                  {title}
                </a>
              </h3>
            </Prose>
            <Facts items={readingFacts(reading, locale, dayOf(reading.timestamp))} />
            <div className={styles.cards}>
              <Hand cards={reading.cards} />
              <p>
                {names.join(', ')}
                {rest > 0 && ` ${words.andMore(rest)}`}
              </p>
            </div>
            <div className={styles.delete}>
              <IconButton label={words.remove.label(title)} onClick={() => onDelete(reading)}>
                <CloseMark />
              </IconButton>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
