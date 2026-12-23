import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { CardFace } from '@/components/tarot/cards/CardFace'
import type { SavedTarotReading } from './historyClientUtils'
import styles from './history.module.css'
import { cardIdOf, mostDrawn, plainName } from './readingWords'
import { HISTORY_WORDS } from './words'

const MOST = 10

interface MostDrawnProps {
  readings: readonly SavedTarotReading[]
  /** Older ones are not counted yet. */
  hasMore: boolean
  locale: SiteLocale
  onChoose: (card: string) => void
}

/** The cards that keep coming back. Nothing to show while every card came once. */
export function MostDrawn({ readings, hasMore, locale, onChoose }: MostDrawnProps) {
  const words = HISTORY_WORDS[locale].most
  const cards = mostDrawn(readings, MOST)
  if (cards.length === 0) return null
  return (
    <Section title={words.title} lead={words.about(readings.length, hasMore)}>
      <ul className={styles.most}>
        {cards.map(({ card, drawn, reversed }) => {
          const name = plainName(card, locale)
          return (
            <li key={name}>
              <CardFace cardId={cardIdOf(card)} alt="" />
              <div>
                <Button kind="quiet" onClick={() => onChoose(name)}>
                  {name}
                </Button>
                <p>{words.times(drawn, reversed)}</p>
              </div>
            </li>
          )
        })}
      </ul>
    </Section>
  )
}
