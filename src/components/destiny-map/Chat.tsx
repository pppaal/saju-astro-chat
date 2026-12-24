// src/components/destiny-map/Chat.tsx
// Refactored: decomposed into hooks (useFileUpload, useChatApi) and sub-components (MessagesPanel, ChatInputArea)

'use client'

import React, { memo } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import styles from './Chat.module.css'
import { type TarotResultSummary } from './InlineTarotModal'
import { CHAT_I18N } from './chat-i18n'
import { generateMessageId } from './chat-utils'
import {
  lastTurnSources,
  NO_CHART_SOURCES,
  type ChatProps,
  type DestinySources,
} from './chat-types'
import type { Message } from './chat-constants'
import { loadPendingChat } from '@/lib/chat/pendingChat'
import { useChatSession } from './hooks/useChatSession'
import { useFileUpload } from './hooks/useFileUpload'
import { useChatApi } from './hooks/useChatApi'
import { useSeedEvent } from '@/components/chat'
import { MessagesPanel, ChatInputArea, DataSourceToggles } from './chat-panels'
import { useI18n } from '@/i18n/I18nProvider'
import { useClarifierCard } from '@/hooks/useClarifierCard'
import { useChatAutoScroll } from '@/hooks/useChatAutoScroll'
import { useChatAutoSave } from '@/hooks/useChatAutoSave'
import LastFreeQuestionNotice from '@/components/counselor/LastFreeQuestionNotice'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'

