'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import {
  buildCounselorHref,
  getStoredBirthInfo,
  normGender,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import ChatActionModals from '@/components/counselor/ChatActionModals'
import { ChatErrorFallback } from '@/components/counselor/ChatErrorFallback'
import { AboutYou, useAboutLine } from '@/components/counselor/chat/AboutYou'
import { ChatMenu } from '@/components/counselor/chat/ChatMenu'
import { ChatScreen } from '@/components/counselor/chat/ChatScreen'
import { ChatStart } from '@/components/counselor/chat/ChatStart'
import { OpeningChat, WaitingChat } from '@/components/counselor/chat/ChatWaiting'
import type { KeptBirth } from '@/components/counselor/chat/savedPeople'
import { useActionFailure } from '@/components/counselor/chat/useActionFailure'
import { CHAT_WORDS } from '@/components/counselor/chat/words'
import Chat from '@/components/destiny-map/Chat'
import { lazyWindow, LoadPageAgain } from '@/components/site/lazyWindow'
import { useLoginModal } from '@/contexts/LoginModalContext'
import { preloadHelpCheck } from '@/hooks/useHelpFirst'
import { loadPendingChat, savePendingChat } from '@/lib/chat/pendingChat'
import {
  COUNSELOR_DRAFT_PARAM,
  counselorPathWithoutDraft,
  readCounselorDraftParam,
} from '@/lib/counselor/draftParam'
import { pickGreeting } from '@/lib/counselor/greetingTemplates'
import { fetchLatestSessionId } from '@/lib/counselor/latestSession'
import { useChatActions } from '@/lib/counselor/useChatActions'
import { useCounselorNewChat } from '@/lib/counselor/useCounselorNewChat'
import { logger } from '@/lib/logger'
import { useCounselorData } from './useCounselorData'

type SearchParams = Record<string, string | string[] | undefined>

const PLACE = '/destiny-counselor'

const loadBirthWindow = () => import('@/components/counselor/chat/BirthWindow')
const BirthWindow = lazyWindow(loadBirthWindow, LoadPageAgain)

