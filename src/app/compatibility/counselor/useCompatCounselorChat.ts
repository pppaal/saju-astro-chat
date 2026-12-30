'use client'

// 궁합 상담사 어댑터 훅 — 공용 채팅 오케스트레이션(@/lib/counselor/useCounselorChat)
// 에 궁합 전용 동작만 주입한다: 엔드포인트/요청 body(두 사람 + 사주·점성 스냅샷),
// 로그인 게이트(유료), x-counselor-fallback 헤더 기반 잘림 판정, 인라인
// chat-history 저장(첫 저장에 meta 스냅샷 첨부), 에러 카피.
//
// 전송 파이프라인 / idempotency 키 재사용 / 끊긴 턴 복원(pendingTurn TTL +
// result 폴링) / "다시 시도" / 게스트 드래프트 저장은 전부 공용 훅이 소유 —
// 운명 상담사(useChatApi)와 단일 출처.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { logger } from '@/lib/logger'
import { apiFetch } from '@/lib/api'
import { getErrorMessage as getCounselorErrorMessage } from '@/lib/counselor/errorMessage'
import { savePendingChat } from '@/lib/chat/pendingChat'
import { withoutHelpTurns } from '@/lib/safety/crisisMessage'
import { useCreditModal } from '@/contexts/CreditModalContext'
import { useRequireLogin } from '@/contexts/LoginModalContext'
import {
  useCounselorChat,
  requestCounselorStream,
  mergeCounselorFollowUps,
  type UseCounselorChatReturn,
} from '@/lib/counselor/useCounselorChat'
import { CHAT_WORDS } from '@/components/counselor/chat/words'
import { CHAT_I18N } from '@/components/destiny-map/chat-i18n'
import type { DestinySources } from '@/components/destiny-map/chat-types'
import type { ChatMessage, PersonData } from './types'
import { getUserTimezone } from '@/lib/saju/timezone'
import { resolveBirthTimezoneOnDevice } from '@/lib/datetime/resolveTimezone'

/**
 * 상담 요청에 싣는 사람마다 출생 타임존을 채운다 — 저장 tz → 출생 도시 tz → 보는 사람 기기 tz.
 * 서버는 tz·도시가 모두 없는 사람을 422 로 거르므로(서울 기둥 금지, G13), tz 없이 저장된
 * 옛 페어·지인도 여기서 도시 tz(없으면 기기 tz)로 채워 보낸다.
 */
function withBirthTimezone(p: PersonData): PersonData {
  return {
    ...p,
    timeZone: resolveBirthTimezoneOnDevice(
      { timezone: p.timeZone, latitude: p.latitude, longitude: p.longitude },
      getUserTimezone()
    ),
  }
}

// 운명 상담사의 useChatApi 패턴과 동일 — 헤더 도착까지의 절대 시간 cap 과
// chunk 사이 idle cap 을 분리해서 관리한다. 헤더가 30s 안에 안 오면 abort,
// 헤더 받은 뒤엔 chunk idle 45s 기준으로 따로 관리.
const HEADER_TIMEOUT_MS = 30_000
const CHUNK_IDLE_TIMEOUT_MS = 45_000
const MAX_RETRY_ATTEMPTS = 2
const RETRY_BASE_DELAY_MS = 1_000
/** 답을 그리는 박자 — 운명 상담사(useChatApi)와 같다. */
const DRAW_EVERY_MS = 120

