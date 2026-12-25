// 상담사(counselor·compatibility-counselor) SSE 라우트가 공유하는 replay 캐시
// 스캐폴딩. 두 라우트가 각자 복붙해 두던 것을 단일 진실원천으로 모은다 —
// 같은 로직이 여러 곳에 흩어지면 한쪽만 고쳐져 드리프트(재발 버그)가 난다.
//
// replay 캐시란: 새로고침·뒤로가기·다른 탭 등으로 같은 user turn 이 재진입할 때
// 크레딧을 다시 차감하거나 Claude 를 다시 호출하지 않고, 저장해 둔 원본 답변을
// 그대로 단발 재생하는 것. 차감 멱등 claim TTL(6h)과 창을 맞춘다.
//
// 도중에 끊긴 답은 재생하지 않는다: 같은 질문이 다시 오면 라우트가 새로 쓰고, 선점이 남아 있으니 크레딧은
// 다시 들지 않는다. 거기까지의 글은 돌아온 사람을 위해 '끊긴 답'이라는 표시와 함께만 남는다.

import { cacheSet } from '@/lib/cache/redis-cache'

/**
 * 완성 답변 텍스트를 counselor SSE 형식(content 청크 1개 + done)으로 단발
 * 재생하는 헬퍼 — replay 캐시 히트 시 Claude 호출 없이 저장본을 그대로
 * 흘려보낸다. streamClaudeAsSSE 가 emit 하는 `{content,done}` 스키마와 동일.
 */
export function streamCachedAnswer(text: string, extraHeaders?: Record<string, string>): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(
        encoder.encode(`data: ${JSON.stringify({ content: text, done: false })}\n\n`)
      )
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content: '', done: true })}\n\n`))
      controller.close()
    },
  })
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      ...(extraHeaders || {}),
    },
  })
}

// replay 캐시 TTL — 차감 멱등 claim TTL(6h)과 맞춰, replay 가 유효한 창 동안은
// 항상 캐시된 원본 답변을 돌려줄 수 있게 한다.
export const REPLAY_RESULT_TTL_SEC = 6 * 60 * 60

/**
 * `<namespace>:turn-result:<userId>:<turnId>` / `<namespace>:replay-result:<scopedIdemKey>`
 * 키 빌더 쌍을 만든다. 라우트별 namespace(`counselor`·`compat`)만 다르고 형식은
 * 동일하다. 키 문자열 포맷은 기존과 바이트 단위로 같게 유지한다(기존 캐시 호환).
 */
export function makeReplayCacheKeys(namespace: string) {
  return {
    turnResultKey: (userId: string, turnId: string) =>
      `${namespace}:turn-result:${userId}:${turnId}`,
    replayResultKey: (scopedIdemKey: string) => `${namespace}:replay-result:${scopedIdemKey}`,
    /** 값을 치렀지만 답이 끊긴 질문이라는 표시 — 잔액 확인이 이 질문을 돌려보내지 않게 한다. */
    cutOffKey: (scopedIdemKey: string) => `${namespace}:cut-off:${scopedIdemKey}`,
  }
}

/** 도중에 끊긴 답. 온전한 답은 글 그대로(문자열) 저장한다. */
interface CutOffAnswer {
  content: string
  incomplete: true
}

/** 답이 끊겼는지. 이어 물을 질문 목록(||FOLLOWUP||)만 잘렸으면 답은 온전하다 — 화면도 같은 표시로 안다. */
export const isCutOff = (text: string, meta?: { incomplete?: boolean }): boolean =>
  !!meta?.incomplete && !text.includes('||FOLLOWUP||')

/**
 * 다 쓴 답(또는 끊긴 답)을 남긴다. 저장에 실패해도 던지지 않는다 — 복원과 재생이 안 될 뿐, 답은 이미 나갔다.
 */
export async function keepAnswer(answer: {
  text: string
  cutOff?: boolean
  /** 끊겼다 돌아온 사람이 찾아가는 키. 없으면 남기지 않는다. */
  turnKey: string | null
  turnTtlSec: number
  /** 같은 질문이 다시 왔을 때 재생할 키. 끊긴 답은 여기 남기지 않는다. */
  replayKey?: string | null
  /** 끊긴 답이면 이 키에 표시를 남긴다. */
  cutOffKey?: string | null
}): Promise<void> {
  const { text, cutOff = false, turnKey, turnTtlSec, replayKey, cutOffKey } = answer
  const kept: string | CutOffAnswer = cutOff ? { content: text, incomplete: true } : text
  try {
    if (turnKey) await cacheSet(turnKey, kept, turnTtlSec)
  } catch {
    /* 복원이 안 될 뿐이다 */
  }
  try {
    if (replayKey && !cutOff) await cacheSet(replayKey, text, REPLAY_RESULT_TTL_SEC)
    if (cutOffKey && cutOff) await cacheSet(cutOffKey, true, REPLAY_RESULT_TTL_SEC)
  } catch {
    /* 재생 대신 새로 쓴다 */
  }
}

/** 돌아온 사람에게 줄 것 — result 엔드포인트의 답. 끊긴 답이면 그렇다고 함께 알린다. */
export function keptAnswer(
  kept: unknown
): { ready: true; content: string; incomplete?: true } | { ready: false } {
  if (typeof kept === 'string' && kept.length > 0) return { ready: true, content: kept }
  const { content, incomplete } = (kept ?? {}) as Partial<CutOffAnswer>
  if (typeof content === 'string' && content.length > 0 && incomplete) {
    return { ready: true, content, incomplete: true }
  }
  return { ready: false }
}

/**
 * 저장된 대화에 남는 글. 화면이 답을 받지 못한 채 닫혔으면 이 글이 대화에 남으니, 끊긴 답이면 그 사실을 적는다.
 */
export const savedText = (text: string, cutOff: boolean, lang: 'ko' | 'en'): string =>
  cutOff
    ? `${text}\n\n${lang === 'ko' ? '답이 중간에 끊겼어요.' : 'This answer stopped early.'}`
    : text