export default function CounselorPage() {
  const [chatResetKey, setChatResetKey] = useState(0)
  const rawSearchParams = useSearchParams()
  const sp = useMemo<SearchParams>(() => {
    const result: SearchParams = {}
    rawSearchParams.forEach((value, key) => {
      const current = result[key]
      if (typeof current === 'undefined') {
        result[key] = value
        return
      }
      if (Array.isArray(current)) {
        result[key] = [...current, value]
        return
      }
      result[key] = [current, value]
    })
    return result
  }, [rawSearchParams])

  const router = useRouter()
  const { status: authStatus } = useSession()
  const { showLogin } = useLoginModal()

  const [menuOpen, setMenuOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [aboutHidden, hideAbout] = useAboutLine()

  // 화면 상단에 표시할 활성 세션 정보. Chat 컴포넌트가 onSessionChange
  // 콜백으로 sessionId/title 을 알려준다. 제목은 첫 질문을 하면 생긴다.
  const [activeSession, setActiveSession] = useState<{
    sessionId: string | null
    title: string | null
  }>({ sessionId: null, title: null })
  // 방금 바꾼 채팅 이름 — Chat 의 목록은 이를 몰라, 다음 질문 때 옛 제목을 다시 알려 온다.
  const newNameRef = useRef<{ sessionId: string; title: string } | null>(null)
  const handleSessionChange = useCallback((now: { sessionId: string; title: string | null }) => {
    const newName = newNameRef.current
    setActiveSession(newName?.sessionId === now.sessionId ? newName : now)
  }, [])

  // /destiny-counselor?session=<id> — 메뉴의 과거 채팅 목록이 저장된 CounselorChatSession id 를
  // 여기로 넘긴다. <Chat> 이 마운트 때 그 대화를 이어 띄운다.
  const initialSessionId = (Array.isArray(sp.session) ? sp.session[0] : sp.session) ?? undefined
  // The start stands here first (the server sends it) and stays until the last chat is back: one
  // change, not two. A chat picked from the menu opens with a quiet line instead.
  const [firstSessionId, setFirstSessionId] = useState(initialSessionId)
  const picked = Boolean(initialSessionId) && initialSessionId !== firstSessionId

  // 메인에서 고른 데이터 소스(사주/점성). saju=0/astro=0 이 오면 그 소스를 끄고
  // 시작한다(기본 둘 다). 둘 다 0 이면 빈 컨텍스트 방지로 둘 다로 폴백. Chat 의
  // 초기 토글 상태로만 쓰이고, 이후 사용자가 입력창에서 자유롭게 바꿀 수 있다.
  const initialSources = useMemo(() => {
    const get = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k])
    const saju = get('saju') !== '0'
    const astro = get('astro') !== '0'
    if (!saju && !astro) return { saju: true, astro: true }
    return { saju, astro }
  }, [sp])
  // 사용자가 지금 고른 소스 — URL 값은 *첫 마운트의 초기값으로만* 쓰고, 그 뒤엔 Chat 의 선택
  // (또는 불러온 대화의 범위 복원)만 따라간다. 사람 전환·내 정보 수정·새 채팅으로 Chat 이 다시
  // 마운트돼도 이 값으로 시작하고, 사람 전환 URL 에도 실어 보낸다. 예전엔 그때마다 URL 기본값
  // (둘 다)으로 돌아갔다. URL 을 다시 따라가지 않는 이유: 메뉴의 과거 채팅 링크
  // (?session=<id>)·뒤로 가기는 saju=0/astro=0 을 떨어뜨리는데, Chat 은 initialSources 를 마운트
  // 때만 읽어 선택은 그대로인 채 이 값만 '둘 다'로 바뀌었고, 다음 새 채팅이 몰래 둘 다로 시작했다.
  const [chosenSources, setChosenSources] = useState(initialSources)

  const { chartData, userContext, parsedParams, profileLoading, ownBirth, forgetBirth } =
    useCounselorData(sp)

  const {
    name,
    birthDate,
    birthTime,
    birthTimeUnknown,
    city,
    gender,
    genderUnknown,
    lang,
    initialQuestion,
    latitude,
    longitude,
    birthCityUnknown,
    timeZone,
  } = parsedParams
  /** 들은 성별만. 모르면 ''. */
  const saidGender = genderUnknown ? '' : gender
  const w = CHAT_WORDS[lang]
  const showActionFailure = useActionFailure(lang)

  // "마지막 채팅 이어서 띄우기" — 세션/질문/생년 파라미터 없이
  // 맨몸으로 /destiny-counselor 를 열면 새 빈 채팅 대신 가장 최근에
  // 저장된 대화를 자동으로 이어 띄운다. 명시적 질문(q/initialQuestion) 이나
  // 특정 인물 생년 파라미터로 들어온 "새 리딩" 진입은 그대로 새 채팅 유지.
  const hasUrlBirth = Boolean(
    (Array.isArray(sp.birthDate) ? sp.birthDate[0] : sp.birthDate) &&
    (Array.isArray(sp.birthTime) ? sp.birthTime[0] : sp.birthTime)
  )
  // ?draft= — 무료 결과 화면의 '추천 첫 질문'. 입력창에만 채우고 자동 전송하지 않는다
  // (?q= 와 다름). 마운트 때 한 번만 읽어 고정 — 아래에서 URL 에서 지워도 값이 남고,
  // 이 진입은 '새 질문' 이라 최근 채팅 자동 이어보기를 하지 않는다. ?q= 가 같이 오면 q 우선.
  const [initialDraft] = useState(() =>
    initialQuestion ? '' : readCounselorDraftParam(sp[COUNSELOR_DRAFT_PARAM])
  )
  useEffect(() => {
    // 새로고침·공유 시 같은 문구가 다시 채워지지 않도록 draft 만 URL 에서 뺀다(나머지 유지).
    // q 와 함께 온 진입(initialDraft '')은 건드리지 않는다 — URL 이 바뀌면 InitialQuestionSender
    // 의 자동 전송 타이머가 정리돼 버린다.
    if (!initialDraft) return
    const next = counselorPathWithoutDraft(PLACE, rawSearchParams.toString())
    if (next) router.replace(next, { scroll: false })
  }, [initialDraft, rawSearchParams, router])
  const bareEntry = !initialSessionId && !initialQuestion && !hasUrlBirth && !initialDraft
  // mount 1 회만 시도 — 삭제 후 router.replace('/destiny-counselor') 로
  // URL 이 다시 맨몸이 돼도 직전 채팅을 재-resume 하지 않도록 ref 로 가드.
  const autoResumeAttemptedRef = useRef(false)
  const [resumeChecking, setResumeChecking] = useState(bareEntry)
  useEffect(() => {
    if (!bareEntry) {
      // 세션/질문/생년 파라미터가 붙은 진입 — resume 안 함. ?q= 는 보낸 뒤 URL 에서 빠져 맨몸이
      // 되므로, 그때도 최근 채팅을 찾지 않는다(로딩 화면이 방금 시작한 대화를 지운다).
      if (initialQuestion) autoResumeAttemptedRef.current = true
      setResumeChecking(false)
      return
    }
    if (autoResumeAttemptedRef.current) {
      // 이미 한 번 시도함(예: 삭제 후 맨몸 URL 로 복귀) — 직전 채팅을 다시
      // 끌어오지 않고 새 빈 채팅 흐름으로 둔다.
      setResumeChecking(false)
      return
    }
    autoResumeAttemptedRef.current = true
    // 게스트 진행 드래프트가 있으면(한도→로그인/구매 직전 채팅) 서버 자동 resume
    // 대신 그 드래프트를 복원하도록 bare 진입을 유지한다 — Chat 이 마운트 시 복원.
    // 방금까지 보던 게 가장 최근이라 옛 서버 채팅보다 우선.
    const draft = loadPendingChat<{ messages?: unknown[] }>('destiny')
    if (draft && Array.isArray(draft.messages) && draft.messages.length > 0) {
      setResumeChecking(false)
      return
    }
    let cancelled = false
    setResumeChecking(true)
    fetchLatestSessionId('destiny').then((id) => {
      if (cancelled) return
      if (id) {
        // 같은 라우트 + ?session= → initialSessionId 로 흘러가 Chat 이 resume.
        // bareEntry=false 가 되면 위 분기가 resumeChecking 을 내린다.
        setFirstSessionId(id)
        router.replace(`${PLACE}?session=${id}`)
      } else {
        setResumeChecking(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [bareEntry, initialQuestion, router])

  // New chat: drop the chat instance in place by bumping a remount key. No page
  // reload, no loading screen — the Chat tree just remounts with empty state.
  // 세션 정리(드래프트·URL ?session= 제거)는 궁합 상담사와 공유하는
  // useCounselorNewChat 으로 통일 — 두 상담사의 '새 채팅' 동작이 어긋나지 않게
  // 한 곳에서 처리한다.
  const startNewChat = useCounselorNewChat(PLACE, 'destiny')
  // 방금 떠난 채팅. 주소의 ?session= 은 화면보다 늦게 빠진다 — 그때까지 이 id 를 Chat 에 넘기지
  // 않는다. 안 그러면 새로 마운트된 Chat 이 떠난 대화를 다시 불러와 새 채팅을 덮는다.
  const [leftSessionId, setLeftSessionId] = useState<string>()
  if (leftSessionId && leftSessionId !== initialSessionId) setLeftSessionId(undefined)
  const leaveChat = useCallback(() => {
    // 주소가 맨몸이 돼도 '마지막 채팅 이어서 띄우기'로 되돌아가지 않는다.
    autoResumeAttemptedRef.current = true
    setLeftSessionId(initialSessionId)
    setChatResetKey((k) => k + 1)
  }, [initialSessionId])
  const handleChatReset = useCallback(() => startNewChat(leaveChat), [startNewChat, leaveChat])

  // 생년월일 창. own 이면 방문자 본인 — 기기와 계정에 저장한다. 아니면 이 채팅에서만 쓰고
  // 본인 정보는 건드리지 않는다. 저장하면 그 사주로 URL 을 바꿔 새 대화를 띄운다 — 어느 쪽도
  // 재로그인을 요구하지 않는다(클라 내 SPA 네비게이션 — 세션 쿠키 유지).
  const [birthWindow, setBirthWindow] = useState<{ own: boolean; start?: KeptBirth } | null>(null)
  // 보내려다 생년 정보가 없어 막힌 질문 — 정보를 저장하면 그 질문을 ?q= 로 실어 이어 보낸다
  // (홈 흐름과 같은 순서: 질문 → 생년 정보 → (비로그인이면) '질문은 저장해 뒀어요 · 무료 가입').
  // 예전엔 저장 직후 Chat 이 새로 마운트되며 입력창의 질문이 사라졌다.
  const blockedQuestionRef = useRef('')

  const correctPerson = () => {
    if (!birthDate) return setBirthWindow({ own: true })
    const mine = hasUrlBirth ? getStoredBirthInfo() : ownBirth
    setBirthWindow({
      // 다른 사람을 보던 중이면 그 사람 정보가 본인 정보를 덮어쓰지 않게 한다.
      own:
        mine?.birthDate === birthDate &&
        normGender(mine.gender) === saidGender &&
        (mine.name ?? '') === (name ?? ''),
      start: {
        name,
        birthDate,
        birthTime,
        birthTimeUnknown,
        gender: saidGender,
        city,
        // 도시를 고르지 않았으면 좌표는 시간대에서 온 대체값이다 — 방문자가 말한 적이 없다.
        ...(birthCityUnknown ? {} : { latitude, longitude, timeZone }),
      },
    })
  }

  const closeBirthWindow = useCallback(() => {
    // 정보 없이 닫으면 질문은 입력창에 그대로 남는다(전송이 막혔을 뿐) — 다음 저장에
    // 엉뚱하게 실리지 않게 비운다.
    blockedQuestionRef.current = ''
    setBirthWindow(null)
  }, [])

  const handleBirthSaved = useCallback(
    (info: StoredBirthInfo) => {
      setBirthWindow(null)
      leaveChat() // 정보 바뀜 → 새 대화로 시작
      // 보내려다 막힌 질문이 있으면 ?q= 로 실어 새 대화에서 바로 이어 보낸다 — 비로그인이면
      // 그 전송이 onSendBlocked 에서 질문 저장 + '질문은 저장해 뒀어요' 로그인 안내로 이어진다.
      const question = blockedQuestionRef.current
      blockedQuestionRef.current = ''
      router.push(buildCounselorHref(info, question, lang, chosenSources))
    },
    [router, lang, chosenSources, leaveChat]
  )

  // 생년월일·출생시간이 없으면 진입하자마자 입력 폼을 띄운다(사용자 요청:
  // "생년월일 없으면 생년월일 폼 줘야지"). 게이트 화면은 없앴지만 — 채팅은
  // 즉시 보이되, 사주 계산에 꼭 필요한 정보가 없으면 폼을 먼저 연다.
  // 단, ?session= 으로 과거 채팅을 복원하는 경우엔 세션이 birth 컨텍스트를
  // 들고 있으므로 강제하지 않는다(profileLoading/resumeChecking 동안에도 대기).
  // 로그인한 사용자에게만 — 비로그인 방문자는 무엇을 하는 곳인지(안내·예시) 먼저 보고
  // 질문을 쓴 뒤, 보낼 때 생년 정보 → 가입 순으로 묻는다(FX-02: 진입 즉시 모달이 겹쳐 떴다).
  const waiting = profileLoading || resumeChecking
  const needsBirthInfo = !birthDate || !birthTime
  const autoBirthPromptedRef = useRef(false)
  useEffect(() => {
    if (waiting || !needsBirthInfo) return
    // 첫 전송에 이 창이 필요하다 — 누를 때 기다리지 않게 미리 받아 둔다(실패하면 열 때 다시).
    void loadBirthWindow().catch(() => {})
    if (authStatus !== 'authenticated') return
    if (initialSessionId) return
    if (autoBirthPromptedRef.current) return
    autoBirthPromptedRef.current = true
    // ?q= 로 온 질문은 곧 전송된다 — 정보가 없으면 그때 onSendBlocked 가 이 창을 연다. 여기서 먼저 열면
    // 위기 메시지에도 도움 전화보다 생일 창이 먼저 뜬다.
    if (initialQuestion) return
    setBirthWindow({ own: true })
  }, [waiting, needsBirthInfo, authStatus, initialSessionId, initialQuestion])

  // 시트에서 "다른 사람에 대해 묻기"를 누르기 전에 창과 저장해 둔 사람들을 미리 받아 둔다.
  const openAbout = useCallback(() => {
    setAboutOpen(true)
    if (authStatus !== 'authenticated') return
    void loadBirthWindow()
      .then((form) => form.savedPeopleReady())
      .catch(() => {})
  }, [authStatus])

  const startAgain = useCallback(() => {
    router.replace(PLACE)
    handleChatReset()
    setActiveSession({ sessionId: null, title: null })
  }, [router, handleChatReset])

  const handleBirthDeleted = () => {
    // 본인 정보가 없는 빈 채팅으로 — 바로 또 묻지 않는다.
    autoBirthPromptedRef.current = true
    closeBirthWindow()
    forgetBirth()
    startAgain()
  }

  // Rename / Delete — 공용 hook 으로 위임. 옵티미스틱 제목 갱신과 실패 시 롤백은 hook 안에서
  // 처리되고 여기는 page-specific 정리(URL 리셋, Chat 재마운트, activeSession 비우기)만 담당.
  const { sessionId, title } = activeSession
  const chatActions = useChatActions({
    sessionId,
    title,
    lang,
    onRenamed: useCallback(
      (nextTitle: string) => {
        // hook 이 optimistic / rollback 둘 다 onRenamed 로 호출 — 항상 받은 값으로
        // 활성 세션 제목 동기화. 다른 세션으로 이동했으면 건드리지 않는다.
        newNameRef.current = sessionId && nextTitle ? { sessionId, title: nextTitle } : null
        setActiveSession((s) =>
          s.sessionId === sessionId ? { ...s, title: nextTitle || null } : s
        )
      },
      [sessionId]
    ),
    onDeleted: startAgain,
    onError: showActionFailure,
  })

  const greeting = useMemo(() => pickGreeting({ lang, name }), [lang, name])
  const guest = authStatus === 'unauthenticated'
  // What stands there until an earlier chat is back.
  const whileOpening = picked ? (
    <OpeningChat locale={lang} />
  ) : (
    <ChatStart kind="destiny" locale={lang} opening />
  )

  return (
    <ChatScreen
      locale={lang}
      title={title?.trim() || w.title.destiny}
      menuOpen={menuOpen}
      onMenu={waiting ? undefined : () => setMenuOpen(true)}
      about={
        !waiting && (
          <AboutYou
            kind="destiny"
            locale={lang}
            people={
              birthDate
                ? [
                    {
                      name,
                      date: birthDate,
                      time: birthTime,
                      timeUnknown: birthTimeUnknown,
                      city,
                      sex: saidGender,
                    },
                  ]
                : []
            }
            open={aboutOpen}
            onOpen={openAbout}
            onClose={() => setAboutOpen(false)}
            onCorrect={correctPerson}
            onSomeoneElse={() => setBirthWindow({ own: false })}
            hidden={aboutHidden}
            onHide={hideAbout}
          />
        )
      }
    >
      {waiting ? (
        <WaitingChat
          kind="destiny"
          locale={lang}
          start={initialSessionId ? whileOpening : undefined}
        />
      ) : (
        <ErrorBoundary
          // A new chat, or another one from the list, gets a fresh try after a crash.
          resetKey={`${chatResetKey}/${initialSessionId ?? ''}`}
          fallback={<ChatErrorFallback locale={lang} onNewChat={handleChatReset} />}
          onError={(error) => {
            logger.error('[Counselor] Chat error', { error: error.message, stack: error.stack })
          }}
        >
          <Chat
            key={chatResetKey}
            profile={{
              name,
              birthDate,
              birthTime,
              birthTimeUnknown,
              city,
              gender,
              latitude,
              longitude,
              birthCityUnknown,
              timeZone,
            }}
            lang={lang}
            initialContext={initialQuestion ? `User's initial question: ${initialQuestion}` : ''}
            seedEvent="counselor:seed"
            saju={chartData?.saju}
            astro={chartData?.astro}
            advancedAstro={chartData?.advancedAstro}
            userContext={userContext}
            autoSendSeed
            // 첫 마운트에만 — '새 채팅'(chatResetKey 증가)으로 다시 만든 Chat 엔 채우지 않는다.
            initialInput={chatResetKey === 0 && initialDraft ? initialDraft : undefined}
            initialSessionId={initialSessionId === leftSessionId ? undefined : initialSessionId}
            initialSources={chosenSources}
            onSourcesChange={setChosenSources}
            onSessionChange={handleSessionChange}
            start={(fillInput, opening) =>
              opening ? (
                whileOpening
              ) : (
                <ChatStart
                  kind="destiny"
                  locale={lang}
                  greeting={authStatus === 'authenticated' ? greeting : undefined}
                  onExample={guest ? fillInput : undefined}
                />
              )
            }
            onSendBlocked={(text) => {
              // 생년월일·출생시간이 없으면 전송 대신 입력 창을 띄운다 — 로그인 여부와
              // 무관하게 먼저(홈 흐름과 같은 순서: 질문 → 생년 정보 → 가입). 막힌 질문은
              // 저장 후 ?q= 로 이어 보낸다(handleBirthSaved). 'loading' 중에도 같은 순서.
              if (needsBirthInfo) {
                blockedQuestionRef.current = (text ?? '').trim()
                setBirthWindow({ own: true })
                return true
              }
              // 운명 상담은 유료 서비스 — 비로그인이면 전송 대신 로그인 모달.
              // (게스트 사용 제거: 로그인해야만 상담 가능.) 'loading' 중에는
              // 막지 않아 로그인 사용자의 자동 seed 전송이 끊기지 않게 한다.
              if (guest) {
                // 막힌 질문(메인에서 넘어온 "뭐먹을까" 등)을 draft 에 저장 → 로그인
                // 후 Chat 복원 effect 가 마지막 미답변 user 질문으로 인식해 자동
                // 재전송한다. 이게 없으면 q 는 URL 에서 지워지고 messages 에도
                // 안 들어가 로그인 후 질문이 통째로 사라진다.
                const q = (text ?? '').trim()
                if (q) {
                  savePendingChat('destiny', {
                    messages: [{ role: 'user', content: q, id: `seed-${Date.now()}` }],
                  })
                }
                // 맥락: 질문을 저장했고 로그인 후 Chat 이 복원·자동 재전송한다 → "질문은
                // 저장해 뒀어요 · 로그인하면 저장한 질문을 바로 보내 드려요". (생년 정보는
                // 위에서 먼저 받으므로 여기 오면 항상 있다.)
                showLogin(undefined, 'counselor')
                return true
              }
              return false
            }}
          />
        </ErrorBoundary>
      )}

      {!waiting && initialQuestion && <InitialQuestionSender question={initialQuestion} />}

      <ChatMenu
        kind="destiny"
        locale={lang}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onNewChat={handleChatReset}
        onAbout={openAbout}
        active={sessionId && title ? { id: sessionId, title } : null}
        onRenameActive={chatActions.openRenameModal}
        onDeleteActive={chatActions.openDeleteModal}
        onError={showActionFailure}
      />
      <ChatActionModals
        lang={lang}
        currentTitle={title}
        renameOpen={chatActions.renameModalOpen}
        onCloseRename={chatActions.closeRenameModal}
        onConfirmRename={chatActions.handleRenameConfirm}
        deleteOpen={chatActions.deleteModalOpen}
        onCloseDelete={chatActions.closeDeleteModal}
        onConfirmDelete={chatActions.handleDeleteConfirm}
      />
      {birthWindow && (
        <BirthWindow
          locale={lang}
          {...birthWindow}
          restarts={Boolean(title)}
          onClose={closeBirthWindow}
          onSaved={handleBirthSaved}
          onDeleted={handleBirthDeleted}
        />
      )}
    </ChatScreen>
  )
}

function InitialQuestionSender({ question }: { question: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const sentRef = useRef(false)
  useEffect(() => {
    // strict-mode 더블 invoke / 리렌더로 effect 가 다시 돌아도 1회만.
    if (sentRef.current) return
    sentRef.current = true
    void preloadHelpCheck()
    const timer = setTimeout(() => {
      // useSeedEvent 는 detail.text 를 읽는다 — 문자열을 그대로 보내면
      // detail.text 가 undefined 라 자동 전송이 안 됨. { text } 형태로 보낼 것.
      window.dispatchEvent(new CustomEvent('counselor:seed', { detail: { text: question } }))
      // 전송 직후 URL 에서 q 를 제거 — 안 그러면 모바일이 백그라운드 탭을
      // 죽였다가 복귀하며 페이지를 reload 할 때 ?q= 가 남아 있어 같은 질문이
      // 또 자동 전송되던 버그. birthDate 등 다른 파라미터는 보존한다. q 가
      // 사라지면 부모에서 initialQuestion 이 undefined 가 되어 이 컴포넌트는
      // 언마운트되고, reload 시에도 재전송되지 않는다. (chatResetKey 와 무관해
      // Chat 은 remount 되지 않으므로 이미 보낸 메시지/스트림은 유지된다.)
      const params = new URLSearchParams(Array.from(searchParams.entries()))
      if (params.has('q')) {
        params.delete('q')
        const qs = params.toString()
        router.replace(qs ? `${PLACE}?${qs}` : PLACE)
      }
    }, 500)
    return () => clearTimeout(timer)
  }, [question, router, searchParams])

  return null
}