export interface UseCompatCounselorChatArgs {
  locale: 'ko' | 'en'
  isKo: boolean
  persons: PersonData[]
  person1Saju: Record<string, unknown> | null
  person2Saju: Record<string, unknown> | null
  person1Astro: Record<string, unknown> | null
  person2Astro: Record<string, unknown> | null
  /** 이번 답변에 넣을 시너스트리 도메인(체크박스). 누락 시 서버가 둘 다로 폴백. */
  sources: DestinySources
  chatSessionId: string | undefined
  setChatSessionId: React.Dispatch<React.SetStateAction<string | undefined>>
  chatTitle: string | null
  cvText: string
  /** 초기 URL 파싱/복원 중에는 드래프트 저장 보류. */
  isInitializing: boolean
  /** 페이지 마운트 라이프사이클 — 언마운트 후 setState/저장 bail-out 용. */
  mountedRef: React.MutableRefObject<boolean>
  setError: React.Dispatch<React.SetStateAction<string | null>>
  /**
   * 두 사람 정보가 아직 없을 때 보내려 한 경우 — 전송 대신 이 콜백으로 넘긴다(페이지가 질문을
   * 기억하고 두 사람 입력 폼을 연 뒤, 입력이 끝나면 이어 보낸다). 홈 흐름과 같은 순서:
   * 질문 → 정보 → (비로그인이면) '질문은 저장해 뒀어요 · 무료 가입'.
   */
  onNeedPair?: (text: string) => void
  /** 로그인 여부를 아직 모른다 — 질문은 입력창에 그대로 있고, 페이지가 알게 되는 대로 다시 보낸다. */
  onSignInUnknown?: () => void
}

