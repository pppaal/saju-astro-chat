/**
 * Claude streaming → SSE Response 헬퍼.
 * Python backend `/ask-stream` 대체용.
 *
 * 사용처: counselor chat-stream, 다른 streaming endpoint.
 */

import { callClaudeStream, type CallClaudeOptions } from '@/lib/llm/claude'
import {
  streamClaudeWithContinuation,
  type TruncationCause,
} from '@/lib/llm/claudeWithContinuation'

/** 답이 끝까지 가지 못한 까닭 — time 은 라우트가 준 deadlineAt 에 닿아 우리가 멈춘 것. */
export type AnswerCut = TruncationCause | 'time'

/**
 * onComplete / onFailure 가 돌려주면 마지막(done) 프레임에 실린다. 돌려주지 않으면
 * 프레임은 기본값 그대로다.
 */
export interface FinalFrame {
  /** 답 뒤에 붙는 마지막 글 조각. */
  content?: string
  /** 답이 끝나지 못했는가 — 주면 기본 판단을 대신한다. */
  incomplete?: boolean
  /** 이 답에 크레딧이 들지 않았음이 확인됐다. */
  noCreditUsed?: boolean
}
type HookResult = void | FinalFrame | Promise<void | FinalFrame>

export interface ClaudeSSEOptions extends CallClaudeOptions {
  additionalHeaders?: Record<string, string>
  /** 각 토큰을 받기 전 transform (마스킹 등) */
  transform?: (text: string) => string
  /** 전체 텍스트가 끝났을 때 finalize block */
  finalize?: (fullText: string) => string | null | Promise<string | null>
  /**
   * 스트림이 콘텐츠를 전혀 내보내지 못했을 때 (즉시 에러 또는 빈 완료)
   * 정확히 한 번 호출. 스트림 시작 전 차감한 크레딧을 환불하는 데 사용.
   * 여기서 던진 예외는 무시한다 (환불 실패가 스트림을 깨지 않도록).
   */
  onFailure?: () => HookResult
  /**
   * 스트림이 자연 종료(전체 생성 완료)됐을 때 서버측에서 1회 호출 — 클라이언트
   * 연결 여부와 무관. fullText 를 세션/캐시에 영속화해 "사용자가 다른 앱 갔다
   * 와도 완성된 답이 남아 있게" 하는 데 쓴다. 던진 예외는 무시.
   */
  // meta.incomplete=true 면 자연 종료가 아니라 업스트림 에러/타임아웃으로 *도중에
  // 끊긴* 부분 답이다. 호출자는 이를 '미완'으로 표시(끊김 마커 등)해, 잘린 답이
  // 완성본처럼 영속·복원되어 사용자가 과금된 채 잘린 줄 모르는 것을 막아야 한다.
  // meta.cause 는 그 까닭(길이 한도 · 서비스가 멈춤 · 끊김 · 시간 한도).
  // 마지막 프레임을 보내기 전에 기다리므로, 여기서 끝낸 환불은 프레임이 닿을 때 이미 끝나 있다.
  onComplete?: (fullText: string, meta?: { incomplete?: boolean; cause?: AnswerCut }) => HookResult
  /**
   * true 면 클라이언트 연결이 끊겨도(탭 백그라운드/닫기) 업스트림 생성을
   * 중단하지 않고 끝까지 진행한 뒤 onComplete 로 영속화한다 (ChatGPT 식).
   * 이때 연결 끊김은 "실패"가 아니므로 onFailure(환불)도 부르지 않는다.
   * 기본 false — 기존처럼 끊기면 즉시 중단 + (빈 응답이면) 환불.
   */
  keepGeneratingOnDisconnect?: boolean
  /**
   * true 면 max_tokens 도달 시 자동 이어쓰기 (claudeWithContinuation).
   * 궁합·운명·타로 같이 답이 길어질 수 있는 라우트에서 사용.
   * 기본 false — 기존 동작 유지.
   */
  enableContinuation?: boolean
  /** Continuation 최대 횟수 (enableContinuation=true 일 때만 의미). 기본 2. */
  maxContinuations?: number
  /** Continuation 누적 출력 절대 cap (chars). 기본 24000 (~12k tokens). */
  maxTotalOutputChars?: number
  /** 끝난 까닭 없이 닫힌 스트림을 끊긴 답으로 본다 (enableContinuation=true 일 때만). */
  requireStopReason?: boolean
  /**
   * 이 시각(epoch ms)에 생성을 멈춘다 — 함수 실행 한도에 걸려 뒷정리(저장·환불) 없이 죽기
   * 전에 스스로 끝내기 위한 것. 그때까지 온 글은 cause 'time' 으로 onComplete 에 간다.
   */
  deadlineAt?: number
  /**
   * true 면 글을 모아 두었다가 답이 끝까지 갔을 때 한 번에 보낸다. 끝까지 가지 못한 답은 글 없이
   * error 'empty_response' 로 끝난다. 그동안 heartbeat 는 그대로 흐른다.
   */
  holdUntilWhole?: boolean
  /**
   * 라우트의 `req.signal` 을 넘기면 클라이언트 연결이 끊겼을 때 (탭 닫기,
   * 컴포넌트 unmount, 사용자 abort) 업스트림 Anthropic fetch 도 같이 abort
   * 해서 출력 토큰 비용이 끝까지 청구되는 걸 막는다. 빠뜨리면 SSE Response
   * 는 framework 가 끊어도 inner reader 는 끝까지 토큰을 읽어들임 (실제로
   * 청구 발생).
   */
  abortSignal?: AbortSignal
}

