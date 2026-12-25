'use client'

import { memo } from 'react'
import site from '@/components/site/site.module.css'
import { CardFace } from '@/components/tarot/cards/CardFace'
import type { DrawnCard } from '@/lib/tarot/tarot.types'
import styles from '../../reading.module.css'
import type { CardInsight } from '../../types'
import { READING_WORDS } from '../../words'
import { renderWithLastSentenceHighlight } from './highlight'

interface DetailedCardItemProps {
  drawnCard: DrawnCard
  index: number
  positionTitle: string
  cardInsight?: CardInsight
  language: string
  // 부모(ResultsStage)에서 interpretation.fallback === true 일 때 (= AI 응답 대기 중) 전달
  aiPending?: boolean
}

/** The general meaning, at most two sentences or 200 letters: the reading itself is what counts here. */
function shortened(meaning: string): string {
  const text = meaning.trim()
  if (!text) return ''
  const sentences = text.match(/[^.!?。]+[.!?。]?/g) || [text]
  const out = sentences.slice(0, 2).join('').trim()
  if (out.length <= 200) return out
  const cut = out.slice(0, 200)
  const lastDot = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '))
  return lastDot > 100 ? cut.slice(0, lastDot + 1) : `${cut.trim()}…`
}

function DetailedCardItemBase({
  drawnCard: { card, isReversed },
  positionTitle,
  cardInsight,
  language,
  aiPending = false,
}: DetailedCardItemProps) {
  const isKo = language === 'ko'
  const words = READING_WORDS[isKo ? 'ko' : 'en'].results
  const side = isReversed ? card.reversed : card.upright
  const usual = shortened((isKo ? side.meaningKo || side.meaning : side.meaning) || '')
  const keywords = (isKo ? side.keywordsKo || side.keywords : side.keywords).slice(0, 5)
  const reading = cardInsight?.interpretation?.trim() || ''

  return (
    <article className={styles.one}>
      <div className={styles.picture}>
        <CardFace cardId={card.id} alt="" reversed={isReversed} />
      </div>
      <div className={styles.name}>
        <p className={styles.note}>{positionTitle}</p>
        <h3 className={site.h3}>
          {isKo ? card.nameKo || card.name : card.name}{' '}
          <span>({isReversed ? words.reversed : words.upright})</span>
        </h3>
        {keywords.length > 0 && <p className={styles.note}>{keywords.join(', ')}</p>}
      </div>
      <div className={styles.meaning}>
        <h4>{words.forYou}</h4>
        {reading ? (
          <p className={styles.reading}>{renderWithLastSentenceHighlight(reading, !aiPending)}</p>
        ) : (
          <p className={styles.note}>{aiPending ? words.writingCard : words.noText}</p>
        )}
        {usual && (
          <>
            <h4>{words.usual}</h4>
            <p className={styles.note}>{usual}</p>
          </>
        )}
      </div>
    </article>
  )
}

// AI 해석 스트리밍 중엔 부모가 ~120ms 마다 새 interpretation 스냅샷을 만들어
// card_insights 배열·객체가 매 틱 새로 생성된다. memo 없이는 카드 N장이 매
// 틱(초당 ~8회) 전부 리렌더 → 메인스레드가 막혀 로딩/카드 애니가 렉. 이 카드의
// *실제로 보이는* 값(해석 텍스트·자리·역방향·언어·대기상태)이 바뀔 때만
// 리렌더하도록 비교한다. cardInsight 는 객체 identity 가 아니라 그 카드가 쓰는
// 유일 필드(interpretation)로 비교한다.
export function arePropsEqual(prev: DetailedCardItemProps, next: DetailedCardItemProps): boolean {
  return (
    prev.drawnCard === next.drawnCard &&
    prev.index === next.index &&
    prev.language === next.language &&
    prev.positionTitle === next.positionTitle &&
    (prev.aiPending ?? false) === (next.aiPending ?? false) &&
    (prev.cardInsight?.interpretation ?? '') === (next.cardInsight?.interpretation ?? '')
  )
}

export const DetailedCardItem = memo(DetailedCardItemBase, arePropsEqual)
