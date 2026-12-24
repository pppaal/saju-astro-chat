/**
 * Claude streaming + auto-continuation wrapper.
 *
 * Anthropic API 는 `max_tokens` 도달 시 stop_reason='max_tokens' 로 응답 종료.
 * 그대로 두면 답이 문장 중간에 잘림 — 사용자한테 "왜 끊기냐" 피드백.
 *
 * 이 wrapper:
 *   1. callClaudeStream 호출 → 토큰 stream 시작
 *   2. stream 끝났을 때 stop_reason === 'max_tokens' 면
 *   3. 누적 텍스트를 prefillAssistant 로 넘기고 같은 옵션으로 다시 호출
 *      → LLM 이 partial 이어서 작성 (Anthropic prefill 패턴, preamble 없음)
 *      prefill 을 거부하는 모델(Sonnet 4.6)은 claude.ts 가 user 턴 이어쓰기로 바꿔
 *      보내고, 여기서 새 회차 앞부분을 모아 joinContinuationSeam 으로 겹침을 잘라 잇는다.
 *   4. 새 토큰들을 같은 stream 에 enqueue → 사용자한테는 *하나의 답변* 으로 보임
 *   5. 또 잘리면 반복 (maxContinuations 까지)
 *
 * 안전장치:
 *   - maxContinuations: 무한 루프 방지 (기본 2 회)
 *   - maxTotalOutputChars: 누적 텍스트 absolute cap (기본 24,000자 ≈ 12k tokens)
 *   - 한 회차라도 throw 발생 시 partial 까지 보내고 종료 (현재 동작 보장)
 *   - 콜백 error 는 swallow (stream 안 깨지게)
 *
 * 사용:
 *   const stream = await streamClaudeWithContinuation({ ...옵션 })
 *   // ReadableStream<string> — callClaudeStream 과 동일 interface.
 */

import { callClaudeStream, type CallClaudeOptions } from '@/lib/llm/claude'
import { logger } from '@/lib/logger'
import { modelSupportsPrefill, resolveLlmPolicy } from '@/lib/config/llm-policy'
import { joinContinuationSeam, SEAM_HOLD_CHARS } from '@/lib/llm/continuationSeam'

/**
 * 답이 끝까지 가지 못한 까닭.
 *  - length: 길이 한도(이어쓰기 소진 또는 누적 글자 cap)까지 다 썼다.
 *  - refused: 서비스가 답을 도중에 멈췄다(stop_reason 'refusal').
 *  - broken: 오류·중단으로 끊겼다.
 */
export type TruncationCause = 'length' | 'refused' | 'broken'

export interface ContinuationOptions extends CallClaudeOptions {
  /** 최대 자동 이어쓰기 횟수 (기본 2 — 즉 총 최대 3 회차). */
  maxContinuations?: number
  /** 누적 출력 절대 cap (chars). 비용 폭주 방지. 기본 24000 (~12k tokens). */
  maxTotalOutputChars?: number
  /**
   * 최종 출력이 *잘린 채* 종료됐을 때(이어쓰기 소진으로 stop_reason 이 여전히
   * max_tokens, 또는 maxTotalOutputChars cap 도달, 또는 이어쓰기 중 에러/abort)
   * 스트림 close 직전에 정확히 한 번 호출. 자연 종료(end_turn/stop_sequence)면
   * 호출되지 않는다. 소비자(claudeSSE)가 이 신호로 "완성본인 척 영속·과금"되는
   * 잘린 답을 미완으로 표시하는 데 쓴다. 던진 예외는 swallow(스트림 보호).
   */
  onTruncated?: (cause: TruncationCause) => void
  /**
   * true 면 끝난 까닭(stop_reason)을 알리지 않고 닫힌 스트림도 끊긴 답(broken)으로 본다.
   * 기본 false — 까닭 없이 닫히면 자연 종료로 본다.
   */
  requireStopReason?: boolean
}

