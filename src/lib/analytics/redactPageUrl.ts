// src/lib/analytics/redactPageUrl.ts
//
// 외부 분석(GA)으로 보내는 페이지 URL 에서 개인 정보가 실리는 쿼리를 뺀다.
//
// 여러 화면이 사람 정보를 쿼리로 싣는다 — /destiny·/calendar·/integrated-report 의 출생
// override(?date=&time=&lat=&lng=&tz=&gender=&name=&place=), 운명 상담사 딥링크
// (buildCounselorHref: ?name=&birthDate=&birthTime=&city=&lat=&lon=&timeZone=), 궁합 상담사
// (?persons= — 두 사람의 이름·생년월일·출생시각·도시·좌표), 질문 자유 텍스트(?q= ?draft=
// ?question= ?initialQuestion=). GA 는 page_path/page_location 에 쿼리를 그대로 남기므로
// 이 키들만 지우고 나머지(utm_*·gclid 등 유입 출처, lang 등)는 남긴다 — 출처 귀속은 유지.
// 공유 링크(/r/<토큰>)는 주소가 곧 열쇠라 토큰도 지운다(linkKey.ts).
// 클라이언트 번들 안전(순수 함수).
import { withoutLinkKey } from './linkKey'

export const ANALYTICS_REDACTED_PARAMS = [
  // 사람·출생 정보
  'persons',
  'name',
  'date',
  'time',
  'tu',
  'birthDate',
  'birthTime',
  'birthTimeUnknown',
  'gender',
  'place',
  'city',
  'birthCity',
  'lat',
  'lng',
  'lon',
  'latitude',
  'longitude',
  'tz',
  'timeZone',
  'timezone',
  'email',
  // 궁합 초대 링크의 열쇠(?invite=) — 가진 사람은 초대한 사람의 이름을 보고 그 생일로 풀이를 연다
  'invite',
  // 질문 자유 텍스트
  'q',
  'draft',
  'question',
  'initialQuestion',
] as const

const REDACTED = new Set<string>(ANALYTICS_REDACTED_PARAMS)

/** 쿼리 문자열(앞의 '?' 유무 무관) → 개인 정보 키를 뺀 쿼리('?a=b' 또는 ''). */
export function redactAnalyticsSearch(search: string | URLSearchParams | null | undefined): string {
  const params = new URLSearchParams(
    typeof search === 'string' ? search : search ? search.toString() : ''
  )
  for (const key of [...params.keys()]) {
    if (REDACTED.has(key)) params.delete(key)
  }
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

/** GA page_path — pathname + 개인 정보 키를 뺀 쿼리. */
export function redactedPagePath(
  pathname: string | null | undefined,
  search: string | URLSearchParams | null | undefined
): string {
  return `${withoutLinkKey(pathname || '/')}${redactAnalyticsSearch(search)}`
}
