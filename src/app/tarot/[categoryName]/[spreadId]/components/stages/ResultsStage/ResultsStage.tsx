import type { RefObject } from 'react'
import { Button, ButtonLink } from '@/components/site/Button'
import { Section } from '@/components/site/Section'
import site from '@/components/site/site.module.css'
import { ShareTarotButton } from '@/components/tarot/ShareTarotButton'
import { buildShareDataFromReading } from '@/components/tarot/shareCardData'
import type { TarotQuestionAnalysisSnapshot } from '@/lib/tarot/questionFlow'
import styles from '../../../reading.module.css'
import type { CardColor } from '../../../constants'
import type { InterpretationResult, ReadingResponse } from '../../../types'
import { READING_WORDS } from '../../../words'
import { DetailedCardsSection } from '../../ResultsView/DetailedCardsSection'
import { renderWithLastSentenceHighlight } from '../../ResultsView/highlight'
import { HorizontalCardsGrid } from '../../ResultsView/HorizontalCardsGrid'
import { StageTop } from '../../StageTop'
import { FollowupChat } from './FollowupChat'
import { GuidanceSection } from './GuidanceSection'
import { WaitingForReading } from './WaitingForReading'

export interface ResultsStageProps {
  readingResult: ReadingResponse
  interpretation: InterpretationResult | null
  selectedColor: CardColor
  revealedCards: number[]
  detailedSectionRef: RefObject<HTMLDivElement | null>
  language: string
  userTopic: string
  questionAnalysis: TarotQuestionAnalysisSnapshot | null
  isGuestUser: boolean
  handleCardReveal: (index: number) => void
  canRevealCard: (index: number) => boolean
  isCardRevealed: (index: number) => boolean
  isSaving: boolean
  isSaved: boolean
  saveMessage: string
  /** 서버 저장 후 부여된 ID — FollowupChat 이 PATCH 로 클래리파이어 / 채팅
   *  turn 을 같은 row 에 추가 저장할 때 사용. null 이면 미저장 상태. */
  readingId?: string | null
  handleSaveReading: () => Promise<void>
  handleReset: () => void
  interpretationFailed?: boolean
  handleRetryInterpretation?: () => void
  /** "이 리딩 다시 열기" 복원 시 채워짐 — 저장된 followup 대화 turn. */
  initialFollowupTurns?: Array<{ role: 'user' | 'assistant'; content: string }> | null
  /** 복원하는 리딩이 이미 보충 카드를 뽑았는지 — 클래리파이어 버튼 초기 잠금. */
  initialClarifierUsed?: boolean
}

export function ResultsStage({
  readingResult,
  interpretation: insight,
  selectedColor,
  revealedCards,
  detailedSectionRef,
  language,
  userTopic,
  questionAnalysis,
  isGuestUser,
  handleCardReveal,
  canRevealCard,
  isCardRevealed,
  isSaving,
  isSaved,
  saveMessage,
  readingId = null,
  handleSaveReading,
  handleReset,
  interpretationFailed = false,
  handleRetryInterpretation,
  initialFollowupTurns,
  initialClarifierUsed,
}: ResultsStageProps) {
  const locale = language === 'ko' ? 'ko' : 'en'
  const words = READING_WORDS[locale]
  const aiPending = insight?.fallback === true && !interpretationFailed
  const done = !aiPending && !!insight?.overall_message

  // 자동 저장은 page.tsx 의 effect 한 곳에서만 (status==='authenticated' +
  // readingSignature 별 최대 3회 재시도 cap). 여기 있던 중복 effect 는
  // 재시도 cap 이 없어 영구 실패 시 isSaving 토글로 무한 루프 위험 → 제거.
  // 자동 저장이 실패해도 아래 저장 버튼으로 사용자가 만회.
  const { spread } = readingResult
  const saveFailed = saveMessage.startsWith('저장 실패') || saveMessage.startsWith('Save failed')

  return (
    <>
      <StageTop
        title={questionAnalysis?.direct_answer?.trim() || words.results.title}
        lead={questionAnalysis?.question_summary?.trim() || undefined}
        asked={{ label: words.asked, question: userTopic }}
      />
      <p className={styles.about}>
        {locale === 'ko' ? spread.titleKo || spread.title : spread.title}
        {!isGuestUser && done && isSaved && `. ${words.results.saved}.`}
      </p>

      <HorizontalCardsGrid
        readingResult={readingResult}
        selectedColor={selectedColor}
        language={locale}
        revealedCards={revealedCards}
        onCardReveal={handleCardReveal}
        canRevealCard={canRevealCard}
        isCardRevealed={isCardRevealed}
      />

      {/* 자동 저장이 (모바일 일시 오류 등으로) 실패해도 사용자가 직접 만회할 수 있게 — 로그인
          사용자 + 정상 LLM 해석 도착 후에만. (#1072 자동저장 도입 후 무음 누락 보완) */}
      {!isGuestUser && done && !isSaved && (
        <div className={styles.save}>
          <Button
            kind="second"
            compact
            busy={isSaving}
            busyLabel={words.results.saving}
            onClick={() => void handleSaveReading()}
          >
            {words.results.save}
          </Button>
          {saveFailed && (
            <p role="alert" className={styles.note}>
              {words.results.saveFailed}
            </p>
          )}
        </div>
      )}

      {(insight?.overall_message || aiPending) && (
        <Section title={words.results.whole}>
          {insight?.overall_message ? (
            <p className={styles.reading} aria-busy={aiPending || undefined}>
              {renderWithLastSentenceHighlight(insight.overall_message, !aiPending)}
              {aiPending && <span className={styles.pen} aria-hidden="true" />}
            </p>
          ) : (
            <WaitingForReading locale={locale} />
          )}
        </Section>
      )}

      {interpretationFailed && (
        <div role="alert" className={styles.failed}>
          <h2 className={site.h3}>{words.results.failed.title}</h2>
          <p>{words.results.failed.text}</p>
          <Button onClick={handleRetryInterpretation}>{words.results.failed.again}</Button>
        </div>
      )}

      <DetailedCardsSection
        readingResult={readingResult}
        interpretation={insight}
        language={locale}
        revealedCards={revealedCards}
        detailedSectionRef={detailedSectionRef}
      />

      {insight?.guidance && <GuidanceSection guidance={insight.guidance} language={locale} />}

      {done && (
        <>
          <Section title={words.results.share.title} lead={words.results.share.text}>
            <ShareTarotButton
              data={buildShareDataFromReading(readingResult, insight, userTopic, locale === 'ko')}
              language={locale}
              body={insight.overall_message}
            />
          </Section>
          <FollowupChat
            readingResult={readingResult}
            interpretation={insight}
            userTopic={userTopic}
            language={locale}
            readingId={readingId}
            initialFollowupTurns={initialFollowupTurns}
            initialClarifierUsed={initialClarifierUsed}
          />
        </>
      )}

      <div className={styles.end}>
        <Button kind="second" onClick={handleReset}>
          {words.results.next}
        </Button>
        {!isGuestUser && (
          <ButtonLink kind="quiet" href="/tarot/history">
            {words.results.history}
          </ButtonLink>
        )}
      </div>
    </>
  )
}
