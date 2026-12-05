/**
 * Upstash 전송 옵션 — 캐시(redis-cache)와 레이트리밋(redis-rate-limit)이 같이 쓴다.
 *
 * Upstash 기본 재시도는 5회 지수 백오프(실패 호출당 ~4초)다. Redis 가 느리거나
 * 닿지 않으면(장애 · 잘못된 URL) 그 대기가 렌더 경로의 캐시 호출마다 쌓여, 캘린더
 * 한 번 그리는 데 30~120초가 걸렸다(CI 가 .env.example 의 가짜 URL 로 재현).
 * 그래서 재시도는 1회, 요청마다 타임아웃을 둔다. 의존성 없는 순수 모듈 — edge 에서도
 * 안전하게 가져다 쓴다.
 */
export const REDIS_REQUEST_TIMEOUT_MS = 1500

export const UPSTASH_TRANSPORT_OPTIONS = {
  retry: { retries: 1, backoff: () => 100 },
  signal: () => AbortSignal.timeout(REDIS_REQUEST_TIMEOUT_MS),
}
