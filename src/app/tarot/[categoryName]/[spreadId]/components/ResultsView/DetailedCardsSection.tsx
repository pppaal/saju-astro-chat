'use client'

import type { RefObject } from 'react'
import { Section } from '@/components/site/Section'
import styles from '../../reading.module.css'
import type { InterpretationResult, ReadingResult } from '../../types'
import { READING_WORDS } from '../../words'
import { DetailedCardItem } from './DetailedCardItem'

interface DetailedCardsSectionProps {
  readingResult: ReadingResult
  interpretation: InterpretationResult | null
  language: string
  revealedCards: number[]
  detailedSectionRef?: RefObject<HTMLDivElement | null>
}

/** Every card on its own, once all of them lie face up. */
export function DetailedCardsSection({
  readingResult,
  interpretation,
  language,
  revealedCards,
  detailedSectionRef,
}: DetailedCardsSectionProps) {
  if (revealedCards.length !== readingResult.drawnCards.length) return null

  const words = READING_WORDS[language === 'ko' ? 'ko' : 'en'].results
  // AI 해석 대기 중 — useTarotGame 가 카드 펼치는 동안 임시 fallback insight 를 채우고
  // 이후 LLM 응답이 오면 fallback=false 로 바뀜.
  const aiPending = interpretation?.fallback === true

  return (
    <div ref={detailedSectionRef} className={styles.each}>
      <Section title={words.each}>
        {readingResult.drawnCards.map((drawnCard, index) => {
          const cardInsight = interpretation?.card_insights?.[index]
          return (
            <DetailedCardItem
              key={index}
              drawnCard={drawnCard}
              index={index}
              // 자리 이름은 LLM 응답 우선, 없으면 순서.
              positionTitle={cardInsight?.position?.trim() || words.card(index + 1)}
              cardInsight={cardInsight}
              language={language}
              aiPending={aiPending}
            />
          )
        })}
      </Section>
    </div>
  )
}
