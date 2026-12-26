'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { getRecentPairs, pushRecentPair, type RecentPair } from '@/app/compatibility/lib'
import { parseCompatCounselorPersons } from '@/app/compatibility/lib/counselorHandoff'
import ChatActionModals from '@/components/counselor/ChatActionModals'
import LastFreeQuestionNotice from '@/components/counselor/LastFreeQuestionNotice'
import { AboutYou, useAboutLine } from '@/components/counselor/chat/AboutYou'
import { cardsAsAnswer } from '@/components/counselor/chat/cardsAsAnswer'
import { ChatMenu } from '@/components/counselor/chat/ChatMenu'
import { ChatScreen } from '@/components/counselor/chat/ChatScreen'
import { ChatStart } from '@/components/counselor/chat/ChatStart'
import { ChatWaiting, OpeningChat, WaitingChat } from '@/components/counselor/chat/ChatWaiting'
import { Composer } from '@/components/counselor/chat/Composer'
import { CrisisWindow } from '@/components/counselor/chat/CrisisWindow'
import { Thread } from '@/components/counselor/chat/Thread'
import { useActionFailure } from '@/components/counselor/chat/useActionFailure'
import { CHAT_WORDS, QUESTION_COST } from '@/components/counselor/chat/words'
import type { DestinySources } from '@/components/destiny-map/chat-types'
import { useFileUpload } from '@/components/destiny-map/hooks/useFileUpload'
import type { TarotResultSummary } from '@/components/destiny-map/InlineTarotModal'
import { lazyWindow, LoadPageAgain } from '@/components/site/lazyWindow'
import { useClarifierCard } from '@/hooks/useClarifierCard'
import { useI18n } from '@/i18n/I18nProvider'
import { apiFetch } from '@/lib/api'
import { loadPendingChat } from '@/lib/chat/pendingChat'
import type { Relation } from '@/lib/compatibility/relationTypes'
import {
  COUNSELOR_DRAFT_PARAM,
  counselorPathWithoutDraft,
  readCounselorDraftParam,
} from '@/lib/counselor/draftParam'
import { fetchLatestSessionId } from '@/lib/counselor/latestSession'
import { useChatActions } from '@/lib/counselor/useChatActions'
import { useCounselorNewChat } from '@/lib/counselor/useCounselorNewChat'
import { resolveBirthTimezoneOnDevice } from '@/lib/datetime/resolveTimezone'
import { logger } from '@/lib/logger'
import { isBirthTimeUnknown, resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { defaultLatitudeFor, defaultLongitudeFor, getUserTimezone } from '@/lib/saju/timezone'
import { normalizeGender } from '@/lib/utils/gender'
import { CompatCounselorModals } from './CompatCounselorModals'
import { useCompatCounselorChat } from './useCompatCounselorChat'
import type { ChatMessage, PersonData } from './types'

const PLACE = '/compatibility/counselor'

const loadPairWindow = () => import('@/components/counselor/chat/PairWindow')
const PairWindow = lazyWindow(loadPairWindow, LoadPageAgain)

const pathFor = (persons: PersonData[]) =>
  `${PLACE}?persons=${encodeURIComponent(JSON.stringify(persons))}`

/** 최근 페어로 저장(localStorage) — 다음 번 자동 채움, 그리고 두 사람 정보 창의 '최근에 본 관계'. */
function rememberPair([first, second]: PersonData[]) {
  if (!first?.name || !second?.name) return
  const toRecent = (p: PersonData) => ({
    name: p.name,
    date: p.date,
    time: p.time,
    // 플래그 보존 — 빠지면 다음 복원 때 '00:00'=미상 휴리스틱으로
    // 떨어져 실제 자정 출생이 "시간 모름"으로 오분류된다.
    timeUnknown: p.timeUnknown,
    gender: p.gender,
    cityQuery: p.city || '',
    lat: p.latitude ?? null,
    lon: p.longitude ?? null,
    timeZone: p.timeZone || '',
    relation: p.relation,
  })
  pushRecentPair([toRecent(first), toRecent(second)])
}

/** 지금 보고 있는 페어를 뺀 최근 페어. */
function otherPairs(persons: PersonData[]): RecentPair[] {
  const keyOf = (pair: readonly { name: string; date: string }[]) =>
    pair.map((p) => `${p.name?.trim()}|${p.date}`).join('|')
  return getRecentPairs().filter((pair) => keyOf(pair.persons) !== keyOf(persons))
}

function CompatibilityCounselorContent() {
  const { locale } = useI18n()
  const isKo = locale === 'ko'
  const w = CHAT_WORDS[locale]
  const searchParams = useSearchParams()
  const router = useRouter()
  const { status: authStatus } = useSession()
  // '새 채팅' 세션 정리를 운명 상담사와 완전히 동일하게 공유 — 드래프트 정리 +
  // URL ?session= 제거 + 상태 리셋. resume 효과에 자동복원 가드(autoResumeAttemptedRef)
  // 를 달아 bare URL 이 돼도 직전 채팅을 다시 끌어오지 않으므로 strip 을 켤 수 있다.
  const startNewChat = useCounselorNewChat(PLACE, 'compat')
  const showActionFailure = useActionFailure(locale)

  const [persons, setPersons] = useState<PersonData[]>([])
  const [person1Saju, setPerson1Saju] = useState<Record<string, unknown> | null>(null)
  const [person2Saju, setPerson2Saju] = useState<Record<string, unknown> | null>(null)
  const [person1Astro, setPerson1Astro] = useState<Record<string, unknown> | null>(null)
  const [person2Astro, setPerson2Astro] = useState<Record<string, unknown> | null>(null)
  // 이번 상담에 넣을 시너스트리 도메인(사주/점성). URL ?saju=0 / ?astro=0 으로
  // 진입하면 그 도메인을 끈 채 시작(기본 둘 다). 둘 다 0 이면 빈 컨텍스트 방지로
  // 둘 다로 폴백. 이후엔 사용자가 입력창 위 체크박스로 자유롭게 바꾼다(운명 동일).
  const [sources, setSources] = useState<DestinySources>(() => {
    const saju = searchParams?.get('saju') !== '0'
    const astro = searchParams?.get('astro') !== '0'
    return !saju && !astro ? { saju: true, astro: true } : { saju, astro }
  })
  const [isInitializing, setIsInitializing] = useState(true)
  /** 메뉴에서 고른 지난 채팅을 불러오는 중 — 그동안 앞 대화 대신 '채팅을 열고 있어요'. */
  const [opening, setOpening] = useState(false)
  /** 두 사람 정보 창. start 가 있으면 지금 두 사람을 고치고, 없으면 새 두 사람을 묻는다 —
   *  URL 에 ?persons= / ?session= 둘 다 없는 신규 진입 + 새 채팅 직후. */
  const [pairWindow, setPairWindow] = useState<{ start?: PersonData[] } | null>(null)
  // 맨몸 진입(두 사람 없음)에서 그 창을 띄울지 — 로그인 사용자만 자동으로 연다. 비로그인
  // 방문자는 무엇을 하는 곳인지(안내·예시) 먼저 보고 질문을 쓴 뒤, 보낼 때 두 사람 정보 →
  // 가입 순으로 묻는다(FX-02: 진입 즉시 창 + 로그인 모달이 겹쳐 떴다).
  const [pairPromptPending, setPairPromptPending] = useState(false)
  // 로그인 여부를 아직 모를 때 누른 '보내기' — 버튼은 '답변 중'이 되고, 알게 되는 대로 보낸다.
  const [sendWhenKnown, setSendWhenKnown] = useState(false)
  // 두 사람 정보가 없어 막힌 질문 — 두 사람이 정해지면 이어 보낸다.
  const pendingPairQuestionRef = useRef('')
  const [error, setError] = useState<string | null>(null)
  // Persistent chat session id (returned by /api/counselor/chat-history
  // after the first save). Subsequent saves attach to the same row.
  const [chatSessionId, setChatSessionId] = useState<string | undefined>(undefined)
  // 화면 위에 표시할 활성 채팅 제목 (Rename/Delete + 새 채팅 시 갱신).
  const [chatTitle, setChatTitle] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [aboutHidden, hideAbout] = useAboutLine()
  const [showChartModal, setShowChartModal] = useState(false)
  const [showTarotModal, setShowTarotModal] = useState(false)
  // 파일 첨부 — 운명 상담사와 동일한 훅. 업로드 텍스트(cvText)는 전송
  // payload 로 전달돼 라우트가 현재 턴 프롬트에 주입한다.
  const [fileNotice, setFileNotice] = useState<string | null>(null)
  const { cvText, cvName, parsingPdf, handleFileUpload, clearFile } = useFileUpload({
    lang: locale,
    setNotice: setFileNotice,
  })

  const chartFetchRef = useRef(false)
  // Track mount lifecycle so the post-await setStates inside the chat hook
  // and fetchPersonData below bail out cleanly when the user navigates
  // away mid-stream. PR #890 applied the same pattern to useChatApi.
  const mountedRef = useRef(true)
  // Chart-data prefetch abort — 4 parallel /api/saju and /api/astrology
  // fetches that otherwise keep running and fire 4 setStates after the
  // user navigates away. (스트림 쪽 abort 는 공용 훅이 자체 관리.)
  const chartFetchAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (chartFetchAbortRef.current) {
        try {
          chartFetchAbortRef.current.abort()
        } catch {
          // already aborted — ignore
        }
        chartFetchAbortRef.current = null
      }
    }
  }, [])
  /** 바뀔 때마다 입력창에 커서를 둔다(키보드가 화면을 덮는 폰은 빼고) — 예시 질문을 고른 뒤 등. */
  const [focusTurn, setFocusTurn] = useState(0)

  // 공용 상담 채팅 훅(운명 상담사와 동일 골격) — 메시지/입력/전송 스트림/
  // idempotency 재사용/끊긴 턴 복원/다시 시도/드래프트 저장 오케스트레이션.
  const {
    messages,
    setMessages,
    input,
    setInput,
    loading: isLoading,
    followUpQuestions,
    sendMessage,
    retryLastAnswer,
    pickingUp,
    queueResumeText,
    help,
  } = useCompatCounselorChat({
    locale,
    isKo,
    persons,
    person1Saju,
    person2Saju,
    person1Astro,
    person2Astro,
    sources,
    chatSessionId,
    setChatSessionId,
    chatTitle,
    cvText,
    isInitializing,
    mountedRef,
    setError,
    onNeedPair: (text) => {
      pendingPairQuestionRef.current = text
      setPairWindow({})
    },
    onSignInUnknown: useCallback(() => setSendWhenKnown(true), []),
  })

  // ?draft= — 입력창에만 채우고 자동 전송하지 않는다(운명 상담사와 같은 규칙). 인스타 등 인앱
  // 브라우저에서 Safari/Chrome 으로 옮겨 올 때 쓰던 질문이 이걸로 따라온다(FX-03, carryDraft.ts).
  // 마운트 때 한 번 읽고, 새로고침·공유 때 다시 채워지지 않게 URL 에서는 draft 만 뺀다.
  const [initialDraft] = useState(() =>
    readCounselorDraftParam(searchParams?.get(COUNSELOR_DRAFT_PARAM) ?? null)
  )
  const draftAppliedRef = useRef(false)
  useEffect(() => {
    if (!initialDraft || draftAppliedRef.current) return
    draftAppliedRef.current = true
    setInput(initialDraft)
    const next = counselorPathWithoutDraft(PLACE, window.location.search)
    if (next) router.replace(next, { scroll: false })
  }, [initialDraft, setInput, router])
  // draft 만 빠진 URL 교체로는 아래 초기화를 다시 돌리지 않는다(두 사람 데이터를 또 불러오지 않게).
  const lastInitParamsRef = useRef<{ key: string; hadDraft: boolean } | null>(null)

  // 자동 "최근 채팅 이어보기"는 최초 진입 1회만 허용 — '새 채팅'으로 URL 이
  // bare 가 돼도 직전 채팅을 다시 끌어오지 않도록 가드(운명 상담사와 동일 패턴).
  const autoResumeAttemptedRef = useRef(false)
  useEffect(() => {
    if (!searchParams) {
      return
    }
    const keyParams = new URLSearchParams(searchParams.toString())
    const hadDraft = keyParams.has(COUNSELOR_DRAFT_PARAM)
    keyParams.delete(COUNSELOR_DRAFT_PARAM)
    const initKey = keyParams.toString()
    const prevInit = lastInitParamsRef.current
    lastInitParamsRef.current = { key: initKey, hadDraft }
    if (prevInit && prevInit.hadDraft && !hadDraft && prevInit.key === initKey) {
      return
    }

    const initializeData = async () => {
      try {
        const sessionParam = searchParams.get('session')
        const personsParam = searchParams.get('persons')

        // 이번이 최초 진입인지 기록. 최초 1회에 한해서만 "가장 최근 채팅 자동
        // 이어보기"를 허용한다. 이후(예: 새 채팅으로 bare URL 이 된 재실행)엔
        // 자동복원을 건너뛰어 새 채팅이 옛 대화로 덮이지 않게 한다. 명시적
        // ?session= resume 은 이 가드와 무관하게 항상 동작한다.
        const isFirstEntry = !autoResumeAttemptedRef.current
        autoResumeAttemptedRef.current = true
        setPairPromptPending(false)
        if (sessionParam && !isFirstEntry) setOpening(true)

        // 게스트 진행 드래프트 복원 — 비로그인/크레딧 소진 상태로 채팅하다 한도에
        // 걸려 로그인·크레딧 구매로 페이지가 풀 리로드돼도, 직전 채팅을 그대로
        // 되살린다(게스트는 서버 저장이 안 되므로 localStorage 드래프트가 유일한
        // 단서). ?session= 명시 진입이 아니면 서버 자동 resume 보다 우선한다 —
        // 방금까지 보던 진행분이 가장 최근이기 때문. 다음 턴부터는 (로그인 후)
        // 서버에 저장되며 드래프트는 정리된다.
        if (!sessionParam) {
          const draft = loadPendingChat<{
            persons: PersonData[]
            person1Saju: Record<string, unknown> | null
            person2Saju: Record<string, unknown> | null
            person1Astro: Record<string, unknown> | null
            person2Astro: Record<string, unknown> | null
            messages: ChatMessage[]
            chatTitle: string | null
          }>('compat')
          if (
            draft &&
            Array.isArray(draft.persons) &&
            draft.persons.length >= 2 &&
            Array.isArray(draft.messages) &&
            draft.messages.length > 0
          ) {
            setPersons(draft.persons)
            setPerson1Saju(draft.person1Saju ?? null)
            setPerson2Saju(draft.person2Saju ?? null)
            setPerson1Astro(draft.person1Astro ?? null)
            setPerson2Astro(draft.person2Astro ?? null)
            {
              const restoredMsgs = draft.messages.filter(
                (m): m is ChatMessage => !!m && (m.role === 'user' || m.role === 'assistant')
              )
              // 마지막이 아직 답을 못 받은 user 질문이면 떼어내 자동 재전송 대상으로.
              // (로그인/구매 왕복 후 "직전 질문 이어서 답변" — 인증 확인 시 1회
              // 재전송은 공용 훅이 처리. 안 떼면 sendMessage 가 user 메시지를 한 번
              // 더 추가해 같은 질문이 두 번 뜬다.)
              if (
                restoredMsgs.length > 0 &&
                restoredMsgs[restoredMsgs.length - 1]?.role === 'user'
              ) {
                const last = restoredMsgs.pop()
                const t = last && typeof last.content === 'string' ? last.content.trim() : ''
                if (t) queueResumeText(t)
              }
              setMessages(restoredMsgs)
            }
            if (draft.chatTitle) setChatTitle(draft.chatTitle)
            return // 서버 자동 resume / 두 사람 정보 창 건너뜀
          }
        }

        // ChatGPT 식 "마지막 채팅 이어서 띄우기" — ?session= / ?persons= 둘 다
        // 없는 맨몸 진입이면 가장 최근 궁합 채팅을 자동으로 이어 띄운다.
        // (비로그인이면 null → 아래 3) 으로 떨어짐.)
        let resumeId: string | null = sessionParam
        if (!resumeId && !personsParam && isFirstEntry) {
          resumeId = await fetchLatestSessionId('compat')
        }

        // 1) Past-chat resume path: ?session=<id> 또는 자동 resume. Restore both
        //    the conversation and the couple snapshot we saved alongside.
        if (resumeId) {
          try {
            const res = await apiFetch(
              `/api/counselor/session/load?sessionId=${encodeURIComponent(resumeId)}`
            )
            if (res.ok) {
              const loaded = (await res.json()) as {
                session?: {
                  id?: string
                  title?: string | null
                  messages?: ChatMessage[]
                  meta?: {
                    persons?: PersonData[]
                    person1Saju?: Record<string, unknown> | null
                    person2Saju?: Record<string, unknown> | null
                    person1Astro?: Record<string, unknown> | null
                    person2Astro?: Record<string, unknown> | null
                  } | null
                }
              }
              const s = loaded?.session
              if (s?.id) {
                setChatSessionId(s.id)
                if (s.title) setChatTitle(s.title)
                if (Array.isArray(s.messages)) {
                  setMessages(
                    s.messages.filter(
                      (m): m is ChatMessage => !!m && (m.role === 'user' || m.role === 'assistant')
                    )
                  )
                }
                if (s.meta?.persons) setPersons(s.meta.persons)
                if (s.meta?.person1Saju !== undefined) setPerson1Saju(s.meta.person1Saju ?? null)
                if (s.meta?.person2Saju !== undefined) setPerson2Saju(s.meta.person2Saju ?? null)
                if (s.meta?.person1Astro !== undefined) setPerson1Astro(s.meta.person1Astro ?? null)
                if (s.meta?.person2Astro !== undefined) setPerson2Astro(s.meta.person2Astro ?? null)
                return // skip fresh-start path
              }
            }
          } catch (loadErr) {
            logger.warn('[CompatCounselor] resume past chat failed', { error: loadErr })
          }
          // 주소나 메뉴로 고른 채팅을 못 열었으면 알린다. 메뉴에서 골랐으면 지금 대화를 그대로 둔다.
          if (sessionParam) setError(w.openFailed)
          if (!isFirstEntry) return
          // fall through to fresh-start path
        }

        // 2) Fresh-start path: ?persons=... from the form.
        if (personsParam) {
          // 파서는 무료 궁합 → 상담사 핸드오프 빌더와 한 파일(counselorHandoff)에 — 같은 규칙.
          const parsed = parseCompatCounselorPersons(personsParam)
          setPersons(parsed)

          rememberPair(parsed)

          if (parsed.length >= 2) {
            await fetchPersonData(parsed)
          }
        } else {
          // 3) Direct entry with no couple — 같은 화면에서 두 사람 정보 창을 연다. 로그인
          //    여부가 정해진 뒤 아래 effect 가 로그인 사용자에게만 자동으로 연다.
          setPairPromptPending(true)
        }
      } catch (e) {
        logger.error('Failed to parse URL params:', { error: e })
        setError(w.peopleFailed)
      } finally {
        setIsInitializing(false)
        setOpening(false)
      }
    }

    initializeData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const fetchPersonData = async (personList: PersonData[]) => {
    chartFetchRef.current = true
    // Abort any previous chart prefetch before kicking off a new one
    // (e.g. picker switch / sidebar new-chat) and register the new
    // controller so unmount can cancel mid-flight.
    if (chartFetchAbortRef.current) {
      try {
        chartFetchAbortRef.current.abort()
      } catch {
        /* already aborted — ignore */
      }
    }
    const controller = new AbortController()
    chartFetchAbortRef.current = controller
    try {
      // gender는 대운 순/역행에 필수. /api/saju가 required로 받으니 빠뜨리면 fetch 실패.
      // /api/saju · /api/astrology 는 이제 차트 계산만 하고 LLM 해석은 하지
      // 않는다 (dead code 제거됨). 궁합 상담사는 chart 데이터만 받아 자체
      // LLM(streamClaudeAsSSE) 으로 통합 해석.
      // 시간 모름 → 정오 앵커(SSOT: birthTimeAnchor, tri-state). 예전엔 '00:00'
      // 그대로 계산돼 진태양시 보정(-32분)으로 일주가 전날로 밀렸다. 명시 플래그가
      // 있으면 신뢰(false + '00:00' = 실제 자정 출생 → 자정 그대로 계산).
      // 출생 타임존 — 저장 tz → 출생 도시 tz → 보는 사람 기기 tz(서울 하드코딩 없음, G13).
      const birthTzOf = (p: PersonData) =>
        resolveBirthTimezoneOnDevice(
          { timezone: p.timeZone, latitude: p.latitude, longitude: p.longitude },
          getUserTimezone()
        )
      const sajuPayload = (p: PersonData) => ({
        birthDate: p.date,
        birthTime: resolveBirthTimeAnchor(p.time, p.timeUnknown).time,
        // 미상이면 /api/saju 가 삼주로 분석하고 시주를 null 로 낸다(CONVENTIONS §5).
        birthTimeUnknown: resolveBirthTimeAnchor(p.time, p.timeUnknown).timeUnknown,
        // 공용 normalizer — 'M'/'F'/'Male'/'Female'/'male'/'female' 다 처리.
        // 이전 `.toLowerCase().startsWith('f')` 도 known input 에선 동작
        // 했지만 다른 normalizer 호출처와 시그니처/시맨틱 통일.
        gender: normalizeGender(p.gender) === 'female' ? 'female' : 'male',
        calendarType: 'solar' as const,
        timezone: birthTzOf(p),
        // 좌표 미상 → 출생 타임존 기준점(OD-2·SAJU-9). '??' — '||' 는 경도 0(그리니치)까지
        // 서울로 바꿨다.
        latitude: p.latitude ?? defaultLatitudeFor(birthTzOf(p)),
        longitude: p.longitude ?? defaultLongitudeFor(birthTzOf(p)),
      })
      // timeZone은 /api/astrology Zod 스키마에서 필수(min 1). 빠뜨리면
      // 검증 400으로 떨어져 점성 데이터가 영영 안 들어온다.
      const astroPayload = (p: PersonData) => ({
        date: p.date,
        time: resolveBirthTimeAnchor(p.time, p.timeUnknown).time,
        latitude: p.latitude ?? defaultLatitudeFor(birthTzOf(p)),
        longitude: p.longitude ?? defaultLongitudeFor(birthTzOf(p)),
        timeZone: birthTzOf(p),
      })

      // /api/saju·/api/astrology 는 createSajuGuard/createAstrologyGuard 로
      // requireToken: true 라서 X-API-Token 이 없으면 거부된다. 토큰을 빼면
      // 차트 데이터가 안 들어와 "궁합 차트" 버튼이 영영 비활성이 된다.
      const apiHeaders = {
        'Content-Type': 'application/json',
        'X-API-Token': process.env.NEXT_PUBLIC_API_TOKEN || '',
      }

      const [saju1Res, saju2Res, astro1Res, astro2Res] = await Promise.all([
        fetch('/api/saju', {
          method: 'POST',
          headers: apiHeaders,
          body: JSON.stringify(sajuPayload(personList[0])),
          signal: controller.signal,
        }),
        fetch('/api/saju', {
          method: 'POST',
          headers: apiHeaders,
          body: JSON.stringify(sajuPayload(personList[1])),
          signal: controller.signal,
        }),
        fetch('/api/astrology', {
          method: 'POST',
          headers: apiHeaders,
          body: JSON.stringify(astroPayload(personList[0])),
          signal: controller.signal,
        }),
        fetch('/api/astrology', {
          method: 'POST',
          headers: apiHeaders,
          body: JSON.stringify(astroPayload(personList[1])),
          signal: controller.signal,
        }),
      ])

      if (!mountedRef.current || controller.signal.aborted) return
      if (saju1Res.ok) {
        const json = await saju1Res.json()
        if (!mountedRef.current || controller.signal.aborted) return
        setPerson1Saju(json)
      }
      if (saju2Res.ok) {
        const json = await saju2Res.json()
        if (!mountedRef.current || controller.signal.aborted) return
        setPerson2Saju(json)
      }
      if (astro1Res.ok) {
        const json = await astro1Res.json()
        if (!mountedRef.current || controller.signal.aborted) return
        setPerson1Astro(json)
      }
      if (astro2Res.ok) {
        const json = await astro2Res.json()
        if (!mountedRef.current || controller.signal.aborted) return
        setPerson2Astro(json)
      }
    } catch (e) {
      // Aborted via unmount or fresh prefetch — silent bail.
      const name = (e as Error & { name?: string })?.name
      if (name === 'AbortError') return
      logger.error('Failed to fetch person data:', { error: e })
    } finally {
      if (chartFetchAbortRef.current === controller) {
        chartFetchAbortRef.current = null
      }
    }
  }

  // 맨몸 진입 — 로그인 여부가 정해지면 로그인 사용자에게만 두 사람 정보 창을 자동으로 연다.
  useEffect(() => {
    if (!pairPromptPending) return
    // 비로그인도 첫 전송에 이 창이 필요하다 — 누를 때 기다리지 않게 미리 받아 둔다(실패하면 열 때 다시).
    const ready = loadPairWindow()
    if (authStatus !== 'authenticated') {
      void ready.catch(() => {})
      if (authStatus !== 'loading') setPairPromptPending(false)
      return
    }
    // 저장해 둔 사람들까지 받은 뒤 연다 — 늦게 들어온 목록이 입력 칸을 밀어내지 않게.
    let left = false
    void ready
      .then((form) => form.savedPeopleReady())
      .catch(() => {})
      .then(() => {
        if (left) return
        setPairPromptPending(false)
        setPairWindow({})
      })
    return () => {
      left = true
    }
  }, [pairPromptPending, authStatus])

  // 메뉴와 시트에서도 그 창이 열린다("새 채팅" · "다른 두 사람 고르기") — 여는 동안 미리 받아 둔다.
  const prepareForm = () => {
    if (authStatus !== 'authenticated') return
    void loadPairWindow()
      .then((form) => form.savedPeopleReady())
      .catch(() => {})
  }
  const openMenu = () => {
    setMenuOpen(true)
    prepareForm()
  }
  const openAbout = () => {
    setAboutOpen(true)
    prepareForm()
  }

  // 두 사람 정보가 없어 막혔던 질문 — 두 사람이 정해지면 이어 보낸다. 비로그인이면
  // 그 전송이 beforeSend 에서 두 사람 + 질문 저장 → '질문은 저장해 뒀어요' 가입 안내로 이어진다.
  useEffect(() => {
    if (persons.length < 2) return
    const text = pendingPairQuestionRef.current
    if (!text) return
    pendingPairQuestionRef.current = ''
    void sendMessage(text)
  }, [persons, sendMessage])

  // 로그인 여부가 정해졌다 — 기다리던 질문(입력창에 그대로 있다)을 보낸다. 비로그인이면 가입 안내로.
  useEffect(() => {
    if (!sendWhenKnown || authStatus === 'loading') return
    setSendWhenKnown(false)
    void sendMessage()
  }, [sendWhenKnown, authStatus, sendMessage])

  // 차트 데이터 보강 — resume(?session=) 세션은 meta 스냅샷에만 의존한다.
  // 차트 저장 이전에 만들어진 세션이면 person*Saju/Astro 가 비어 차트 버튼이
  // 영구 비활성된다. persons 는 있는데 데이터가 없으면 여기서 지연 로드.
  useEffect(() => {
    if (isInitializing) return
    if (persons.length < 2) return
    if (person1Saju || person2Saju || person1Astro || person2Astro) return
    if (chartFetchRef.current) return
    fetchPersonData(persons)
  }, [isInitializing, persons, person1Saju, person2Saju, person1Astro, person2Astro])

  // 🃏 클래리파이어 — 공통 hook (운명상담사 / followup 동일).
  const clarifier = useClarifierCard({
    lang: locale,
    onSendUserText: sendMessage,
    onLockedNotice: setError,
    disabled: isLoading || persons.length < 2,
  })
  const { reset: resetClarifier } = clarifier

  // Rename / Delete — 공용 hook 으로 위임. optimistic title update + rollback 은 hook 안에서
  // 처리되고, 페이지는 콜백으로 자기 state 정리만 담당.
  const chatActions = useChatActions({
    sessionId: chatSessionId ?? null,
    title: chatTitle,
    lang: locale,
    onRenamed: useCallback((nextTitle: string) => {
      setChatTitle(nextTitle || null)
    }, []),
    onDeleted: useCallback(() => {
      setMessages([])
      setChatSessionId(undefined)
      setChatTitle(null)
      resetClarifier()
      // 지운 채팅의 주소(?session=)를 남기면 새로고침 때 '채팅을 열지 못했어요'가 뜬다.
      if (searchParams?.has('session')) {
        router.replace(persons.length >= 2 ? pathFor(persons) : PLACE)
      }
    }, [setMessages, resetClarifier, searchParams, router, persons]),
    onError: showActionFailure,
  })

  // 새 커플 = 새 대화. 이전 커플의 메시지/세션/제목/차트를 비우지 않으면
  // 새 커플 채팅이 옛 대화에 이어붙고 옛 세션 ID 로 저장되는 정합성 버그.
  const clearChat = useCallback(() => {
    setMessages([])
    setChatSessionId(undefined)
    setChatTitle(null)
    setPerson1Saju(null)
    setPerson2Saju(null)
    setPerson1Astro(null)
    setPerson2Astro(null)
    chartFetchRef.current = false
    resetClarifier()
  }, [setMessages, resetClarifier])

  // 두 사람 확정 → 사주/점성 불러와서 채팅 시작.
  // URL 도 ?persons= 로 갱신해 새로고침 / 공유 링크에 대응 (replace 라 뒤로가기 X).
  const startWith = async (people: PersonData[]) => {
    setPersons(people)
    rememberPair(people)
    clearChat()
    router.replace(pathFor(people))
    setPairWindow(null)
    await fetchPersonData(people)
  }

  // 최근 페어로 전환 — 같은 라우트에 ?persons= 를 새로 전달하면(replace 라 뒤로가기 히스토리에
  // 안 쌓인다) 위 초기화 effect 가 두 사람과 차트를 불러온다. initializeData 는 ?persons= 만
  // 보고는 대화를 비우지 않으므로 여기서 비운다.
  const switchPair = ({ persons: pair }: RecentPair) => {
    clearChat()
    router.replace(
      pathFor(
        pair.map((p) => ({
          name: p.name,
          date: p.date,
          time: p.time,
          // tri-state 플래그 보존 — 실제 자정 출생('00:00' + false)이
          // "시간 모름"으로 오분류되지 않게 페어 전환에도 함께 싣는다.
          timeUnknown: p.timeUnknown,
          // 모르는 성별은 모르는 채로 — 'M' 으로 채우면 서버가 받은 값으로 읽는다.
          gender: p.gender,
          city: p.cityQuery,
          latitude: p.lat ?? undefined,
          longitude: p.lon ?? undefined,
          timeZone: p.timeZone,
          relation: p.relation,
        }))
      )
    )
  }

  const newChat = () => {
    if (isLoading) return
    // 세션 정리(드래프트 + URL ?session= 제거)는 운명 상담사와 공유하는
    // useCounselorNewChat 으로 통일. 상태 리셋 + 두 사람 정보 창은 아래 onReset.
    startNewChat(() => {
      clearChat()
      setError(null)
      setInput('')
      // 새 채팅 = 새 폼. 사용자: "새로운 채팅창은 새로운 폼 나오고"
      setPersons([])
      setPairWindow({})
    })
  }

  // 정보 없이 닫으면 막혔던 질문은 입력창에 그대로 남는다 — 다음 제출에 엉뚱하게 실리지 않게 비운다.
  const closePairWindow = useCallback(() => {
    pendingPairQuestionRef.current = ''
    setPairWindow(null)
  }, [])

  // 🃏 다음 질문 타로로 보기 — 운명상담사와 동일한 InlineTarotModal 흐름. 사용자가
  // 질문 적고 스프레드 골라 카드 펼치면 결과를 채팅 메시지로 inject.
  // 본 채팅의 다음 follow-up 은 두 사람 컨텍스트를 가지고 커플 관점에서
  // 카드 결과를 깊게 읽어준다.
  const handleTarotComplete = (result: TarotResultSummary) => {
    const names = persons.slice(0, 2).map((p) => p.name)
    const who = names.filter(Boolean).join(' & ') || (isKo ? '두 사람' : 'the couple')
    setMessages((prev) => [
      ...prev,
      { role: 'assistant', content: cardsAsAnswer(result, locale, who) },
    ])
  }

  const others = useMemo(() => (aboutOpen ? otherPairs(persons) : []), [aboutOpen, persons])
  const waiting = isInitializing || opening
  const noPeople = persons.length < 2
  const guest = authStatus === 'unauthenticated'

  return (
    <ChatScreen
      locale={locale}
      title={chatTitle?.trim() || w.title.compat}
      menuOpen={menuOpen}
      onMenu={waiting ? undefined : openMenu}
      about={
        !waiting && (
          <AboutYou
            kind="compat"
            locale={locale}
            people={persons.map((p, i) => ({
              name: p.name,
              date: p.date,
              time: p.time,
              timeUnknown: isBirthTimeUnknown(p.time, p.timeUnknown),
              city: p.city,
              sex: normalizeGender(p.gender),
              // Who the second one is to the first: it stands once.
              relation: i === 1 ? w.relations[p.relation as Relation] : undefined,
            }))}
            open={aboutOpen}
            onOpen={openAbout}
            onClose={() => setAboutOpen(false)}
            onCorrect={() => setPairWindow(noPeople ? {} : { start: persons })}
            onSomeoneElse={() => setPairWindow({})}
            others={others.map((pair) => ({
              label: w.pair(pair.persons[0].name, pair.persons[1].name),
              onPick: () => switchPair(pair),
            }))}
            hidden={aboutHidden}
            onHide={hideAbout}
            askedBelow={messages.length === 0}
          />
        )
      }
    >
      {waiting ? (
        <WaitingChat
          kind="compat"
          locale={locale}
          start={
            opening ? (
              <OpeningChat locale={locale} />
            ) : (
              <ChatStart kind="compat" locale={locale} opening={searchParams?.has('session')} />
            )
          }
        />
      ) : (
        <>
          <Thread
            kind="compat"
            locale={locale}
            messages={messages}
            loading={isLoading}
            pickingUp={pickingUp}
            start={
              <ChatStart
                kind="compat"
                locale={locale}
                onAddPeople={noPeople ? () => setPairWindow({}) : undefined}
                onExample={
                  guest
                    ? (question) => {
                        setInput(question)
                        setFocusTurn((n) => n + 1)
                      }
                    : undefined
                }
              />
            }
            next={followUpQuestions}
            onNext={(q) => sendMessage(q)}
            onTryAgain={retryLastAnswer}
            onOneMoreCard={
              clarifier.isLocked || clarifier.buttonProps.disabled
                ? undefined
                : clarifier.buttonProps.onClick
            }
          />
          <Composer
            kind="compat"
            locale={locale}
            value={input}
            onChange={setInput}
            onSend={() => sendMessage()}
            busy={isLoading || sendWhenKnown}
            sources={sources}
            onSources={setSources}
            timeKnown={persons.some((p) => !isBirthTimeUnknown(p.time, p.timeUnknown))}
            file={{
              name: cvName,
              reading: parsingPdf,
              onPick: (event) => void handleFileUpload(event),
              onTakeOff: clearFile,
            }}
            onTarot={() => setShowTarotModal(true)}
            onChart={() => setShowChartModal(true)}
            noPeople={noPeople}
            chartWaiting={!person1Saju && !person1Astro && !person2Saju && !person2Astro}
            notice={error ?? fileNotice}
            // 창이 떠 있는 동안엔 커서를 옮기지 않고, 닫히면 다시 입력창으로.
            focusKey={pairWindow ? undefined : focusTurn + (help.focusToken ?? 0)}
            // 무료 질문 1개 남음 — 답이 끝난 뒤 질문 1개만큼 남았고 첫구매 자격일 때만 한 줄.
            above={
              <LastFreeQuestionNotice
                lang={locale}
                busy={isLoading}
                answerCount={
                  messages.filter((m) => m.role === 'assistant' && m.content && m.help !== 'local')
                    .length
                }
                questionCost={QUESTION_COST.compat}
              />
            }
          />
        </>
      )}

      <ChatMenu
        kind="compat"
        locale={locale}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onNewChat={newChat}
        onAbout={openAbout}
        active={chatSessionId ? { id: chatSessionId, title: chatTitle } : null}
        onRenameActive={chatActions.openRenameModal}
        onDeleteActive={chatActions.openDeleteModal}
        onError={showActionFailure}
      />
      <ChatActionModals
        lang={locale}
        currentTitle={chatTitle}
        renameOpen={chatActions.renameModalOpen}
        onCloseRename={chatActions.closeRenameModal}
        onConfirmRename={chatActions.handleRenameConfirm}
        deleteOpen={chatActions.deleteModalOpen}
        onCloseDelete={chatActions.closeDeleteModal}
        onConfirmDelete={chatActions.handleDeleteConfirm}
      />
      {pairWindow && (
        <PairWindow
          locale={locale}
          {...pairWindow}
          restarts={messages.length > 0}
          onClose={closePairWindow}
          onSubmit={(people) => void startWith(people)}
        />
      )}
      <CompatCounselorModals
        locale={locale}
        persons={persons}
        showTarotModal={showTarotModal}
        onCloseTarot={() => setShowTarotModal(false)}
        onTarotComplete={handleTarotComplete}
        clarifierModalProps={clarifier.modalProps}
        showChartModal={showChartModal}
        onCloseChart={() => setShowChartModal(false)}
        person1Saju={person1Saju}
        person2Saju={person2Saju}
        person1Astro={person1Astro}
        person2Astro={person2Astro}
      />
      <CrisisWindow help={help} />
    </ChatScreen>
  )
}

export default function CompatibilityCounselorPage() {
  return (
    <Suspense fallback={<ChatWaiting kind="compat" />}>
      <CompatibilityCounselorContent />
    </Suspense>
  )
}