const InlineTarotModal = dynamic(() => import('./InlineTarotModal'), { ssr: false })
const CrisisModal = dynamic(() => import('./modals/CrisisModal'), { ssr: false })
const ClarifierCardModal = dynamic(() => import('@/components/tarot/ClarifierCardModal'), {
  ssr: false,
})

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
  autoFocus = false,
  initialSessionId,
  initialSources,
  onSourcesChange,
  onSessionChange,
  onSendBlocked,
  inputViewTransitionName,
  emptyStateExtra,
}: ChatProps) {
  const effectiveLang = lang === 'ko' ? 'ko' : 'en'
  const tr = CHAT_I18N[effectiveLang]
  const { t } = useI18n()

  const {
    sessionIdRef,
    messages,
    setMessages,
    sessionLoaded,
    sessionHistory,
    historyLoading,
    loadSessionHistory,
    loadSession,
    deleteSession,
    renameSession,
    deleteConfirmId,
    setDeleteConfirmId,
    startNewChat: hookStartNewChat,
  } = useChatSession({ lang, initialContext })

  const [renamingId, setRenamingId] = React.useState<string | null>(null)
  const [renameValue, setRenameValue] = React.useState('')

  // initialInput(?draft=) 은 마운트 때 한 번만 — 사용자가 직접 보낸다(자동 전송 없음).
  const [input, setInput] = React.useState(initialInput ?? '')
  // 저장된 대화(또는 드래프트)가 화면에 올라왔는가 — 열린 질문 복원의 기준.
  const [chatRestored, setChatRestored] = React.useState(false)
  const [notice, setNotice] = React.useState<string | null>(null)
  // 이번 상담에 넣을 데이터 소스(사주/점성). 메인에서 고른 값(initialSources)으로
  // 시작하고, 없으면 둘 다. 이후 입력창 선택 칩으로 언제든 전환. (사람 전환·새 채팅 시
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
    usedFallback,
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
    setInput,
    // 첫 질문을 들고 온 새 대화(initialContext)에는 앞 대화의 열린 질문을 되살리지 않는다.
    chatRestored: chatRestored && !initialContext,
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
    setChatRestored(true)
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
      // 답변 스트리밍 중에 한 번 더 보내려는 경우 — 이전엔 setInput('') 가
      // 먼저 실행돼 입력창이 조용히 비워진 뒤 apiHandleSend 의 `loading`
      // 가드에서 silent return 됐다. 사용자는 "왜 안 보내지지?" 다시 타이핑.
      // 이제 명시적 안내 배너만 띄우고 입력은 보존한다(text 와 setInput 둘 다
      // 그대로). 재시도 흐름(isRetry)에는 적용 안 함 — 자동 재호출이라 사용자
      // 텍스트가 없으니 안내가 의미 없음.
      if (loading && !options?.isRetry) {
        setNotice(
          lang === 'ko'
            ? '답변이 끝나면 다시 보내 주세요.'
            : 'Please wait until the current reply finishes.'
        )
        return
      }
      // 부모 가드 — 생년월일·출생시간이 없으면 전송 대신 입력 모달을 띄운다.
      // 입력은 지우지 않고 그대로 둬, 모달에서 정보 저장 후 그대로 다시 보낼
      // 수 있게 한다(운명 상담사 게이트 화면 대체).
      if (onSendBlocked?.(text)) {
        return
      }
      setInput('')
      await apiHandleSend(text, options)
    },
    [input, apiHandleSend, onSendBlocked, loading, lang]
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

  // 페이지 헤더가 현재 채팅 제목 + ⋮ 메뉴를 띄울 수 있도록 활성 session 정보를
  // 부모로 전달. activeSessionId 가 바뀔 때 + sessionHistory 가 갱신될 때마다.
  React.useEffect(() => {
    if (!onSessionChange || !activeSessionId) return
    const current = sessionHistory.find((s) => s.id === activeSessionId)
    onSessionChange({ sessionId: activeSessionId, title: current?.title ?? null })
  }, [activeSessionId, sessionHistory, onSessionChange])

  // 자동 저장 — 공통 hook (debounce + beforeunload sendBeacon).
  // 이 채팅이 "누구 사주"인지를 저장 payload 에 실어, 세션 생성 시 서버가 meta 로
  // 박게 한다. 사이드바가 과거 채팅마다 그 사람 이름을 보여주고(현재 사람으로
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

  // sessionIdRef 를 그대로 넘기면 새 채팅 시작(startNewChat) 시 ref 가 바뀌어도
  // 다음 저장에 새 id 가 사용된다 (current 평가는 effect 안).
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
  React.useEffect(() => {
    if (!initialSessionId) return
    if (resumedSessionIdRef.current === initialSessionId) return
    resumedSessionIdRef.current = initialSessionId
    void loadSession(initialSessionId).then((loaded) => {
      restoreSourcesFrom(loaded)
      setActiveSessionId(initialSessionId)
      setChatRestored(true)
      scrollToLatest()
    })
  }, [initialSessionId, loadSession, scrollToLatest, restoreSourcesFrom])

  const goToTarot = React.useCallback(() => {
    setShowTarotModal(true)
  }, [])
  const router = useRouter()
  // ⋮ '차트' — 옛 ChartModal 대신 새 통합 명식 리포트(/integrated-report)로 진입.
  // 프로필 출생정보를 쿼리로 넘긴다(없으면 페이지가 샘플로 폴백). gender 는
  // 페이지가 'female' | else→'male' 로만 분기하므로 거기 맞춰 정규화.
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
  // 흐름표 — 시간 흐름은 캘린더 책임이라 destinypal 5-tier 뷰로 직접 진입.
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
    const cardsSummary = result.cards
      .map(
        (card) =>
          `\u2022 ${card.position}: ${card.name}${card.isReversed ? ' (\uC5ED\uBC29\uD5A5)' : ''}`
      )
      .join('\n')

    const tarotMessage = `\uD83C\uDCCF **\uD0C0\uB85C \uB9AC\uB529 \uACB0\uACFC** - ${result.spreadTitle}

**\uC9C8\uBB38:** ${result.question}

**\uBF51\uC740 \uCE74\uB4DC:**
${cardsSummary}

**\uC804\uCCB4 \uBA54\uC2DC\uC9C0:**
${result.overallMessage}${result.guidance ? `\n\n**\uC870\uC5B8:** ${result.guidance}` : ''}${result.affirmation ? `\n\n**\uD655\uC5B8:** _${result.affirmation}_` : ''}`

    setMessages((prev) => [
      ...prev,
      {
        role: 'assistant',
        content: tarotMessage,
        id: generateMessageId('assistant'),
        // 타로 결과 요약은 사주·점성 데이터를 안 쓴다 — 사주만/점성만 답변에서도 가려지지 않게.
        sources: { ...NO_CHART_SOURCES },
      },
    ])
  }

  const handleLoadSession = async (sessionId: string) => {
    restoreSourcesFrom(await loadSession(sessionId))
    setActiveSessionId(sessionId)
    scrollToLatest()
  }

  const startNewChat = () => {
    hookStartNewChat()
    setActiveSessionId(sessionIdRef.current)
    setFollowUpQuestions([])
    clarifier.reset()
  }

  // ---- Rename / delete a past chat (desktop rail) ----
  const sessionLabel = (s: { title?: string; summary?: string }) =>
    s.title?.trim() || s.summary?.slice(0, 60) || t('chat.rail.savedLabel', 'Saved conversation')

  const startRename = (s: { id: string; title?: string; summary?: string }) => {
    setRenamingId(s.id)
    setRenameValue(s.title?.trim() || s.summary?.slice(0, 60) || '')
    setDeleteConfirmId(null)
  }
  const cancelRename = () => {
    setRenamingId(null)
    setRenameValue('')
  }
  const commitRename = async () => {
    const id = renamingId
    if (!id) {
      return
    }
    const next = renameValue.trim()
    if (next) {
      await renameSession(id, next)
    }
    cancelRename()
  }
  const handleDeleteSession = async (id: string) => {
    await deleteSession(id)
    if (activeSessionId === id) {
      startNewChat()
    }
  }

  // History grouping for sidebar — Today / Previous 7 Days / Older.
  // Buckets stay tight to the mockup: a session that hasn't been touched
  // since yesterday-midnight falls into "Previous 7 Days".
  const groupedHistory = React.useMemo(() => {
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const sevenDaysAgo = startOfToday.getTime() - 7 * 24 * 60 * 60 * 1000
    const today: typeof sessionHistory = []
    const week: typeof sessionHistory = []
    const older: typeof sessionHistory = []
    for (const s of sessionHistory) {
      const t = new Date(s.updatedAt).getTime()
      if (t >= startOfToday.getTime()) today.push(s)
      else if (t >= sevenDaysAgo) week.push(s)
      else older.push(s)
    }
    return { today, week, older }
  }, [sessionHistory])

  const extractConcernFromMessages = React.useCallback(() => {
    const userMessages = messages.filter((m) => m.role === 'user').map((m) => m.content)
    return userMessages.slice(-2).join(' ').slice(0, 200)
  }, [messages])

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void handleSend()
    }
  }

  const visibleMessages = messages.filter((m) => m.role !== 'system')
  // 끝난 상담 답 개수 — '무료 질문 1개 남음' 안내가 새 답 뒤에만 크레딧을 다시 확인한다.
  const answerCount = messages.filter((m) => m.role === 'assistant' && !!m.content).length

  return (
    <div className={`${styles.chatContainer} ${styles.lightTheme}`}>
      {connectionStatus === 'offline' && (
        <div className={`${styles.connectionStatus} ${styles[connectionStatus]}`}>
          {'\uD83D\uDCE1 Connection lost - Check your internet'}
        </div>
      )}

      <CrisisModal
        isOpen={showCrisisModal}
        onClose={() => setShowCrisisModal(false)}
        tr={tr}
        styles={styles}
      />

      <div className={styles.chatLayout}>
        <aside className={styles.historyRail} aria-label={tr.previousChats}>
          <div className={styles.historyRailHeader}>
            <h2 className={styles.historyRailTitle}>
              {'\u2728'} {effectiveLang === 'ko' ? 'DestinyPal' : 'DestinyPal'}
            </h2>
          </div>

          <div className={styles.historyRailActions}>
            <button
              type="button"
              className={`${styles.sessionBtn} ${styles.historyRailAction} ${styles.historyRailActionPrimary}`}
              onClick={startNewChat}
              title={tr.newChat}
            >
              {'+'} {tr.newChat}
            </button>
          </div>

          <div className={styles.historyRailList}>
            {historyLoading ? (
              <div className={styles.historyRailEmpty}>{t('chat.rail.loading', 'Loading...')}</div>
            ) : sessionHistory.length === 0 ? (
              <div className={styles.historyRailEmpty}>
                {t('chat.rail.empty', 'No saved conversations yet.')}
              </div>
            ) : (
              <>
                {(['today', 'week', 'older'] as const).map((bucket) => {
                  const items = groupedHistory[bucket]
                  if (items.length === 0) return null
                  const groupLabel =
                    bucket === 'today'
                      ? t('chat.rail.groupToday', 'Today')
                      : bucket === 'week'
                        ? t('chat.rail.groupWeek', 'Previous 7 Days')
                        : t('chat.rail.groupOlder', 'Older')
                  return (
                    <div key={bucket} className={styles.historyRailGroup}>
                      <h3 className={styles.historyRailGroupLabel}>{groupLabel}</h3>
                      {items.map((session) => {
                        const isRenaming = renamingId === session.id
                        const isConfirming = deleteConfirmId === session.id
                        return (
                          <div
                            key={session.id}
                            className={`${styles.historyRailItem} ${
                              activeSessionId === session.id ? styles.historyRailItemActive : ''
                            }`}
                          >
                            {isRenaming ? (
                              <input
                                autoFocus
                                className={styles.historyRailRenameInput}
                                value={renameValue}
                                onChange={(e) => setRenameValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault()
                                    void commitRename()
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault()
                                    cancelRename()
                                  }
                                }}
                                onBlur={() => void commitRename()}
                                maxLength={80}
                                placeholder={sessionLabel(session)}
                              />
                            ) : isConfirming ? (
                              <div className={styles.historyRailConfirm}>
                                <span className={styles.historyRailConfirmText}>
                                  {t('chat.rail.deleteConfirm', 'Delete?')}
                                </span>
                                <button
                                  type="button"
                                  className={styles.historyRailConfirmYes}
                                  onClick={() => void handleDeleteSession(session.id)}
                                >
                                  {t('chat.rail.delete', 'Delete')}
                                </button>
                                <button
                                  type="button"
                                  className={styles.historyRailConfirmNo}
                                  onClick={() => setDeleteConfirmId(null)}
                                >
                                  {t('chat.rail.cancel', 'Cancel')}
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className={styles.historyRailItemMain}
                                  onClick={() => void handleLoadSession(session.id)}
                                >
                                  <span className={styles.historyRailItemSummary}>
                                    {sessionLabel(session)}
                                  </span>
                                  <span className={styles.historyRailItemMeta}>
                                    {session.messageCount} {tr.messages}
                                  </span>
                                </button>
                                <div className={styles.historyRailItemActions}>
                                  <button
                                    type="button"
                                    className={styles.historyRailItemAction}
                                    onClick={() => startRename(session)}
                                    aria-label={t('chat.rail.rename', 'Rename')}
                                    title={t('chat.rail.rename', 'Rename')}
                                  >
                                    \u270E
                                  </button>
                                  <button
                                    type="button"
                                    className={`${styles.historyRailItemAction} ${styles.historyRailItemActionDanger}`}
                                    onClick={() => setDeleteConfirmId(session.id)}
                                    aria-label={t('chat.rail.delete', 'Delete')}
                                    title={t('chat.rail.delete', 'Delete')}
                                  >
                                    \uD83D\uDDD1
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </>
            )}
          </div>

          {/* \uC0AC\uC774\uB4DC\uBC14 footer \uC758 \uD0C0\uB85C/\uCE74\uB4DC \uBF51\uAE30/\uCC28\uD2B8 \uBC84\uD2BC \uC81C\uAC70 \u2014 \uC785\uB825\uCC3D \uB3C4\uAD6C\uB85C
              \uD1B5\uC77C (\uB2E8\uC77C \uC9C4\uC785\uC810). \uC0AC\uC774\uB4DC\uBC14\uB294 \uCC44\uD305 \uBAA9\uB85D \uC804\uC6A9. */}
        </aside>

        <section className={styles.chatMain}>
          {/* Removed: guestModeBar (page already shows its own login banner),
              sessionButtons row (\u2728\uC0C8 \uB300\uD654 / \uD83D\uDCDC\uC774\uC804 \uB300\uD654 \u2014 chrome that
              competed with the empty-state hero), conversationHeader
              (\uD604\uC7AC \uC0C1\uB2F4 / \uCE74\uC6B4\uC2AC\uB9C1 \uCC44\uD305 / N\uAC1C \uBA54\uC2DC\uC9C0). The Claude.ai
              mobile shape uses a single big hero + bottom-fixed input.
              History entry point lives in the rail (desktop) or via
              keyboard "/" shortcut. */}

          <div className={styles.conversationShell}>
            {/* ⋮ 메뉴는 페이지 헤더(counselor/page.tsx)로 이동 (PR #625) —
                여기에 있던 옛 JSX 와 chatMenuOpen/Ref/handler 들은 dead.
                중복 렌더 + 색상 톤 충돌 회피 위해 제거. */}

            <MessagesPanel
              visibleMessages={visibleMessages}
              loading={loading}
              retryCount={retryCount}
              notice={notice}
              followUpQuestions={followUpQuestions}
              effectiveLang={effectiveLang}
              tr={tr}
              messagesEndRef={messagesEndRef}
              onFollowUp={handleFollowUp}
              onRetryLastAnswer={retryLastAnswer}
              styles={styles}
              userName={profile?.name}
              onOpenClarifier={clarifier.buttonProps.onClick}
              clarifierUsed={clarifier.isLocked}
              emptyExtra={emptyStateExtra?.({ fillInput: setInput })}
            />

            <ChatInputArea
              input={input}
              loading={loading}
              cvName={cvName}
              parsingPdf={parsingPdf}
              usedFallback={usedFallback}
              labels={{
                placeholder: tr.placeholder,
                send: tr.send,
                uploadCv: tr.uploadCv,
                parsingPdf: tr.parsingPdf,
                fallbackNote: tr.fallbackNote,
              }}
              lang={lang}
              placeholderPrompts={[]}
              onInputChange={setInput}
              onKeyDown={onKeyDown}
              onSend={() => void handleSend()}
              onFileUpload={async (e) => {
                await handleFileUpload(e)
              }}
              onClearFile={clearFile}
              onOpenTarot={goToTarot}
              onOpenChart={goToChart}
              onOpenFlow={goToFlow}
              autoFocus={autoFocus}
              theme="light"
              viewTransitionName={inputViewTransitionName}
              // 무료 질문 1개 남음 — 답이 끝난 뒤 크레딧 1 + 첫구매 자격일 때만 한 줄.
              topSlot={
                <>
                  <LastFreeQuestionNotice
                    lang={effectiveLang}
                    busy={loading}
                    answerCount={answerCount}
                    questionCost={CREDIT_COSTS.counselorTurn}
                  />
                  <DataSourceToggles
                    sources={sources}
                    onChange={changeSources}
                    lang={effectiveLang}
                    disabled={loading}
                    showInfo
                  />
                </>
              }
            />
          </div>
        </section>
      </div>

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
    </div>
  )
})

export default Chat
