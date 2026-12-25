'use client'

import { memo } from 'react'
import { Button } from '@/components/site/Button'
import { CardBack } from '@/components/tarot/cards/CardBack'
import { CardFace } from '@/components/tarot/cards/CardFace'
import type { CardColor } from '../../constants'
import styles from '../../reading.module.css'
import type { ReadingResult } from '../../types'
import { READING_WORDS } from '../../words'

interface HorizontalCardsGridProps {
  readingResult: ReadingResult
  selectedColor: CardColor
  language: string
  /** Not read here, but a change of it has to draw the row again. */
  revealedCards: number[]
  onCardReveal: (index: number) => void
  canRevealCard: (index: number) => boolean
  isCardRevealed: (index: number) => boolean
}

// memo — LLM 해석이 20s+ 스트리밍되는 동안 부모(ResultsStage)가 매 토큰마다 리렌더된다. props
// (카드 · revealedCards · 콜백)가 안 바뀌면 카드 줄은 다시 그리지 않는다.
/** The cards as they lie on the table. One that is still face down has a button to turn it over. */
export const HorizontalCardsGrid = memo(function HorizontalCardsGrid({
  readingResult,
  selectedColor,
  language,
  onCardReveal,
  canRevealCard,
  isCardRevealed,
}: HorizontalCardsGridProps) {
  const locale = language === 'ko' ? 'ko' : 'en'
  const words = READING_WORDS[locale].results
  return (
    <ol
      className={
        readingResult.drawnCards.length > 5 ? `${styles.cards} ${styles.many}` : styles.cards
      }
    >
      {readingResult.drawnCards.map(({ card, isReversed }, index) => {
        const name = locale === 'ko' ? card.nameKo || card.name : card.name
        const canReveal = canRevealCard(index)
        if (!isCardRevealed(index)) {
          return (
            <li key={index}>
              <CardBack src={selectedColor.backImage} width={176} first />
              <p>{words.card(index + 1)}</p>
              {canReveal ? (
                <Button kind="quiet" compact onClick={() => onCardReveal(index)}>
                  {words.turn}
                </Button>
              ) : (
                <small>{words.locked}</small>
              )}
            </li>
          )
        }
        return (
          <li key={index}>
            <CardFace cardId={card.id} alt="" size="large" reversed={isReversed} first />
            <p>{name}</p>
            {isReversed && <small>{words.reversed}</small>}
          </li>
        )
      })}
    </ol>
  )
})