/**
 * Claude streaming을 SSE Response로 wrap. Frontend가 fetch로 받아 처리.
 *
 * SSE format: `data: {"content":"...","done":false}\n\n`
 */
export async function streamClaudeAsSSE(opts: ClaudeSSEOptions): Promise<Response> {
  const {
    additionalHeaders = {},
    transform,
    finalize,
    onFailure,
    onComplete,
    keepGeneratingOnDisconnect,
    enableContinuation,
    maxContinuations,
    maxTotalOutputChars,
    requireStopReason,
    deadlineAt,
    holdUntilWhole,
    abortSignal,
    ...claudeOpts
  } = opts

  // Pipeline controller: aborted by EITHER the route's request signal (client
  // disconnect) OR our own SSE stream cancel() below (framework dropped the
  // outgoing Response). Either source means "user is gone, stop burning
  // Anthropic tokens." Pass this signal down to callClaudeStream so the
  // upstream fetch dies with us.
  const pipelineAbort = new AbortController()
  // keepGeneratingOnDisconnect 모드에선 클라 연결 끊김(req.signal)으로 업스트림을
  // 중단하지 않는다 — 끝까지 생성해 onComplete 로 저장해야 하므로.
  if (abortSignal && !keepGeneratingOnDisconnect) {
    if (abortSignal.aborted) {
      pipelineAbort.abort()
    } else {
      abortSignal.addEventListener('abort', () => pipelineAbort.abort(), { once: true })
    }
  }

  // 시간 한도 — 닿으면 업스트림을 끊는다. 그때까지 온 글은 아래 정상 경로가 정리한다.
  let deadlineHit = false
  const deadlineTimer =
    deadlineAt === undefined
      ? null
      : setTimeout(
          () => {
            deadlineHit = true
            pipelineAbort.abort()
          },
          Math.max(0, deadlineAt - Date.now())
        )
  const clearDeadline = () => {
    if (deadlineTimer) clearTimeout(deadlineTimer)
  }

  // 답이 *잘린 채* 끝난 까닭(끝까지 갔으면 null). wrapper 가 close 직전에
  // onTruncated 로 알려준다. 잘린 답은 자연 종료처럼 onComplete 되면 안 되고
  // (완성본인 척 영속·복원), incomplete 로 표시해야 한다.
  let truncated: TruncationCause | null = null

  // enableContinuation=true 면 wrapper 경유 — max_tokens 자동 이어쓰기.
  let tokenStream: ReadableStream<string>
  try {
    tokenStream = enableContinuation
      ? await streamClaudeWithContinuation({
          ...claudeOpts,
          maxContinuations,
          maxTotalOutputChars,
          requireStopReason,
          abortSignal: pipelineAbort.signal,
          onTruncated: (cause) => {
            truncated = cause
          },
        })
      : await callClaudeStream({ ...claudeOpts, abortSignal: pipelineAbort.signal })
  } catch (err) {
    clearDeadline()
    throw err
  }
  const reader = tokenStream.getReader()

  const encoder = new TextEncoder()
  let fullText = ''
  // 클라이언트 연결이 끊겼는지 (cancel() 또는 enqueue 실패로 감지). keep 모드면
  // 이게 true 여도 생성은 계속하고, 화면 전송(enqueue)만 건너뛴다.
  let clientGone = false

  // Invoke the refund/cleanup hook at most once. A thrown hook must never
  // break the stream, so swallow its errors here.
  let failureHandled = false
  const handleFailure = async (): Promise<FinalFrame> => {
    if (failureHandled || !onFailure) return {}
    failureHandled = true
    try {
      return (await onFailure()) ?? {}
    } catch {
      /* never break the stream on refund error */
      return {}
    }
  }
  // 저장 훅 — 던진 예외는 스트림을 깨지 않는다. 자연 종료는 인자 1개(기존 계약 유지),
  // 잘린 종료만 incomplete 와 까닭을 싣는다.
  const handleComplete = async (cause: AnswerCut | null): Promise<FinalFrame> => {
    if (!onComplete) return {}
    try {
      const frame = cause
        ? await onComplete(fullText, { incomplete: true, cause })
        : await onComplete(fullText)
      return frame ?? {}
    } catch {
      return {}
    }
  }

  // SSE heartbeat — Claude 가 토큰 사이 수 초씩 멈추거나 thinking 으로 idle
  // 해질 때, 중간 경로(모바일 NAT / Vercel edge / 사용자 ISP) 가 "연결 죽음"으로
  // 판단해 끊는 케이스 차단. 10초마다 SSE comment line(`:`-prefix)을 흘려
  // 보낸다. comment 는 클라이언트의 SSE 파서에서 자동 무시되므로 누적 텍스트에
  // 안 섞임. 실제 chunk 가 오는 동안엔 heartbeat 가 함께 흘러도 무해.
  const HEARTBEAT_INTERVAL_MS = 10_000

  const sseStream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let heartbeatTimer: ReturnType<typeof setInterval> | null = null
      let streamClosed = false
      const startHeartbeat = () => {
        if (heartbeatTimer) return
        heartbeatTimer = setInterval(() => {
          if (streamClosed) return
          try {
            controller.enqueue(encoder.encode(`: hb ${Date.now()}\n\n`))
          } catch {
            // controller already closed by error path — stop pinging.
            if (heartbeatTimer) {
              clearInterval(heartbeatTimer)
              heartbeatTimer = null
            }
          }
        }, HEARTBEAT_INTERVAL_MS)
      }
      const stopHeartbeat = () => {
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer)
          heartbeatTimer = null
        }
      }

      // 클라가 사라졌을 때(keep 모드) 화면 전송은 건너뛰되 생성은 계속하기 위한
      // 안전 enqueue. enqueue 실패 = 연결 끊김 → clientGone 표시.
      const safeEnqueue = (line: string): void => {
        if (clientGone) return
        try {
          controller.enqueue(encoder.encode(line))
        } catch {
          clientGone = true
          if (!keepGeneratingOnDisconnect) throw new Error('client disconnected')
        }
      }

      startHeartbeat()
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          const chunk = transform ? transform(value) : value
          fullText += chunk
          if (holdUntilWhole) continue
          safeEnqueue(`data: ${JSON.stringify({ content: chunk, done: false })}\n\n`)
        }
        clearDeadline()

        // 전체 생성 완료 → 서버측 영속화(클라 연결 여부와 무관). keep 모드에서
        // 사용자가 다른 앱 갔다 와도 완성된 답을 되살릴 수 있게 한다. 단, 이어쓰기
        // 소진/cap 으로 *잘린* 답은 incomplete 로 표시해 완성본처럼 복원·과금되어
        // 사용자가 잘린 줄 모르는 것을 막는다.
        // 환불 여부를 *영속화 전에* 결정해 둘을 상호배타로 만든다: 환불된 턴은
        // usable/replayable 결과를 영속화하면 안 되고(공짜 결과·환불된 유료 기록),
        // 영속화된 턴은 환불되면 안 된다. 비 keep 경로에서 클라 abort 가 upstream
        // 의 *깨끗한* close 와 겹치면 자연 종료 블록으로 들어오는데, 이전 코드는
        // persist 와 refund 를 둘 다 실행해 이 이중결과가 났다. 아래 catch 경로의
        // if/else 와 동일한 배타 구조로 맞춘다.
        // keep 모드에선 연결 끊김(clientGone)은 끝까지 생성·저장하므로 환불 사유가
        // 아니다 — shouldRefund 는 빈 응답일 때만 true(기존 동작 유지).
        const cause: AnswerCut | null = deadlineHit && truncated === 'broken' ? 'time' : truncated
        const shouldRefund =
          fullText.trim() === '' ||
          (!keepGeneratingOnDisconnect && !deadlineHit && pipelineAbort.signal.aborted)
        const frame = shouldRefund ? await handleFailure() : await handleComplete(cause)

        let finalChunk: string | null = null
        if (finalize) {
          try {
            finalChunk = await finalize(fullText)
          } catch {
            finalChunk = null
          }
        }
        // 빈 완료(토큰 0 — 위에서 이미 환불)는 에러 프레임과 같은 모양으로 알려, 클라가 빈
        // 답 말풍선을 남기지 않고 실패 상태를 보이게 한다(H2). 환불 판단은 위 그대로다.
        const incomplete = frame.incomplete ?? cause !== null
        const heldBack = holdUntilWhole === true && incomplete
        const producedNothing = heldBack || (fullText.trim() === '' && !finalChunk)
        if (holdUntilWhole && !producedNothing) {
          safeEnqueue(`data: ${JSON.stringify({ content: fullText, done: false })}\n\n`)
        }
        safeEnqueue(
          `data: ${JSON.stringify({
            content: heldBack ? '' : `${finalChunk || ''}${frame.content ?? ''}`,
            done: true,
            ...(incomplete && !heldBack ? { incomplete: true } : {}),
            ...(frame.noCreditUsed ? { noCreditUsed: true } : {}),
            ...(producedNothing ? { error: 'empty_response' } : {}),
          })}\n\n`
        )
        stopHeartbeat()
        streamClosed = true
        try {
          controller.close()
        } catch {
          /* cancel() 로 이미 닫혔을 수 있음 */
        }
      } catch (err) {
        // 여기 도달 = 업스트림 에러(또는 비 keep 모드의 연결 끊김). 한 글자도 못 보냈거나
        // 사용자가 떠난 것(비 keep)이면 onFailure, 글이 일부 나갔으면 onComplete 가 까닭과
        // 함께 받는다 — 그 답의 값을 어떻게 할지는 호출한 라우트가 정한다.
        const nothingCame = fullText.trim() === ''
        const shouldRefund =
          nothingCame ||
          (!keepGeneratingOnDisconnect && !deadlineHit && pipelineAbort.signal.aborted)
        const frame = shouldRefund
          ? await handleFailure()
          : await handleComplete(deadlineHit ? 'time' : 'broken')
        const heldBack = holdUntilWhole === true && !nothingCame && frame.incomplete !== false
        if (holdUntilWhole && !nothingCame && !heldBack) {
          safeEnqueue(`data: ${JSON.stringify({ content: fullText, done: false })}\n\n`)
        }
        try {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                content: heldBack ? '' : (frame.content ?? ''),
                done: true,
                ...(!heldBack && (frame.incomplete ?? !nothingCame) ? { incomplete: true } : {}),
                ...(frame.noCreditUsed ? { noCreditUsed: true } : {}),
                error: heldBack
                  ? 'empty_response'
                  : err instanceof Error
                    ? err.message
                    : String(err),
              })}\n\n`
            )
          )
        } catch {
          /* client gone */
        }
        stopHeartbeat()
        streamClosed = true
        try {
          controller.close()
        } catch {
          /* already closed */
        }
      } finally {
        clearDeadline()
      }
    },
    // 프레임워크가 outgoing Response 가 버려질 때(클라 disconnect/abort) 호출.
    cancel() {
      if (keepGeneratingOnDisconnect) {
        // 연결만 끊김 — 생성은 끝까지 계속(onComplete 로 저장)한다. pipeline
        // abort/환불 안 함. start() 루프가 enqueue 실패를 잡고 계속 읽는다.
        clientGone = true
        return
      }
      // 기존: 끊기면 업스트림 중단 + (빈 응답이면) 환불해 출력 토큰 낭비 차단.
      void handleFailure()
      pipelineAbort.abort()
      try {
        void reader.cancel()
      } catch {
        /* reader may already be done; ignore */
      }
    },
  })

  return new Response(sseStream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      ...additionalHeaders,
    },
  })
}