export function useCompatCounselorChat(
  args: UseCompatCounselorChatArgs
): UseCounselorChatReturn<ChatMessage> {
  const {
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
    onNeedPair,
    onSignInUnknown,
  } = args
  const { showDepleted } = useCreditModal()
  const requireLogin = useRequireLogin()
  const signIn = useSession().status
  const signInUnknown = signIn === 'loading'

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const lang = locale === 'ko' ? 'ko' : 'en'

  // 커플 차트 스냅샷(meta)을 chat-history 에 한 번만 실어 보내기 위한 플래그.
  // 예전엔 "첫 저장(=chatSessionId 없음)"으로 첫 저장을 판별했지만, 이제 세션
  // id 가 서버에서 정해져 첫 턴부터 chatSessionId 가 채워지므로 그 판별이
  // 깨진다. 대신 이 ref 로 "meta 를 아직 못 실었음"을 추적한다. 새 채팅으로
  // chatSessionId 가 비워지면 리셋해 다음 대화의 첫 저장에 meta 가 다시 붙는다.
  const metaSentRef = useRef(false)
  useEffect(() => {
    if (!chatSessionId) metaSentRef.current = false
  }, [chatSessionId])

  // 받은 글을 조각마다 그리지 않고 DRAW_EVERY_MS 에 한 번 그린다 — 긴 답은 한 번 그리는 값이 커서 느린
  // 폰의 스크롤이 끊긴다. 끝나면 completeTurn 이 남은 글을 바로 그린다.
  const undrawnRef = useRef<string | null>(null)
  const drawTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const drawNow = () => {
    if (drawTimerRef.current) clearTimeout(drawTimerRef.current)
    drawTimerRef.current = null
    const text = undrawnRef.current
    undrawnRef.current = null
    if (text === null || !mountedRef.current) return
    setMessages((prev) => {
      const updated = [...prev]
      if (updated.length > 0 && updated[updated.length - 1].role === 'assistant') {
        updated[updated.length - 1] = { ...updated[updated.length - 1], content: text }
      }
      return updated
    })
  }
  useEffect(
    () => () => {
      if (drawTimerRef.current) clearTimeout(drawTimerRef.current)
    },
    []
  )

  // 두 사람이 정해지면 서버가 표를 미리 센다 — 첫 질문이 그 몇 초를 기다리지 않는다. 이름은 보내지 않고, 실패는
  // 조용히 넘긴다(질문할 때 다시 센다). 같은 두 사람이면 화면을 다시 그려도 한 번만.
  const warmBody = useMemo(
    () =>
      signIn === 'authenticated' && !isInitializing && persons.length >= 2
        ? JSON.stringify({
            persons: persons.slice(0, 2).map((p) => ({
              ...withBirthTimezone(p),
              name: undefined,
              city: undefined,
            })),
            sources,
            lang: locale,
            userTimezone: getUserTimezone(),
          })
        : null,
    [signIn, isInitializing, persons, sources, locale]
  )
  useEffect(() => {
    if (!warmBody) return
    void apiFetch('/api/compatibility/counselor/warm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: warmBody,
      suppressAuthModal: true,
    }).catch(() => {})
  }, [warmBody])

  return useCounselorChat<ChatMessage>({
    namespace: 'compat',
    messagesState: [messages, setMessages],
    lang,
    missingInfo: persons.length < 2,
    // 궁합 상담은 유료 서비스 — 비로그인이면 전송 대신 로그인 모달.
    // (게스트 무료 체험 제거: 로그인해야만 사용 가능.)
    beforeSend: (text) => {
      // 두 사람 정보가 먼저 — 없으면 로그인보다 앞서 입력 폼을 연다(질문은 페이지가 기억).
      if (persons.length < 2 && onNeedPair) {
        onNeedPair(text)
        return false
      }
      if (signInUnknown && onSignInUnknown) {
        onSignInUnknown()
        return false
      }
      // 두 사람이 다 있어야 아래에서 질문을 저장하므로, 그때만 '질문 저장됨' 맥락.
      if (!requireLogin(undefined, persons.length >= 2 ? 'compatibility' : 'generic')) {
        // 막힌 질문을 인물 스냅샷과 함께 draft 에 저장 → 로그인(풀 리로드) 후
        // 복원 effect 가 persons 와 함께 살리고, 마지막 미답변 질문을 자동
        // 재전송한다. 이게 없으면 질문이 messages 에 안 들어가 통째로 사라진다.
        if (persons.length >= 2) {
          savePendingChat('compat', {
            persons,
            person1Saju,
            person2Saju,
            person1Astro,
            person2Astro,
            messages: [...withoutHelpTurns(messages), { role: 'user', content: text }],
            chatTitle,
          })
        }
        return false
      }
    },
    makeUserMessage: (text) => ({ role: 'user', content: text }),
    // 답마다 무엇을 보고 쓴 것인지 남긴다 — 서버가 사주/점성을 바꿔 이어 물은 것을 이것으로 안다.
    makeAssistantMessage: () => ({ role: 'assistant', content: '', sources: { ...sources } }),
    applyUserMessage: ({ setMessages: set, userMessage }) => {
      set((prev) => [...prev, userMessage])
    },
    onSendStart: () => setError(null),
    performRequest: ({ turn, history, registerController }) => {
      // Send only the most recent turns. The server already clamps to
      // 8 via `clampMessages`, but uploading the full history every
      // turn wastes the user's mobile data + adds round-trip latency
      // for long conversations.
      const recentHistory = history.slice(-10)
      const requestBody = JSON.stringify({
        persons: persons.map(withBirthTimezone),
        person1Saju,
        person2Saju,
        person1Astro,
        person2Astro,
        // 이번 답변에 넣을 시너스트리 도메인(사주/점성 체크박스).
        sources,
        lang: locale,
        // 상담사 '오늘'(세운·대운·만 나이 날짜)의 기준 — 보는 사람 기기 시간대(운명상담사와 같다).
        userTimezone: getUserTimezone(),
        messages: recentHistory,
        useRag: true,
        // 끊김 복구용 턴 식별자 — idempotencyKey 와 동일 값. 서버는 연결이
        // 끊겨도 끝까지 생성한 답을 이 키로 캐시하고, 사용자가 돌아오면
        // /api/compatibility/counselor/result?turnId=… 로 복원한다.
        turnId: turn.turnId,
        ...(cvText ? { cvText } : {}),
      })
      return requestCounselorStream({
        doFetch: (signal) =>
          apiFetch('/api/compatibility/counselor', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-idempotency-key': turn.idempotencyKey,
              // 직전 턴에 서버가 정해 응답 헤더로 돌려준 세션 id 를 echo. 첫 턴엔
              // 비어 있어 서버가 새로 발급하고, onComplete 가 그 id 로 세션 행을
              // 보장 생성한다(차감-기록 불일치 방지). 응답 헤더로 다시 받아
              // chat-history 저장도 같은 id 로 한다(행 분리·중복 방지).
              'x-session-id': chatSessionId ?? '',
            },
            body: requestBody,
            signal,
          }),
        headerTimeoutMs: HEADER_TIMEOUT_MS,
        maxRetryAttempts: MAX_RETRY_ATTEMPTS,
        retryBaseDelayMs: RETRY_BASE_DELAY_MS,
        // 언마운트 시 진행 중 attempt 를 abort 할 수 있게 등록.
        registerController,
        onNotOk: async (res, _attempt, canRetry): Promise<'retry'> => {
          // 5xx 는 같은 idempotencyKey 로 자동 재시도(exponential backoff) —
          // credit 중복 차감 없음(서버 idemStore.claim 원자적 선점).
          if (canRetry) return 'retry'
          if (res.status === 401) {
            // 비로그인 — apiFetch 가 전역 로그인 모달도 띄운다.
            throw new Error('login_required')
          }
          // 402 Payment Required — credit exhausted. 잡아서 전역 크레딧
          // 안내 모달(showDepleted)로 처리한다(onSendFailure 참고).
          if (res.status === 402) {
            throw new Error('payment_required')
          }
          // Pull the route's short errorTag so the chat bubble shows
          // *why* the request failed instead of a generic "오류 발생".
          // The route returns { error, errorTag } as JSON for non-2xx.
          let detail = ''
          try {
            const body = (await res.clone().json()) as { errorTag?: string; error?: string }
            detail = body.errorTag || body.error || ''
          } catch {
            /* response wasn't JSON — fall through to plain status */
          }
          throw new Error(detail ? `Failed (${res.status}): ${detail}` : `Failed (${res.status})`)
        },
      })
    },
    chunkIdleTimeoutMs: CHUNK_IDLE_TIMEOUT_MS,
    // 살아 있다는 신호(heartbeat)에도 타이머를 다시 센다 — 긴 답은 첫 글자 전에 45초 넘게 생각할 수 있다.
    // 한 사람 상담과 같다.
    rearmIdleOnActivity: true,
    renderChunk: (cleaned) => {
      if (!mountedRef.current) return
      undrawnRef.current = cleaned
      drawTimerRef.current ??= setTimeout(drawNow, DRAW_EVERY_MS)
    },
    onStreamError: (err) => {
      logger.warn('[CompatCounselor] stream error', { error: err })
    },
    completeTurn: ({ result, finalContent, response, turn }, helpers) => {
      drawNow()
      // 스트림이 ||FOLLOWUP|| 마커 전에 끊겼다면(모바일 LTE drop / 서버 idle
      // abort / Claude disconnect) 메시지를 "다시 시도" 버튼이 붙는 incomplete
      // 상태로 마킹. 단, 서버가 X-Counselor-Fallback: 1 을 달아 보낸 응답
      // (안전 차단 / 완결성 부족 / Claude 에러 시 generic 안내문) 은 *완결된*
      // 메시지지만 마커가 없을 뿐이라 truncated 로 보면 안 됨 → 헤더로 분기.
      const isServerFallback = response.headers.get('x-counselor-fallback') === '1'
      const wasTruncated = !isServerFallback && (!result.success || result.truncated)
      if (wasTruncated && finalContent) {
        setMessages((prev) => {
          const updated = [...prev]
          const lastIdx = updated.length - 1
          if (lastIdx >= 0 && updated[lastIdx].role === 'assistant') {
            updated[lastIdx] = { ...updated[lastIdx], incomplete: true }
          }
          return updated
        })
        // 끊김/미완 — 서버는 keepGeneratingOnDisconnect 로 끝까지 생성해 turnId
        // 캐시에 저장한다. 복원 대상에 등록하고 즉시(이미 돌아와 있으면) 폴링
        // 시작 — 아니면 visibility 시 재개. 게스트는 turnId 캐시가 없어 result
        // 가 항상 ready=false → 폴링이 자연히 만료되므로 별도 가드 불필요.
        helpers.markRecoverable()
        helpers.kickRecover()
      } else if (finalContent) {
        // 정상 완료 — 더 이상 복원할 게 없으니 영속 단서 정리. (truncate/에러
        // 가 아닌, 실제 완결 답이 도착한 경우만.)
        helpers.finishTurnClean()
      }
      // 운명 상담사와 동일 패턴 — LLM generic followup 필터 + 부족분 폴백
      // (공용 mergeCounselorFollowUps 헬퍼).
      helpers.setFollowUpQuestions(
        mergeCounselorFollowUps({
          aiFollowUps: result.followUps,
          userText: turn.text,
          assistantContent: finalContent,
          lang,
          earlierUserTexts: turn.earlierUserTexts,
        })
      )

      // Persist the exchange so it shows up in the past-chats sidebar
      // next visit. Fire-and-forget; save failure must not block UX.
      if (finalContent) {
        // 세션 id 는 서버가 정한다(응답 헤더). 차감 시점에 onComplete 가 같은
        // id 로 존재 보장 행을 이미 만들어 두므로, 여기 저장은 같은 행에 내용을
        // append 한다(create:true — 혹시 행이 아직 없으면 그 id 로 생성). 헤더가
        // 없으면(구버전/게스트) 기존처럼 chatSessionId 폴백.
        const serverSessionId = response.headers.get('x-session-id') || undefined
        const sid = serverSessionId || chatSessionId || undefined
        // 다음 턴이 같은 id 를 echo 하고 ⋮ 메뉴/사이드바가 이 세션을 가리키도록
        // 동기화(존재 보장 행이 서버에 이미 있으므로 메뉴가 빈 세션을 가리킬
        // 위험 없음). truncated 턴이어도 id 동기화는 항상 해, 아래 복원 저장
        // (applyRecovered)이 같은(서버 존재 보장) 행에 append 하게 한다.
        if (sid && sid !== chatSessionId) setChatSessionId(sid)
        // truncated 턴은 여기서 저장하지 않는다 — 부분 답을 append 하면, 복원
        // 성공 시 applyRecovered 가 완성본을 또 append 해 같은 턴이 두 번(부분+
        // 완성, user 줄까지 중복) 저장되는 중복 버그가 난다(chat-history append 는
        // dedupe 없음). 복원 경로(applyRecovered)를 truncated 턴의 단독 저장자로 둔다.
        if (!wasTruncated) {
          // meta(커플 차트 스냅샷)는 아직 못 실었을 때만 첨부 — 서버 존재 보장
          // 행은 meta 없이 생성되므로 클라 첫 저장이 차트 컨텍스트를 채운다.
          const includeMeta = !metaSentRef.current && persons.length >= 2
          const body: Record<string, unknown> = {
            sessionId: sid,
            locale: lang,
            userMessage: turn.text,
            assistantMessage: finalContent,
            type: 'compat',
            create: true,
          }
          if (includeMeta) {
            body.meta = {
              persons,
              person1Saju,
              person2Saju,
              person1Astro,
              person2Astro,
            }
          }
          // apiFetch — 세션 쿠키를 항상 실어 모바일 인앱 브라우저에서도 저장이
          // 성공하도록. 저장이 실패하면 이어 띄울 "최신 채팅"이 없어 매번 폼이
          // 떴다(#1037 와 동일한 native-fetch 쿠키 누락 이슈).
          apiFetch('/api/counselor/chat-history', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((data: { success?: boolean; session?: { id: string } } | null) => {
              if (!mountedRef.current) return
              if (data?.success) {
                if (includeMeta) metaSentRef.current = true
                if (data.session?.id && !chatSessionId) setChatSessionId(data.session.id)
              }
            })
            .catch((err) =>
              logger.warn('[CompatCounselor] chat-history save failed', { error: err })
            )
        }
      }
    },
    onSendFailure: (e) => {
      // Aborted via unmount — silent bail; nothing to setState into.
      const errName = (e as Error & { name?: string })?.name
      if (errName === 'AbortError' || !mountedRef.current) {
        return
      }
      logger.error('Chat error:', { error: e })
      const errMsg = (e as Error).message || ''
      if (errMsg === 'login_required') {
        setError(CHAT_WORDS[isKo ? 'ko' : 'en'].signInFirst)
      } else if (errMsg === 'payment_required') {
        // 크레딧 부족 → 전역 크레딧 안내 모달. 닫은 뒤에도 답이 왜 없는지 보이게
        // 입력창 위에 한 줄을 남긴다(운명 상담사와 같다).
        showDepleted()
        const lang = isKo ? 'ko' : 'en'
        const noCredits = new Error('INSUFFICIENT_CREDITS')
        setError(getCounselorErrorMessage(noCredits, lang, CHAT_I18N[lang].error))
      } else {
        // Use the shared counselor localizer — same 429/5xx/timeout
        // branches as 운명상담사. raw `[Failed (500): …]` 태그는 사용자에게
        // 노출하지 않는다 (위에서 디버깅용으로만 로깅).
        const lang = isKo ? 'ko' : 'en'
        setError(getCounselorErrorMessage(e, lang, CHAT_I18N[lang].error))
      }
    },
    haltOnUnmount: true,
    resultEndpoint: (turnId) =>
      `/api/compatibility/counselor/result?turnId=${encodeURIComponent(turnId)}`,
    applyRecovered: (
      { userText, cleanContent, followUps, incomplete, earlierUserTexts },
      recoverHelpers
    ) => {
      if (!mountedRef.current) return false
      setMessages((prev) => {
        const updated = [...prev]
        // 마지막 assistant 메시지를 서버의 글로 교체. 서버도 끝내지 못했으면 끊긴 표시는 남는다.
        for (let idx = updated.length - 1; idx >= 0; idx--) {
          if (updated[idx].role === 'assistant') {
            updated[idx] = { ...updated[idx], content: cleanContent, incomplete: !!incomplete }
            break
          }
        }
        return updated
      })
      // 후속질문 칩 — 정상 경로와 동일하게 generic 필터 + 부족분 폴백.
      recoverHelpers.setFollowUpQuestions(
        mergeCounselorFollowUps({
          aiFollowUps: followUps,
          userText,
          assistantContent: cleanContent,
          lang,
          earlierUserTexts,
        })
      )
      // 복원 답안도 정상 경로와 동일하게 past-chats 사이드바에 저장. chatSessionId
      // 는 원래 턴의 completeTurn 에서 서버 헤더로 이미 맞춰져 있다(존재 보장 행과
      // 동일 id). create:true — 혹시 행이 아직 없으면 그 id 로 생성.
      // truncated 턴은 completeTurn 이 저장을 건너뛰므로(중복 방지) 여기가 단독
      // 저장자다. 따라서 아직 안 실린 meta(커플 차트 스냅샷)도 여기서 첨부해야
      // 첫 턴이 끊겨도 차트 컨텍스트가 세션에 남는다.
      const includeMeta = !metaSentRef.current && persons.length >= 2
      const body: Record<string, unknown> = {
        sessionId: chatSessionId,
        locale: lang,
        userMessage: userText,
        assistantMessage: cleanContent,
        type: 'compat',
        create: true,
        // 끊긴 답이라는 표시 — "다시 시도"로 쓴 답이 저장될 때 이 쌍이 그 답으로 바뀐다(질문이 두 번 남지 않는다).
        ...(incomplete ? { cut: true } : {}),
      }
      if (includeMeta) {
        body.meta = { persons, person1Saju, person2Saju, person1Astro, person2Astro }
      }
      apiFetch('/api/counselor/chat-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { success?: boolean; session?: { id: string } } | null) => {
          if (!mountedRef.current) return
          if (d?.success) {
            if (includeMeta) metaSentRef.current = true
            if (d.session?.id && !chatSessionId) setChatSessionId(d.session.id)
          }
        })
        .catch((err) =>
          logger.warn('[CompatCounselor] recover chat-history save failed', { error: err })
        )
      setError(null)
    },
    // 마운트 복원 — 마지막이 미완성(또는 빈) assistant 일 때만 살린다.
    isRecoverableLastMessage: (last) =>
      last.role === 'assistant' && (!!last.incomplete || !last.content),
    // "다시 시도"는 잘린 쌍을 pop 한 정리된 히스토리를 historyOverride 로 명시.
    retryUsesHistoryOverride: true,
    // 게스트(서버 저장 전) 진행 채팅을 localStorage 드래프트로 보존 — 한도→
    // 로그인/구매 왕복 후 마운트에서 복원하기 위함. 서버 세션이 생기면
    // (chatSessionId) 서버가 정본이므로 드래프트를 지운다.
    draft: {
      suspended: isInitializing,
      hasServerSession: !!chatSessionId,
      build: (msgs) =>
        persons.length >= 2 && msgs.length > 0
          ? {
              persons,
              person1Saju,
              person2Saju,
              person1Astro,
              person2Astro,
              messages: msgs,
              chatTitle,
            }
          : null,
      deps: [persons, person1Saju, person2Saju, person1Astro, person2Astro, chatTitle],
    },
  })
}
