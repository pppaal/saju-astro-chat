/**
 * 출생 쿼리 결과 화면 — 방문 비콘이 "폼/랜딩"과 "내 결과"를 따로 세게 하는 가상 경로(성장 계획 #3).
 *
 * /calendar?date=… 와 /2027?date=… 는 같은 pathname 이라 예전 비콘은 폼(랜딩)과 결과를 한 줄로 셌다
 * (폼에서 보내면 router.replace 로 쿼리만 바뀌어 비콘이 다시 뜨지도 않았다). 결과 화면이면 경로 끝에
 * '/result' 를 단 가상 경로를 한 번 더 보낸다. 보내는 것은 이 고정 경로뿐 — 출생 값(쿼리)은 절대
 * 보내지 않는다(서버 sanitizePath 도 쿼리를 버린다).
 */

/** 결과 화면을 따로 세는 경로 → 가상 경로. */
export const RESULT_VIEW_PATHS: Readonly<Record<string, string>> = {
  '/calendar': '/calendar/result',
  '/2027': '/2027/result',
}

/** 어드민 무료 퍼널이 도구 경로에 묶지 않고 따로 보여 주는 경로(가상 결과 경로 + 예시 달). */
export const RESULT_VIEW_VIRTUAL_PATHS: readonly string[] = Object.values(RESULT_VIEW_PATHS)

/**
 * 지금 화면이 출생 쿼리 결과면 가상 경로, 아니면 null. 'date' 가 비어 있지 않을 때만 결과로 본다
 * (BirthGate · /2027 폼이 만드는 쿼리 — buildReportBirthQuery).
 */
export function resultViewPath(pathname: string | null | undefined, search: string): string | null {
  if (!pathname) return null
  const virtual = RESULT_VIEW_PATHS[pathname]
  if (!virtual) return null
  let date: string | null = null
  try {
    date = new URLSearchParams(search).get('date')
  } catch {
    return null
  }
  return date && date.trim() ? virtual : null
}
