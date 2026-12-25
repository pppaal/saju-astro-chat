'use client'

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { CARD_COLORS } from '@/app/tarot/[categoryName]/[spreadId]/constants'
import { DetailedCardsSection } from '@/app/tarot/[categoryName]/[spreadId]/components/ResultsView/DetailedCardsSection'
import { renderWithLastSentenceHighlight } from '@/app/tarot/[categoryName]/[spreadId]/components/ResultsView/highlight'
import { HorizontalCardsGrid } from '@/app/tarot/[categoryName]/[spreadId]/components/ResultsView/HorizontalCardsGrid'
import { GuidanceSection } from '@/app/tarot/[categoryName]/[spreadId]/components/stages/ResultsStage/GuidanceSection'
import { WaitingForReading } from '@/app/tarot/[categoryName]/[spreadId]/components/stages/ResultsStage/WaitingForReading'
import reading from '@/app/tarot/[categoryName]/[spreadId]/reading.module.css'
import type {
  InterpretationResult,
  ReadingResponse,
} from '@/app/tarot/[categoryName]/[spreadId]/types'
import { READING_WORDS } from '@/app/tarot/[categoryName]/[spreadId]/words'
import { CrisisWindow } from '@/components/counselor/chat/CrisisWindow'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { TextBoxField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import site from '@/components/site/site.module.css'
import { ChoiceList } from '@/components/tarot/ChoiceWindow'
import { START_WORDS } from '@/components/tarot/startWords'
import { preloadHelpCheck, useHelpFirst } from '@/hooks/useHelpFirst'
import { tarotCreditCostFor } from '@/lib/tarot/tarot-spreads-data'
import type { Spread } from '@/lib/tarot/tarot.types'
import { useInlineTarotAPI, useInlineTarotState, type TarotState } from './hooks'
import styles from './tarotWindow.module.css'
import { TAROT_WINDOW_WORDS } from './tarotWindowWords'

// FollowupChat — 결과 후 "한 장 더 뽑기" + "이 리딩에 대해 더 묻기" 두 기능을
// 같이 제공. 메인 타로 페이지에서 쓰던 컴포넌트 그대로 재사용해 인라인에서도
// 같은 데이터(clarifierCard / followupTurns) 가 히스토리에 저장되도록 한다.
const FollowupChat = dynamic(
  () =>
    import('@/app/tarot/[categoryName]/[spreadId]/components/stages/ResultsStage/FollowupChat').then(
      (m) => m.FollowupChat
    ),
  { ssr: false }
)

export interface TarotResultSummary {
  question: string
  spreadTitle: string
  cards: Array<{
    name: string
    isReversed: boolean
    position: string
    image: string
  }>
  overallMessage: string
  guidance?: string
  affirmation?: string
}

interface InlineTarotModalProps {
  isOpen: boolean
  onClose: () => void
  onComplete?: (result: TarotResultSummary) => void
  lang?: SiteLocale
  profile: {
    name?: string
    birthDate?: string
    birthTime?: string
    city?: string
    gender?: string
  }
  initialConcern?: string
  /** 인라인 타로가 호출된 origin — 타로 히스토리에 저장 시 배지로 노출.
   *  'destiny' (운명 상담사) / 'compat' (궁합 상담사) / undefined (메인 타로). */
  origin?: 'destiny' | 'compat'
}

const titleOf = (spread: Spread, locale: SiteLocale) =>
  locale === 'ko' ? spread.titleKo || spread.title : spread.title

/** The cards inside a chat: the question, how many cards, and the reading. The same reading as on /tarot. */
const InlineTarotModal = memo(function InlineTarotModal({
  isOpen,
  onClose,
  onComplete,
  lang = 'ko',
  profile,
  initialConcern = '',
  origin,
}: InlineTarotModalProps) {
  const words = TAROT_WINDOW_WORDS[lang]
  const start = START_WORDS[lang]
  const results = READING_WORDS[lang].results

  const stateManager = useInlineTarotState({ isOpen, initialConcern })
  const { state, actions, recommendedSpreads } = stateManager
  const api = useInlineTarotAPI({ stateManager, lang, profile, origin })

  // cleanup 핸들러는 ref 로 잡아 effect deps 에서 빼낸다 — `api` 자체가
  // useInlineTarotAPI 에서 매 렌더 새 객체 리터럴로 반환돼 reference 가
  // 불안정. 이 ref 없이 deps 에 `api` 를 그대로 넣으면 effect 가 매 렌더
  // 재실행되며 cleanup 이 매번 발화 → 진행 중인 interpret-stream fetch 를
  // 곧장 abort → AbortError 로 setStep('result') 가 안 불려 크리스탈볼
  // 스피너에서 영원히 멈춤. (메인 타로 페이지가 멀쩡한 이유: 거기는 cleanup
  // 패턴이 다름.)
  const cleanupRef = useRef(api.cleanup)
  useEffect(() => {
    cleanupRef.current = api.cleanup
  }, [api.cleanup])

  // in-flight fetch abort 는 *오직* 모달이 실제로 닫히거나(isOpen true→false)
  // unmount 될 때만 발화해야 한다. deps 를 [isOpen] 로만 잡아, 부모(Chat)가
  // onClose 인라인 화살표를 넘겨 리렌더마다 새 참조를 주더라도 이 effect 가
  // 재실행되지 않게 한다. (예전엔 keydown effect 의 cleanup 에 abort 가 섞여
  // 있고 deps 에 onClose 가 있어, next-auth 포커스 refetch 같은 부모 리렌더가
  // 진행 중인 유료 interpret-stream 을 중간에 abort → isSupersede 분기가 복구
  // 등록 전에 return → 크레딧은 차감됐는데 "카드를 읽고 있어요" 스피너에서
  // 영구 정지하던 버그가 있었다.)
  useEffect(() => {
    if (!isOpen) {
      return
    }
    return () => {
      cleanupRef.current?.()
    }
  }, [isOpen])

  // 도움 전화가 먼저 — 위기 메시지면 카드로 넘어가지 않는다.
  const help = useHelpFirst(lang)
  const boxRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (help.focusToken) boxRef.current?.focus()
  }, [help.focusToken])

  const chooseCards = async () => {
    const concern = state.concern.trim()
    if (!concern || (await help.ask(concern))) return
    if (!state.selectedSpread) actions.setSelectedSpread(recommendedSpreads[0] ?? null)
    actions.setStep('spread-select')
  }

  // The full tarot page, with the question already in its box
  const goToFullTarot = () => {
    const tarotContext = {
      profile,
      concern: state.concern,
      fromCounselor: true,
      timestamp: Date.now(),
    }
    sessionStorage.setItem('tarotContext', JSON.stringify(tarotContext))
    window.location.href = `/tarot?from=counselor`
  }

  const handleComplete = () => {
    // overallMessage 가 아직 비어있는 상태에서 사용자가 "대화 계속하기" 를
    // 눌렀다면 (streaming 끝나기 전 클릭) 부모 채팅에 빈 메시지가 들어가
    // "타로 결과가 안 나옴" 으로 보임. 빈 결과는 push 하지 않고 close 만.
    if (onComplete && state.selectedSpread && state.overallMessage.trim()) {
      onComplete({
        question: state.concern,
        spreadTitle:
          lang === 'ko'
            ? state.selectedSpread.titleKo || state.selectedSpread.title
            : state.selectedSpread.title,
        cards: state.drawnCards.map((dc, idx) => ({
          name: lang === 'ko' ? dc.card.nameKo || dc.card.name : dc.card.name,
          isReversed: dc.isReversed,
          position:
            lang === 'ko'
              ? state.selectedSpread!.positions[idx]?.titleKo ||
                state.selectedSpread!.positions[idx]?.title
              : state.selectedSpread!.positions[idx]?.title,
          image: dc.card.image,
        })),
        overallMessage: state.overallMessage,
        guidance: state.guidance || undefined,
        affirmation: state.affirmation || undefined,
      })
    }
    onClose()
  }

  if (!isOpen) return null

  const asked = state.concern && (
    <p className={styles.asked}>
      <span>{words.asked}</span>
      {state.concern}
    </p>
  )

  // Each step is a window of its own: it opens at its top and a screen reader says its title.
  if (state.step === 'concern') {
    return (
      <Dialog
        key="question"
        title={start.title}
        cross={words.close}
        onClose={onClose}
        actions={
          <Button disabled={!state.concern.trim()} onClick={() => void chooseCards()}>
            {words.next}
          </Button>
        }
      >
        <TextBoxField
          ref={boxRef}
          label={words.asked}
          placeholder={start.box.example}
          hint={words.hint}
          rows={3}
          value={state.concern}
          onChange={(event) => {
            void preloadHelpCheck()
            actions.setConcern(event.target.value)
          }}
        />
        <CrisisWindow help={help} note />
      </Dialog>
    )
  }

  // 'card-draw' is "draw again": the same question, and another number of cards if one likes.
  if (state.step !== 'result') {
    const spread = state.selectedSpread
    return (
      <Dialog
        key="cards"
        title={start.count.title}
        cross={words.close}
        onClose={onClose}
        actions={
          <>
            <Button
              busy={state.isDrawing}
              busyLabel={words.drawing}
              disabled={!spread}
              onClick={() => void api.drawCards()}
            >
              {words.draw(spread?.cardCount ?? 1)}
            </Button>
            <Button
              kind="second"
              disabled={state.isDrawing}
              onClick={() => actions.setStep('concern')}
            >
              {words.change}
            </Button>
          </>
        }
      >
        {asked}
        <ChoiceList
          title={start.count.title}
          choices={recommendedSpreads.map((each) => ({
            id: each.id,
            label: titleOf(each, lang),
            note: `${start.credits(tarotCreditCostFor(each.cardCount))}. ${
              (lang === 'ko' && each.descriptionKo) || each.description
            }`,
          }))}
          value={spread?.id ?? ''}
          onPick={(id) =>
            actions.setSelectedSpread(recommendedSpreads.find((each) => each.id === id) ?? null)
          }
        />
      </Dialog>
    )
  }

  // While the reading is being written there is nothing to take along yet. If it failed, one can still leave.
  const nothingYet = !state.overallMessage && !state.interpretFailed
  return (
    <Dialog
      key="reading"
      title={results.title}
      cross={words.close}
      wide
      onClose={onClose}
      actions={
        <>
          <Button disabled={nothingYet} onClick={handleComplete}>
            {words.toChat}
          </Button>
          <Button kind="second" disabled={nothingYet} onClick={goToFullTarot}>
            {words.onPage}
          </Button>
          <Button kind="quiet" onClick={actions.resetForDrawAgain}>
            {words.again}
          </Button>
        </>
      }
    >
      {asked}
      <Reading locale={lang} state={state} onRetry={api.retryInterpretation} />
    </Dialog>
  )
})

