// src/lib/counselor/draftParam.ts
//
// 운명 상담사 입력창 '미리 채우기' 파라미터 — `/destiny-counselor?draft=...`.
//
// `?q=` / `?initialQuestion=` 는 도착하자마자 자동 전송된다(크레딧 1 차감). 무료 결과
// 화면의 '추천 첫 질문' 칩은 질문을 입력창에만 채우고 사용자가 직접 보내게 해야 하므로
// 별도 파라미터를 쓴다. 상담사 페이지는 마운트 때 한 번만 읽고 URL 에서 지운다.
// 클라이언트 번들 안전(순수 함수).

/** 쿼리 키. */
export const COUNSELOR_DRAFT_PARAM = 'draft'

/** 미리 채울 질문의 최대 길이 — 추천 질문은 짧다. 긴 값은 잘라 입력창을 넘치지 않게. */
export const COUNSELOR_DRAFT_MAX = 300

/**
 * 쿼리 값 → 입력창에 채울 문자열. 배열이면 첫 값, 공백만이면 ''. 제어 문자는 공백으로.
 */
export function readCounselorDraftParam(value: string | string[] | null | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== 'string') return ''
  const cleaned = raw.replace(/\p{Cc}+/gu, ' ').trim()
  return cleaned.slice(0, COUNSELOR_DRAFT_MAX).trim()
}

/**
 * 현재 쿼리에서 draft 만 뺀 상담사 경로. draft 가 없으면 null(교체 불필요).
 */
export function counselorPathWithoutDraft(
  pathname: string,
  search: URLSearchParams | string
): string | null {
  const params = new URLSearchParams(typeof search === 'string' ? search : search.toString())
  if (!params.has(COUNSELOR_DRAFT_PARAM)) return null
  params.delete(COUNSELOR_DRAFT_PARAM)
  const qs = params.toString()
  return qs ? `${pathname}?${qs}` : pathname
}