export async function streamClaudeWithContinuation(
  opts: ContinuationOptions
): Promise<ReadableStream<string>> {
  const {
    maxContinuations: explicitMaxContinuations,
    maxTotalOutputChars: explicitMaxTotalOutputChars,
    label = 'claude-stream',
    abortSignal,
    onTruncated,
    requireStopReason = false,
    ...baseOpts
  } = opts

  // 이어쓰기 횟수·누적 cap 도 비용 정책(SSOT)이 기본값을 정한다. 명시값이 있으면
  // 우선(호환), 없으면 feature 의 정책. feature 미지정이면 기본 정책(2회/24000자).
  const policy = resolveLlmPolicy(baseOpts.feature)
  const maxContinuations = explicitMaxContinuations ?? policy.maxContinuations
  const maxTotalOutputChars = explicitMaxTotalOutputChars ?? policy.maxTotalOutputChars
  // prefill 을 거부하는 모델(Sonnet 4.6)은 이어쓰기가 "잘린 답 + 이어 쓰라는 user 턴"
  // 으로 가서 새 답이 직전 끝 몇 단어를 겹쳐 쓰며 시작한다 → 회차 앞부분을 모았다가
  // joinContinuationSeam 으로 겹침을 잘라 한 답으로 잇는다. (모델 결정은 callClaudeStream 과 동일)
  const stitchSeams = !modelSupportsPrefill(baseOpts.model ?? policy.model)

  return new ReadableStream<string>({
    async start(controller) {
      let accumulated = ''
      let attempt = 0
      let lastStopReason: string | null = null
      // 답이 끝까지 가지 못한 까닭. 자연 종료(end_turn/stop_sequence)를 확인하면 null.
      let cut: TruncationCause | null = 'broken'
      let truncationNotified = false
      const notifyTruncated = (cause: TruncationCause) => {
        if (truncationNotified) return
        truncationNotified = true
        try {
          onTruncated?.(cause)
        } catch {
          /* 콜백 에러가 스트림을 깨지 않게 */
        }
      }

      while (attempt <= maxContinuations) {
        // Client already gave up — don't start the next round; we'd just be
        // burning Anthropic output tokens for nobody. Same check repeats at
        // every loop entry because abort can land between rounds too.
        if (abortSignal?.aborted) {
          logger.info(`[${label}] aborted by caller — stopping continuation loop`, {
            attempts: attempt,
            accumulatedChars: accumulated.length,
          })
          break
        }
        let stopReason: string | null = null

        // 1차: 원래 옵션 그대로. 2차+: prefillAssistant = 지금까지 누적 텍스트.
        // ★ Anthropic API 제약: prefill assistant content 는 trailing
        //   whitespace 금지 (위반 시 "Assistant content cannot end with
        //   trailing whitespace" 에러). max_tokens 잘림이 token 경계에서
        //   일어나면 마지막 chunk 가 \n / space 로 끝나는 케이스 빈번 →
        //   반드시 trim. trim 후 빈 string 이면 prefill 의미 없음 → undefined.
        let prefill: string | undefined
        if (attempt > 0) {
          const trimmed = accumulated.replace(/\s+$/, '')
          prefill = trimmed.length > 0 ? trimmed : undefined
        }
        const callOpts: CallClaudeOptions = {
          ...baseOpts,
          label: attempt === 0 ? label : `${label}:cont${attempt}`,
          prefillAssistant: prefill,
          abortSignal,
          onStreamComplete: (info) => {
            stopReason = info.stopReason
          },
        }

        let inner: ReadableStream<string>
        try {
          inner = await callClaudeStream(callOpts)
        } catch (err) {
          // 호출 자체 실패 — 1차면 그대로 throw, 2차+면 partial 까지 살림.
          if (attempt === 0) {
            controller.error(err)
            return
          }
          logger.warn(`[${label}] continuation ${attempt} 호출 실패, partial 까지 종료`, {
            err: err instanceof Error ? err.message : String(err),
            accumulatedChars: accumulated.length,
          })
          break
        }

        const reader = inner.getReader()
        // 이어쓰기 회차(user 턴 방식)의 앞부분 버퍼. null 이면 바로 흘려보낸다.
        let seamHead: string | null = attempt > 0 && stitchSeams ? '' : null
        // 텍스트를 누적·전송하고 absolute cap 에 닿았는지 돌려준다.
        const emit = (text: string): boolean => {
          if (!text) return false
          accumulated += text
          controller.enqueue(text)
          return accumulated.length >= maxTotalOutputChars
        }
        // 모아 둔 앞부분을 이음매 보정 후 내보낸다.
        const flushSeam = (): boolean => {
          if (seamHead === null) return false
          const head = seamHead
          seamHead = null
          return emit(joinContinuationSeam(accumulated, head))
        }
        const stopAtCap = async () => {
          logger.warn(`[${label}] maxTotalOutputChars 도달 ${maxTotalOutputChars}자 — 종료`)
          // await 해야 업스트림 Anthropic fetch 취소가 close 전에 전파된다
          // (미-await 면 함수가 먼저 반환돼 abort 가 한 박자 늦었다).
          await reader.cancel().catch(() => {})
          // cap 도달 = 길이 한도에서 잘린 종료.
          notifyTruncated('length')
          controller.close()
        }
        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            if (seamHead !== null) {
              seamHead += value
              if (seamHead.length < SEAM_HOLD_CHARS) continue
              if (flushSeam()) {
                await stopAtCap()
                return
              }
              continue
            }
            // absolute cap 도달 — 무조건 종료.
            if (emit(value)) {
              await stopAtCap()
              return
            }
          }
          // 회차가 SEAM_HOLD_CHARS 보다 짧게 끝났으면 남은 앞부분을 여기서 내보낸다.
          if (flushSeam()) {
            await stopAtCap()
            return
          }
        } catch (err) {
          // 스트림 중 에러 — partial 까지 살리고 종료. 모아 둔 앞부분도 살린다.
          if (attempt === 0 && accumulated.length === 0) {
            controller.error(err)
            return
          }
          if (flushSeam()) {
            await stopAtCap()
            return
          }
          logger.warn(`[${label}] continuation stream err — partial 종료`, {
            err: err instanceof Error ? err.message : String(err),
          })
          break
        }

        lastStopReason = stopReason

        // 이어쓰기 결정: max_tokens 일 때만, 그리고 절대 cap 미만일 때.
        if (
          stopReason === 'max_tokens' &&
          attempt < maxContinuations &&
          accumulated.length < maxTotalOutputChars
        ) {
          attempt++
          logger.info(`[${label}] max_tokens hit — continuation ${attempt} 시작`, {
            accumulatedChars: accumulated.length,
          })
          continue
        }
        // 여기 도달 = 이어쓰기 안 함. end_turn/stop_sequence 면 자연 종료, max_tokens 면
        // 이어쓰기 소진으로 잘린 종료. refusal(분류기·모델 거절)도 잘린 종료다 — 거절 전에 나간
        // 부분 답(또는 이어쓰기 회차의 거절로 멈춘 답)을 완성본으로 저장·재생하지 않도록
        // incomplete 로 신호한다(빈 출력 거절은 claudeSSE 의 기존 빈 응답 환불 경로 그대로).
        if (stopReason === 'max_tokens') cut = 'length'
        else if (stopReason === 'refusal') cut = 'refused'
        else cut = stopReason === null && requireStopReason ? 'broken' : null
        if (stopReason === 'refusal')
          logger.warn(`[${label}] refusal stop — partial answer marked incomplete`, {
            attempt,
            accumulatedChars: accumulated.length,
          })
        break
      }

      // 자연 종료가 아니면(이어쓰기 소진/거절/에러/abort) 잘린 것 → 까닭과 함께 신호.
      if (cut) notifyTruncated(cut)

      logger.info(`[${label}] 종료`, {
        attempts: attempt + 1,
        totalChars: accumulated.length,
        finalStopReason: lastStopReason,
        truncated: cut !== null,
        ...(cut ? { cut } : {}),
      })
      controller.close()
    },
  })
}