export default InlineTarotModal

interface ReadingProps {
  locale: SiteLocale
  state: TarotState
  onRetry: () => Promise<void>
}

/** The cards and what they say, in the parts of the tarot page. */
function Reading({ locale, state, onRetry }: ReadingProps) {
  const {
    concern,
    selectedCategory,
    selectedSpread,
    drawnCards,
    cardInsights,
    overallMessage,
    guidance,
    affirmation,
    readingId,
    interpretFailed,
    isDrawing,
  } = state
  const words = READING_WORDS[locale].results
  /** The words that were there when somebody pressed "Try again": they are not the new reading. */
  const [before, setBefore] = useState<string | null>(null)
  const writing = !interpretFailed && (isDrawing || before !== null)
  const waiting = writing && (!overallMessage || overallMessage === before)

  const readingResult: ReadingResponse | null = useMemo(() => {
    if (!selectedSpread) return null
    return {
      category: selectedCategory || 'general',
      spread: selectedSpread,
      drawnCards,
      questionContext: null,
    }
  }, [selectedCategory, selectedSpread, drawnCards])

  const interpretation: InterpretationResult = useMemo(
    () => ({
      overall_message: overallMessage,
      card_insights: drawnCards.map(({ card, isReversed }, at) => {
        const insight = cardInsights[at]
        const place = selectedSpread?.positions[at]
        const side = isReversed ? card.reversed : card.upright
        const usual = (locale === 'ko' && side.meaningKo) || side.meaning
        const text = insight?.interpretation ?? ''
        return {
          position:
            insight?.position || (locale === 'ko' && place?.titleKo) || place?.title || `${at + 1}`,
          card_name: card.name,
          is_reversed: isReversed,
          // Until a card is read, its general meaning stands in for it. That has a place of its own.
          interpretation: text === usual ? '' : text,
        }
      }),
      guidance,
      affirmation,
      fallback: writing,
    }),
    [
      overallMessage,
      drawnCards,
      cardInsights,
      selectedSpread,
      guidance,
      affirmation,
      writing,
      locale,
    ]
  )
  const faceUp = useMemo(() => drawnCards.map((_, at) => at), [drawnCards])

  if (!readingResult) return null

  const again = async () => {
    setBefore(overallMessage)
    try {
      await onRetry()
    } finally {
      setBefore(null)
    }
  }

  return (
    <div className={styles.result}>
      <HorizontalCardsGrid
        readingResult={readingResult}
        selectedColor={CARD_COLORS[0]}
        language={locale}
        revealedCards={faceUp}
        onCardReveal={ignore}
        canRevealCard={yes}
        isCardRevealed={yes}
      />

      {interpretFailed ? (
        <div role="alert" className={styles.failed}>
          <h3 className={site.h3}>{words.failed.title}</h3>
          <p>{words.failed.text}</p>
          <Button kind="second" onClick={() => void again()}>
            {words.failed.again}
          </Button>
        </div>
      ) : (
        <Section title={words.whole}>
          {waiting ? (
            <WaitingForReading locale={locale} />
          ) : (
            <p className={reading.reading} aria-busy={writing || undefined}>
              {renderWithLastSentenceHighlight(overallMessage, !writing)}
              {writing && <span className={reading.pen} aria-hidden="true" />}
            </p>
          )}
        </Section>
      )}

      <DetailedCardsSection
        readingResult={readingResult}
        interpretation={interpretation}
        language={locale}
        revealedCards={faceUp}
      />

      {!interpretFailed && !writing && (
        <>
          {guidance && <GuidanceSection guidance={guidance} language={locale} />}
          {affirmation && <p className={styles.wish}>{affirmation}</p>}
          {/* PATCHes the saved row, which is there once readingId is. */}
          <FollowupChat
            readingResult={readingResult}
            interpretation={interpretation}
            userTopic={concern}
            language={locale}
            readingId={readingId}
          />
        </>
      )}
    </div>
  )
}

const yes = () => true
const ignore = () => undefined
