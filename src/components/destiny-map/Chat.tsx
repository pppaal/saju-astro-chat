'use client'

import React, { memo } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { cardsAsAnswer } from '@/components/counselor/chat/cardsAsAnswer'
import { Composer } from '@/components/counselor/chat/Composer'
import { CrisisWindow } from '@/components/counselor/chat/CrisisWindow'
import { Thread } from '@/components/counselor/chat/Thread'
import { CHAT_WORDS } from '@/components/counselor/chat/words'
import LastFreeQuestionNotice from '@/components/counselor/LastFreeQuestionNotice'
import { useSeedEvent } from '@/components/chat'
import { useChatAutoSave } from '@/hooks/useChatAutoSave'
import { useChatAutoScroll } from '@/hooks/useChatAutoScroll'
import { useClarifierCard } from '@/hooks/useClarifierCard'
import { loadPendingChat } from '@/lib/chat/pendingChat'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { type TarotResultSummary } from './InlineTarotModal'
import type { Message } from './chat-constants'
import {
  lastTurnSources,
  NO_CHART_SOURCES,
  type ChatProps,
  type DestinySources,
} from './chat-types'
import { generateMessageId } from './chat-utils'
import { useChatApi } from './hooks/useChatApi'
import { useChatSession } from './hooks/useChatSession'
import { useFileUpload } from './hooks/useFileUpload'

const InlineTarotModal = dynamic(() => import('./InlineTarotModal'), { ssr: false })
const ClarifierCardModal = dynamic(() => import('@/components/tarot/ClarifierCardModal'), {
  ssr: false,
})

