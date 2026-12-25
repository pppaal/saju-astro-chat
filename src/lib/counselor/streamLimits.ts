/**
 * 두 상담 라우트가 함께 쓰는 답의 길이와 시간.
 *
 * 긴 답은 비용 정책(llm-policy)의 상한을 그대로 요청한다. 짧은 답(COUNSELOR_FORM=sheet · rules)은 긴 답이 생기기
 * 전의 값이다.
 *
 * 함수는 maxDuration(300초)에 플랫폼이 죽이고, 그러면 답은 어디에도 남지 않는다. 그래서 요청이 시작된 때부터 285초가
 * 되면 스스로 멈춘다: 거기까지의 글이 '도중에 끊긴 답'으로 저장되고 화면에도 그렇게 보인다. 남은 15초는 저장하고
 * 닫는 몫이다.
 */
import { isLong, type CounselorForm } from '@/lib/config/counselorForm'
import { resolveLlmPolicy } from '@/lib/config/llm-policy'

/** 요청 시작부터 이만큼 지나면 답을 멈춘다. 라우트의 maxDuration 보다 짧아야 한다. */
export const SOFT_STOP_MS = 285_000

const SHORT = { maxTokens: 10_000, maxContinuations: 2, maxTotalOutputChars: 24_000 }

export function counselorStreamLimits(
  feature: 'counselor.realtime' | 'compatibility.counselor',
  form: CounselorForm,
  startedAt: number
) {
  const { maxOutputTokens, maxContinuations, maxTotalOutputChars } = resolveLlmPolicy(feature)
  return {
    ...(isLong(form)
      ? { maxTokens: maxOutputTokens, maxContinuations, maxTotalOutputChars }
      : SHORT),
    deadlineAt: startedAt + SOFT_STOP_MS,
  }
}
