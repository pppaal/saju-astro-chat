/**
 * 무료 허브(/free)가 보여주는 무료 도구들의 경로 — 어드민 무료 퍼널이 '무료 도구
 * 사용'을 셀 때 같은 목록을 쓴다. 허브 카드(src/app/free/page.tsx FREE_TOOLS)와
 * 순서·구성이 같아야 하며, tests/lib/free/freeToolPaths.test.ts 가 대조한다.
 *
 * 각 경로는 하위 경로도 같은 도구로 센다(예: /compatibility/zodiac/rat-ox,
 * /tarot/cards/the-fool, /fortune/tiger).
 */
export const FREE_TOOL_PATHS = [
  '/destiny',
  '/tarot/daily',
  '/compatibility/free',
  '/integrated-report',
  '/calendar',
  '/2027',
  '/fortune',
  '/compatibility/zodiac',
  '/tarot/cards',
] as const

/**
 * 도구 경로에 묶지 않고 따로 보여 주는 하위 경로(성장 계획 #3) — 어드민 '경로별 방문'에서
 * 달력 예시 달과 출생 쿼리 결과 화면(방문 비콘의 가상 경로, analytics/resultView)을 랜딩과 나눠 본다.
 * '무료 도구 사용' 집계(하위 경로 포함)에는 그대로 들어간다.
 */
export const FREE_TOOL_DETAIL_PATHS = [
  '/calendar/preview',
  '/calendar/result',
  '/2027/result',
  '/integrated-report/result',
  '/destiny/result',
] as const
