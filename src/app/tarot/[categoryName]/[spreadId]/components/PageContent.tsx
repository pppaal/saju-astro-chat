import { useEffect, useRef, type RefObject } from 'react'
import { Loading } from '@/components/site/Loading'
import { Notice, type NoticeAction } from '@/components/site/Notice'
import site from '@/components/site/site.module.css'
import { CardPickingScreen } from '@/components/tarot/CardPickingScreen'
import { enabledLocale } from '@/i18n/localeSwitch'
import type { TarotQuestionAnalysisSnapshot } from '@/lib/tarot/questionFlow'
import type { Spread } from '@/lib/tarot/tarot.types'
import type { TarotDrawError } from '../../../utils/errorHandling'
import type { CardColor } from '../constants'
import type { GameState, InterpretationResult, ReadingResponse } from '../types'
import { READING_WORDS } from '../words'
import DeckSelector from './DeckSelector'
import { NoSpread } from './NoSpread'
import { SavedCardsSignInPanel } from './SavedCardsSignInPanel'
import { StageTop } from './StageTop'
import { ResultsStage } from './stages/ResultsStage'

export interface PageContentProps {
  gameState: GameState
  spreadInfo: Spread | null
  selectedColor: CardColor
  selectedIndices: number[]
  selectionOrderMap: Map<number, number>
  revealedCards: number[]
  isSpreading: boolean
  userTopic: string
  questionAnalysis: TarotQuestionAnalysisSnapshot | null
  readingResult: ReadingResponse | null
  interpretation: InterpretationResult | null
  drawError: TarotDrawError | null
  detailedSectionRef: RefObject<HTMLDivElement | null>
  isSaving: boolean
  isSaved: boolean
  saveMessage: string
  /** 자동 저장 후 부여된 서버 readingId — followup / 클래리파이어 PATCH 에 사용. */
  readingId?: string | null
  isGuestUser: boolean
  signInUrl: string
  handleColorSelect: (color: CardColor) => void
  handleStartReading: () => void
  /** 비로그인으로 카드를 다 골랐을 때 '가입하고 리딩 보기' — 고른 자리를 실은 로그인 모달을 연다. */
  handleSignInForCards?: () => void
  handleCardClick: (index: number) => void
  handleCardReveal: (index: number) => void
  handleRedraw: () => void
  handleRetryDraw: () => void
  isCardRevealed: (index: number) => boolean
  canRevealCard: (index: number) => boolean
  handleSaveReading: () => Promise<void>
  handleReset: () => void
  interpretationFailed?: boolean
  handleRetryInterpretation?: () => void
  language: string
  /** "이 리딩 다시 열기" 복원 시 채워짐 — 저장된 followup 대화 turn. */
  initialFollowupTurns?: Array<{ role: 'user' | 'assistant'; content: string }> | null
  /** 복원하는 리딩이 이미 보충 카드를 뽑았는지 — 클래리파이어 버튼 초기 잠금. */
  initialClarifierUsed?: boolean
}

/** One step of the reading at a time, inside the page that page.tsx draws around it. */
export function PageContent(props: PageContentProps) {
  const { gameState, spreadInfo, language, drawError } = props
  const locale = enabledLocale(language)
  const words = READING_WORDS[locale]
  useTopOfNewStep(gameState)

  if (gameState === 'loading') return <Waiting title={words.waiting.ready} locale={locale} />

  if (!spreadInfo && !drawError) return <NoSpread language={language} />

  if (gameState === 'error' || !spreadInfo) {
    const back: NoticeAction = { label: words.problem.back, href: '/tarot' }
    if (drawError?.code === 'credit_exhausted') {
      const { title, text, go } = words.problem.credits
      return (
        <Notice
          kind="error"
          as="h1"
          art="coin"
          locale={locale}
          title={title}
          text={text}
          actions={[{ label: go, href: '/pricing' }, back]}
        />
      )
    }
    if (drawError?.code === 'auth_failed') {
      const { title, text, go } = words.problem.signIn
      return (
        <Notice
          kind="error"
          as="h1"
          art="key"
          locale={locale}
          title={title}
          text={text}
          actions={[{ label: go, href: props.signInUrl }, back]}
        />
      )
    }
    // 일시적(네트워크/서버) 드로우 실패에만 같은 화면 재시도 노출. 크레딧/인증 에러는 재시도해도
    // 또 실패하므로 위에서 각자의 액션(충전/로그인)만. spreadInfo 자체가 없는(잘못된 접근)
    // 경우도 재시도 대상 아님.
    const canRetry = gameState === 'error' && !!spreadInfo && drawError != null
    return (
      <Notice
        kind="error"
        as="h1"
        locale={locale}
        title={words.problem.other}
        text={drawError?.message || undefined}
        actions={
          canRetry ? [{ label: words.problem.again, onClick: props.handleRetryDraw }, back] : [back]
        }
      />
    )
  }

  if (gameState === 'color-select') {
    return (
      <DeckSelector
        spreadInfo={spreadInfo}
        selectedColor={props.selectedColor}
        userTopic={props.userTopic}
        language={locale}
        isGuestUser={props.isGuestUser}
        signInUrl={props.signInUrl}
        onColorSelect={props.handleColorSelect}
        onStartReading={props.handleStartReading}
      />
    )
  }

  if (gameState === 'revealing') return <Waiting title={words.waiting.laying} locale={locale} />

  if (gameState === 'interpreting') return <Waiting title={words.waiting.reading} locale={locale} />

  if (gameState === 'results' && props.readingResult) {
    return <ResultsStage {...props} readingResult={props.readingResult} language={locale} />
  }

  return (
    <>
      <StageTop
        title={words.pick.title(spreadInfo.cardCount)}
        lead={words.pick.lead(spreadInfo.cardCount)}
        asked={{ label: words.asked, question: props.userTopic }}
      />
      <CardPickingScreen
        words={words.pick}
        cards={spreadInfo.cardCount}
        backImage={props.selectedColor.backImage}
        selectedIndices={props.selectedIndices}
        selectionOrderMap={props.selectionOrderMap}
        gameState={gameState}
        isSpreading={props.isSpreading}
        onCardClick={props.handleCardClick}
        onRedraw={props.handleRedraw}
      >
        {gameState === 'signin-required' && props.handleSignInForCards ? (
          <SavedCardsSignInPanel
            language={language}
            onSignIn={props.handleSignInForCards}
            onPickAgain={props.handleRedraw}
          />
        ) : null}
      </CardPickingScreen>
    </>
  )
}

function Waiting({ title, locale }: { title: string; locale: 'en' | 'ko' }) {
  return (
    <>
      <StageTop title={title} />
      <div className={site.loadingPage}>
        <Loading locale={locale} />
      </div>
    </>
  )
}

/** The button that led on stood at the end of a long page. The next step starts at its top. */
function useTopOfNewStep(step: GameState) {
  const before = useRef(step)
  useEffect(() => {
    const from = before.current
    before.current = step
    // The sign-in words take the place of the deck; the picked cards above them stay where they are.
    if (from === step || from === 'loading' || step === 'signin-required') return
    window.scrollTo({ top: 0 })
  }, [step])
}
