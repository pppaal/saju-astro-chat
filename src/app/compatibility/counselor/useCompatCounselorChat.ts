'use client'

// 궁합 상담사 어댑터 훅 — 공용 채팅 오케스트레이션(@/lib/counselor/useCounselorChat)
// 에 궁합 전용 동작만 주입한다: 엔드포인트/요청 body(두 사람 + 사주·점성 스냅샷),
// 로그인 게이트(유료), 인라인
// chat-history 저장(첫 저장에 meta 스냅샷 첨부), 에러 카피.
//
// 전송 파이프라인 / idempotency 키 재사용 / 끊긴 턴 복원(pendingTurn TTL +
// result 폴링) / "다시 시도" / 게스트 드래프트 저장은 전부 공용 훅이 소유 —
// 운명 상담사(useChatApi)와 단일 출처.

import { useEffect, useRef, useState } from 'react'
import { logger } from '@/lib/logger'
import { apiFetch } from '@/lib/api'
import { getErrorMessage as getCounselorErrorMessage } from '@/lib/counselor/errorMessage'
import { savePendingChat } from '@/lib/chat/pendingChat'
import { aboutKey } from '@/lib/chat/pendingTurn'
import {
  NO_CREDIT_USED,
  answerEnd,
  patchUnfinishedAnswer,
  type OpenTurn,
} from '@/lib/counselor/cutOffAnswer'
import { useCreditModal } from '@/contexts/CreditModalContext'
import { useRequireLogin } from '@/contexts/LoginModalContext'
import {
  useCounselorChat,
  requestCounselorStream,
  mergeCounselorFollowUps,
  type UseCounselorChatReturn,
} from '@/lib/counselor/useCounselorChat'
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
const SAVE_WAIT_MS = 10_000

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
  } = args
  const { showDepleted } = useCreditModal()
  const requireLogin = useRequireLogin()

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

  const savingRef = useRef<Promise<void> | null>(null)

  /** One question and its answer (or the part that came) into the list of past chats. */
  const saveExchange = (exchange: {
    sessionId: string | undefined
    userMessage: string
    assistantMessage?: string
    incomplete?: true
    noCreditUsed?: true
    openTurn?: OpenTurn
  }) => {
    // meta(커플 차트 스냅샷)는 아직 못 실었을 때만 첨부 — 서버 존재 보장 행은 meta 없이
    // 생성되므로 클라 첫 저장이 차트 컨텍스트를 채운다.
    const includeMeta = !metaSentRef.current && persons.length >= 2
    const body: Record<string, unknown> = {
      ...exchange,
      locale: lang,
      type: 'compat',
      create: true,
    }
    if (includeMeta) {
      body.meta = { persons, person1Saju, person2Saju, person1Astro, person2Astro }
    }
    // apiFetch — 세션 쿠키를 항상 실어 모바일 인앱 브라우저에서도 저장이
    // 성공하도록. 저장이 실패하면 이어 띄울 "최신 채팅"이 없어 매번 폼이
    // 떴다(#1037 와 동일한 native-fetch 쿠키 누락 이슈).
    const send = () =>
      apiFetch('/api/counselor/chat-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    // 앞의 저장이 끝난 다음에 — 같은 턴의 뒤 저장이 앞 저장의 자리를 대신한다(chat-history
    // route). 멈춘 연결을 끝없이 기다리지는 않는다.
    const before = savingRef.current
    const saving = (
      before
        ? Promise.race([before, new Promise((r) => setTimeout(r, SAVE_WAIT_MS))]).then(send)
        : send()
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { success?: boolean; session?: { id: string } } | null) => {
        if (!mountedRef.current) return
        if (data?.success) {
          if (includeMeta) metaSentRef.current = true
          if (data.session?.id && !chatSessionId) setChatSessionId(data.session.id)
        }
      })
      .catch((err) => logger.warn('[CompatCounselor] chat-history save failed', { error: err }))
      .finally(() => {
        if (savingRef.current === saving) savingRef.current = null
      })
    savingRef.current = saving
  }

  const about =
    persons.length >= 2
      ? aboutKey(persons.map((p) => [p.date, p.time, p.gender, p.city, p.relation]))
      : undefined

  return useCounselorChat<ChatMessage>({
    namespace: 'compat',
    messagesState: [messages, setMessages],
    about,
    restored: !isInitializing,
    // 궁합 상담은 유료 서비스 — 비로그인이면 전송 대신 로그인 모달.
    // (게스트 무료 체험 제거: 로그인해야만 사용 가능.)
    beforeSend: (text) => {
      // 두 사람 정보가 먼저 — 없으면 로그인보다 앞서 입력 폼을 연다(질문은 페이지가 기억).
      if (persons.length < 2 && onNeedPair) {
        onNeedPair(text)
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
            messages: [...messages, { role: 'user', content: text }],
            chatTitle,
          })
        }
        return false
      }
    },
    makeUserMessage: (text) => ({ role: 'user', content: text }),
    makeAssistantMessage: () => ({ role: 'assistant', content: '' }),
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
            const body = (await res.clone().json()) as {
              errorTag?: string
              error?: string
              noCreditUsed?: boolean
            }
            detail = [
              body.errorTag || body.error || '',
              body.noCreditUsed === true ? NO_CREDIT_USED : '',
            ]
              .filter(Boolean)
              .join(' | ')
          } catch {
            /* response wasn't JSON — fall through to plain status */
          }
          throw new Error(detail ? `Failed (${res.status}): ${detail}` : `Failed (${res.status})`)
        },
      })
    },
    chunkIdleTimeoutMs: CHUNK_IDLE_TIMEOUT_MS,
    // compat 기존 동작 유지 — content chunk 에만 idle 타이머 재무장 (heartbeat
    // 만 흐르는 동안엔 재무장하지 않음).
    rearmIdleOnActivity: false,
    renderChunk: (cleaned) => {
      if (!mountedRef.current) return
      setMessages((prev) => {
        const updated = [...prev]
        if (updated.length > 0 && updated[updated.length - 1].role === 'assistant') {
          updated[updated.length - 1] = {
            role: 'assistant',
            content: cleaned,
          }
        }
        return updated
      })
    },
    onStreamError: (err) => {
      logger.warn('[CompatCounselor] stream error', { error: err })
    },
    completeTurn: ({ result, finalContent, response, turn }, helpers) => {
      const end = answerEnd({ ...result, content: result.content || finalContent }, response)
      const noCreditUsed = result.serverEnd?.noCreditUsed === true
      if (end === 'whole') {
        helpers.finishTurnClean()
      } else {
        // 끝까지 못 온 답 — 온 부분은 두고 안내와 "다시 시도"를 붙인다(CompatChatArea).
        setMessages((prev) => {
          const last = prev[prev.length - 1]
          return last?.role === 'assistant'
            ? [...prev.slice(0, -1), { ...last, incomplete: true, noCreditUsed }]
            : prev
        })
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

      // 세션 id 는 서버가 정한다(응답 헤더). 헤더가 없으면(구버전/게스트) 기존처럼
      // chatSessionId 폴백. 다음 턴이 같은 id 를 echo 하고 ⋮ 메뉴/사이드바가 이 세션을
      // 가리키도록 동기화 — 끝까지 못 온 턴도 복원 저장이 같은 행에 가게 항상 한다.
      const serverSessionId = response.headers.get('x-session-id') || undefined
      const sid = serverSessionId || chatSessionId || undefined
      if (sid && sid !== chatSessionId) setChatSessionId(sid)

      if (end === 'unknown') {
        // 연결만 끊겼다 — 서버는 끝까지 써서 turnId 로 둔다. 다른 기기에서도 이어받게 질문을
        // 열린 채로 저장하고, 결과를 알면 applyRecovered / onCutOff 의 저장이 그 자리를 대신한다.
        saveExchange({
          sessionId: sid,
          userMessage: turn.text,
          ...(finalContent ? { assistantMessage: finalContent, incomplete: true } : {}),
          openTurn: { id: turn.turnId, about: about ?? '', at: Date.now() },
        })
        helpers.markRecoverable()
        helpers.kickRecover()
      } else if (finalContent) {
        // Persist the exchange so it shows up in the past-chats sidebar
        // next visit. Fire-and-forget; save failure must not block UX.
        saveExchange({
          sessionId: sid,
          userMessage: turn.text,
          assistantMessage: finalContent,
          ...(end === 'cut' ? { incomplete: true } : {}),
          ...(end === 'cut' && noCreditUsed ? { noCreditUsed } : {}),
        })
      }
    },
    onCutOff: ({ userText, content, noCreditUsed }) => {
      if (!mountedRef.current || !content) return
      saveExchange({
        sessionId: chatSessionId,
        userMessage: userText,
        assistantMessage: content,
        incomplete: true,
        ...(noCreditUsed ? { noCreditUsed } : {}),
      })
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
        setError(
          isKo ? '로그인이 필요한 프리미엄 기능입니다.' : 'Login required for this premium feature.'
        )
      } else if (errMsg === 'payment_required') {
        // 크레딧 소진 → 인라인 에러 대신 전역 크레딧 안내 모달을 띄운다
        // (운명 상담사·타로와 동일한 UX).
        showDepleted()
      } else {
        // Use the shared counselor localizer — same 429/5xx/timeout
        // branches as 운명상담사. raw `[Failed (500): …]` 태그는 사용자에게
        // 노출하지 않는다 (위에서 디버깅용으로만 로깅).
        const fallback = isKo
          ? '오류가 발생했습니다. 크레딧은 끝까지 온 답변에만 들어요. 다시 시도해 주세요.'
          : 'An error occurred. You only pay for a full answer. Please try again.'
        setError(getCounselorErrorMessage(e, isKo ? 'ko' : 'en', fallback))
      }
    },
    haltOnUnmount: true,
    resultEndpoint: (turnId) =>
      `/api/compatibility/counselor/result?turnId=${encodeURIComponent(turnId)}`,
    applyRecovered: ({ userText, cleanContent, followUps, earlierUserTexts }, recoverHelpers) => {
      if (!mountedRef.current) return false
      setMessages((prev) =>
        patchUnfinishedAnswer(prev, userText, (m) => ({
          ...m,
          content: cleanContent,
          incomplete: false,
          noCreditUsed: false,
        }))
      )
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
      // 복원 답안도 정상 경로와 동일하게 past-chats 사이드바에 저장. chatSessionId 는
      // completeTurn 에서 서버 헤더로 이미 맞춰져 있다(존재 보장 행과 동일 id).
      saveExchange({
        sessionId: chatSessionId,
        userMessage: userText,
        assistantMessage: cleanContent,
      })
      setError(null)
    },
    // 마운트 복원 — 마지막이 미완성(또는 빈) assistant 일 때만 살린다.
    isRecoverableLastMessage: (last) =>
      last.role === 'assistant' && (!!last.incomplete || !last.content),
    // "다시 시도"는 잘린 쌍을 뺀 히스토리를 historyOverride 로 명시.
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