/** The conversation of the destiny counselor: the thread and the box. The page around it has the bar. */
const Chat = memo(function Chat({
  profile,
  initialContext = '',
  lang = 'ko',
  seedEvent = 'chat:seed',
  saju,
  astro,
  advancedAstro,
  predictionContext,
  userContext,
  chatSessionId: _chatSessionId,
  onSaveMessage,
  autoScroll = true,
  ragSessionId,
  autoSendSeed = false,
  initialInput,
  initialSessionId,
  initialSources,
  onSourcesChange,
  onSessionChange,
  onSendBlocked,
  start,
}: ChatProps) {
  const effectiveLang = lang === 'ko' ? 'ko' : 'en'

  const {
    sessionIdRef,
    messages,
    setMessages,
    sessionLoaded,
    sessionHistory,
    loadSessionHistory,
    loadSession,
  } = useChatSession({ initialContext })

  // initialInput(?draft=) 은 마운트 때 한 번만 — 사용자가 직접 보낸다(자동 전송 없음).
  const [input, setInput] = React.useState(initialInput ?? '')
  // 바뀔 때마다 입력창에 커서를 둔다(키보드가 화면을 덮는 폰은 빼고) — 예시 질문을 고른 뒤.
  const [focusTurn, setFocusTurn] = React.useState(0)
  const fillInput = React.useCallback((text: string) => {
    setInput(text)
    setFocusTurn((n) => n + 1)
  }, [])
  const [notice, setNotice] = React.useState<string | null>(null)
  // 이번 상담에 넣을 데이터 소스(사주/점성). 메인에서 고른 값(initialSources)으로
  // 시작하고, 없으면 둘 다. 이후 입력창에서 언제든 전환. (사람 전환·새 채팅 시
  // Chat 이 key 로 remount 되므로 그때 다시 initialSources 가 적용된다 — 부모는
  // onSourcesChange 로 받은 마지막 선택을 initialSources 로 다시 넘긴다.)
  const [sources, setSources] = React.useState<DestinySources>(
    initialSources ?? { saju: true, astro: true }
  )
  const changeSources = React.useCallback(
    (next: DestinySources) => {
      setSources(next)
      onSourcesChange?.(next)
    },
    [onSourcesChange]
  )
  // 불러온 대화가 쓰던 범위(마지막 소스 태그)로 선택을 맞춘다 — 태그 없는 옛 저장본이면 그대로.
  const restoreSourcesFrom = React.useCallback(
    (loaded: Message[] | null) => {
      const restored = lastTurnSources(loaded)
      if (restored) changeSources(restored)
    },
    [changeSources]
  )
  const [showTarotModal, setShowTarotModal] = React.useState(false)
  const [activeSessionId, setActiveSessionId] = React.useState<string | null>(null)

  const messagesEndRef = React.useRef<HTMLDivElement | null>(null)
  // 클래리파이어 직후 자동 스크롤 hijack 끄기 — 자세한 정책은
  // useClarifierCard 참조. 3 화면 공통.
  const suspendAutoScrollRef = React.useRef(false)

  const { cvText, cvName, parsingPdf, handleFileUpload, clearFile } = useFileUpload({
    lang,
    setNotice,
  })

  const {
    loading,
    retryCount,
    connectionStatus,
    followUpQuestions,
    setFollowUpQuestions,
    handleSend: apiHandleSend,
    showCrisisModal,
    setShowCrisisModal,
    retryLastAnswer,
    queueResumeText,
    outerSendRef,
  } = useChatApi({
    sessionIdRef,
    messages,
    setMessages,
    profile,
    lang,
    saju,
    astro,
    advancedAstro,
    predictionContext,
    userContext,
    sources,
    cvText,
    ragSessionId,
    autoScroll,
    messagesEndRef,
    onSaveMessage,
    setNotice,
    // 게스트 진행 드래프트 보존/정리는 공용 훅(useCounselorChat)으로 이동 —
    // 서버 세션이 생기면(_chatSessionId) 서버가 정본이라 드래프트 제거.
    chatSessionId: _chatSessionId,
  })

  // 게스트 진행 채팅 복원 — 한도→로그인/구매로 풀 리로드된 뒤, 서버 세션 resume
  // (initialSessionId)이 아닌 맨몸 진입이면 localStorage 드래프트에서 직전 대화를
  // 되살린다(게스트는 서버 저장이 안 되므로 이게 유일한 단서). 마운트 1회.
  const draftHandledRef = React.useRef(false)
  React.useEffect(() => {
    if (draftHandledRef.current) return
    draftHandledRef.current = true
    if (initialSessionId) return // 서버 세션 resume 중 — 드래프트보다 우선
    const draft = loadPendingChat<{ messages: typeof messages }>('destiny')
    const restored = (draft?.messages ?? []).filter(
      (m) => !!m && (m.role === 'user' || m.role === 'assistant')
    )
    // 마지막 메시지가 아직 답을 못 받은 user 질문이면 떼어내 자동 재전송 대상으로
    // 만든다(인증 확인 시 1회 재전송은 공용 훅이 처리). 안 떼면 handleSend 가
    // user 메시지를 한 번 더 추가해 화면에 같은 질문이 두 번 뜬다.
    if (restored.length > 0 && restored[restored.length - 1]?.role === 'user') {
      const last = restored.pop()
      const text = last && typeof last.content === 'string' ? last.content.trim() : ''
      if (text) queueResumeText(text)
    }
    if (restored.length > 0) {
      setMessages((prev) => [...prev.filter((m) => m.role === 'system'), ...restored])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleSend = React.useCallback(
    async (directText?: string, options?: { isRetry?: boolean }) => {
      const text = directText || input.trim()
      if (!text) {
        return
      }
      // 답변 스트리밍 중에 한 번 더 보내려는 경우 — 입력은 보존하고 안내만 띄운다.
      // 재시도 흐름(isRetry)에는 적용 안 함 — 자동 재호출이라 사용자 텍스트가 없으니
      // 안내가 의미 없음.
      if (loading && !options?.isRetry) {
        setNotice(CHAT_WORDS[effectiveLang].stillWriting)
        return
      }
      // 부모 가드 — 생년월일·출생시간이 없으면 전송 대신 입력 창을 띄운다.
      // 입력은 지우지 않고 그대로 둬, 정보 저장 후 그대로 다시 보낼 수 있게 한다.
      if (onSendBlocked?.(text)) {
        return
      }
      setInput('')
      await apiHandleSend(text, options)
    },
    [input, apiHandleSend, onSendBlocked, loading, effectiveLang]
  )

  const handleSendRef = React.useRef<
    (text?: string, options?: { isRetry?: boolean }) => Promise<void>
  >(null!)
  React.useEffect(() => {
    handleSendRef.current = handleSend
    // 공용 훅(useCounselorChat)의 "다시 시도" / 로그인 후 자동 재전송이 이
    // wrapper(가드 포함)를 거치도록 등록 — wrapper 가 두 번째 인자를
    // useChatApi.handleSend 에 그대로 forward 하므로 retry flag 가 끝까지
    // 전달된다.
    outerSendRef.current = handleSend
  }, [handleSend, outerSendRef])

  const handleFollowUp = React.useCallback(
    (question: string) => {
      setFollowUpQuestions([])
      setInput('')
      handleSendRef.current(question)
    },
    [setFollowUpQuestions]
  )

  React.useEffect(() => {
    setActiveSessionId(sessionIdRef.current)
  }, [sessionIdRef])

  // 페이지 상단이 현재 채팅 제목을 띄우고 메뉴가 이름 변경·삭제를 할 수 있도록 활성 session
  // 정보를 부모로 전달. activeSessionId 가 바뀔 때 + sessionHistory 가 갱신될 때마다.
  React.useEffect(() => {
    if (!onSessionChange || !activeSessionId) return
    const current = sessionHistory.find((s) => s.id === activeSessionId)
    onSessionChange({ sessionId: activeSessionId, title: current?.title ?? null })
  }, [activeSessionId, sessionHistory, onSessionChange])

  // 자동 저장 — 공통 hook (debounce + beforeunload sendBeacon).
  // 이 채팅이 "누구 사주"인지를 저장 payload 에 실어, 세션 생성 시 서버가 meta 로
  // 박게 한다. 메뉴가 과거 채팅마다 그 사람 이름을 보여주고(현재 사람으로
  // 도배되지 않게), 후속으로 재개 시 그 사람 컨텍스트를 복원하는 기반이 된다.
  // useMemo 로 참조 안정화 — autosave effect 가 매 렌더 재실행되지 않게.
  // 출생 식별 전체(좌표·시간대 포함)를 저장 — 재개 시 useCounselorData 가
  // 이걸로 그 사람 사주를 정확히 다시 계산한다. 일부만 저장하면 시주/하우스가
  // 현재 사용자 기준으로 어긋난다.
  const autoSaveExtra = React.useMemo(
    () => ({
      subject: {
        name: profile?.name,
        birthDate: profile?.birthDate,
        birthTime: profile?.birthTime,
        birthTimeUnknown: profile?.birthTimeUnknown,
        gender: profile?.gender,
        latitude: profile?.latitude,
        longitude: profile?.longitude,
        city: profile?.city,
        timeZone: profile?.timeZone,
      },
    }),
    [
      profile?.name,
      profile?.birthDate,
      profile?.birthTime,
      profile?.birthTimeUnknown,
      profile?.gender,
      profile?.latitude,
      profile?.longitude,
      profile?.city,
      profile?.timeZone,
    ]
  )

  // sessionIdRef 를 그대로 넘긴다 — 다음 저장이 항상 지금 id 를 쓴다 (current 평가는 effect 안).
  useChatAutoSave({
    enabled: sessionLoaded,
    sessionId: sessionIdRef,
    locale: lang || 'ko',
    messages,
    extra: autoSaveExtra,
  })

  useSeedEvent({
    eventName: seedEvent,
    onSeed: (seedText) => {
      setInput(seedText)
      if (autoSendSeed) {
        handleSendRef.current?.(seedText)
      }
    },
  })

  // 자동 스크롤 — 공통 hook (3 화면 통합). messagesEndRef 는 위에서
  // 이미 만들어 useChatApi prop 으로 전달 중이라 externalRef 로 그대로 활용.
  const { scrollToBottomImmediate: scrollToLatest } = useChatAutoScroll({
    messages,
    loading,
    enabled: autoScroll,
    suspendRef: suspendAutoScrollRef,
    externalRef: messagesEndRef,
  })

  React.useEffect(() => {
    void loadSessionHistory()
  }, [loadSessionHistory])

  // Resume a past session when the page hands us an id (e.g. from
  // /destiny-counselor?session=…). Guarded so we only hit the
  // load endpoint once per id, even if the parent rerenders.
  const resumedSessionIdRef = React.useRef<string | null>(null)
  const [opening, setOpening] = React.useState(Boolean(initialSessionId))
  React.useEffect(() => {
    if (!initialSessionId) return
    if (resumedSessionIdRef.current === initialSessionId) return
    resumedSessionIdRef.current = initialSessionId
    void loadSession(initialSessionId).then((loaded) => {
      restoreSourcesFrom(loaded)
      setActiveSessionId(initialSessionId)
      setOpening(false)
      if (!loaded) setNotice(CHAT_WORDS[effectiveLang].openFailed)
      scrollToLatest()
    })
  }, [initialSessionId, loadSession, scrollToLatest, restoreSourcesFrom, effectiveLang])

  const router = useRouter()
  // '내 차트' — 통합 명식 리포트(/integrated-report)로 진입. 프로필 출생정보를
  // 쿼리로 넘긴다(없으면 페이지가 샘플로 폴백). gender 는 페이지가 'female' |
  // else→'male' 로만 분기하므로 거기 맞춰 정규화.
  const goToChart = React.useCallback(() => {
    const p = profile
    const params = new URLSearchParams()
    if (p?.birthDate) params.set('date', p.birthDate)
    if (p?.birthTime) params.set('time', p.birthTime)
    if (typeof p?.latitude === 'number') params.set('lat', String(p.latitude))
    if (typeof p?.longitude === 'number') params.set('lng', String(p.longitude))
    const g = (p?.gender ?? '').toString().toLowerCase()
    params.set(
      'gender',
      g === 'female' || g === 'f' || g === '여' || g === '여성' ? 'female' : 'male'
    )
    const qs = params.toString()
    router.push(qs ? `/integrated-report?${qs}` : '/integrated-report')
  }, [profile, router])
  // 시간 흐름은 캘린더 책임이라 /calendar 로 직접 진입.
  const goToFlow = React.useCallback(() => {
    router.push('/calendar')
  }, [router])

  // 🃏 클래리파이어 카드 — 공통 hook (compat/followup 동일). 정책 단일 출처.
  const clarifier = useClarifierCard({
    lang: effectiveLang,
    onSendUserText: (text) => {
      void handleSendRef.current?.(text)
    },
    onLockedNotice: setNotice,
    suspendAutoScrollRef,
  })

  const handleTarotComplete = (result: TarotResultSummary) => {
    setMessages((prev) => [
      ...prev,
      {
        role: 'assistant',
        content: cardsAsAnswer(result, effectiveLang),
        id: generateMessageId('assistant'),
        // 타로 결과 요약은 사주·점성 데이터를 안 쓴다 — 사주만/점성만 답변에서도 가려지지 않게.
        sources: { ...NO_CHART_SOURCES },
      },
    ])
  }

  const extractConcernFromMessages = React.useCallback(() => {
    const userMessages = messages.filter((m) => m.role === 'user').map((m) => m.content)
    return userMessages.slice(-2).join(' ').slice(0, 200)
  }, [messages])

  // 끝난 상담 답 개수 — '무료 질문 1개 남음' 안내가 새 답 뒤에만 크레딧을 다시 확인한다.
  const answerCount = messages.filter((m) => m.role === 'assistant' && !!m.content).length

  return (
    <>
      <Thread
        kind="destiny"
        locale={effectiveLang}
        messages={messages}
        loading={loading}
        retryCount={retryCount}
        start={start?.(fillInput, opening)}
        next={followUpQuestions}
        onNext={handleFollowUp}
        onTryAgain={retryLastAnswer}
        onOneMoreCard={clarifier.isLocked ? undefined : clarifier.buttonProps.onClick}
        endRef={messagesEndRef}
      />
      <Composer
        kind="destiny"
        locale={effectiveLang}
        value={input}
        onChange={setInput}
        onSend={() => void handleSend()}
        busy={loading}
        sources={sources}
        onSources={changeSources}
        file={{
          name: cvName,
          reading: parsingPdf,
          onPick: (event) => void handleFileUpload(event),
          onTakeOff: clearFile,
        }}
        onTarot={() => setShowTarotModal(true)}
        onChart={goToChart}
        onFlow={goToFlow}
        notice={notice}
        offline={connectionStatus === 'offline'}
        focusKey={focusTurn}
        // 무료 질문 1개 남음 — 답이 끝난 뒤 크레딧 1 + 첫구매 자격일 때만 한 줄.
        above={
          <LastFreeQuestionNotice
            lang={effectiveLang}
            busy={loading}
            answerCount={answerCount}
            questionCost={CREDIT_COSTS.counselorTurn}
          />
        }
      />

      {showCrisisModal && (
        <CrisisWindow locale={effectiveLang} onClose={() => setShowCrisisModal(false)} />
      )}
      <InlineTarotModal
        isOpen={showTarotModal}
        onClose={() => setShowTarotModal(false)}
        onComplete={handleTarotComplete}
        lang={lang}
        profile={profile}
        initialConcern={followUpQuestions[0] || extractConcernFromMessages()}
        origin="destiny"
      />
      <ClarifierCardModal {...clarifier.modalProps} />
    </>
  )
})

export default Chat
