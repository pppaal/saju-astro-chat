import { CardFace } from '@/components/tarot/cards/CardFace'
import styles from './history.module.css'
import { cardIdOf, type SavedCard } from './readingWords'

const MOST = 5

/** The first cards of a reading as one holds them in the hand. Their names stand beside it. */
export function Hand({ cards }: { cards: readonly SavedCard[] }) {
  return (
    <div className={styles.hand}>
      {cards.slice(0, MOST).map((card, i) => (
        <span key={i}>
          <CardFace cardId={cardIdOf(card)} alt="" reversed={card.isReversed} />
        </span>
      ))}
    </div>
  )
}
