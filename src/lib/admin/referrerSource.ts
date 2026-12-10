/**
 * 유입 출처(referrer host) → 출처 이름. 어드민 방문자 화면 전용(읽기 전용).
 *
 * PageView 는 referrer 의 호스트만 저장한다. 같은 출처가 google.com·www.google.com·
 * google.co.kr 처럼 여러 호스트로 갈려 여러 줄로 보였으므로 출처 단위로 묶는다.
 * 규칙은 위에서부터 첫 일치. 어느 규칙에도 안 맞으면 앞의 www./m./l./lm. 만 떼고
 * 호스트 그대로 쓴다.
 *
 * SQL(referrerSourceSql)과 JS(referrerSource)가 같은 규칙 표를 쓴다 — 테스트가
 * 둘의 결과를 대조한다.
 */

import { Prisma } from '@prisma/client'

/** [대소문자 무시 정규식(POSIX/JS 공통 부분집합), 출처 이름] */
export const REFERRER_SOURCE_RULES: ReadonlyArray<readonly [string, string]> = [
  // OAuth·결제에서 돌아온 것 — 외부 유입이 아니다.
  ['^accounts[.]google[.]', 'Google 로그인 복귀'],
  ['(^|[.])stripe[.]com$', 'Stripe 결제 복귀'],
  ['(^|[.])google[.]', 'Google'],
  ['(^|[.])threads[.](net|com)$', 'Threads'],
  ['(^|[.])instagram[.]com$', 'Instagram'],
  ['(^|[.])facebook[.]com$', 'Facebook'],
  ['^(t[.]co|(www[.])?(twitter|x)[.]com)$', 'X (Twitter)'],
  ['(^|[.])naver[.]com$', 'Naver'],
  ['(^|[.])daum[.]net$', 'Daum'],
  ['(^|[.])kakao[.]com$', 'Kakao'],
  ['(^|[.])bing[.]com$', 'Bing'],
  ['(^|[.])duckduckgo[.]com$', 'DuckDuckGo'],
  ['(^|[.])yahoo[.]', 'Yahoo'],
  ['(^|[.])(youtube[.]com|youtu[.]be)$', 'YouTube'],
  ['(^|[.])tiktok[.]com$', 'TikTok'],
  ['(^|[.])reddit[.]com$', 'Reddit'],
  ['(^|[.])pinterest[.]', 'Pinterest'],
  ['(^|[.])(chatgpt[.]com|openai[.]com)$', 'ChatGPT'],
]

const PREFIX_RE = /^(www|m|l|lm)[.]/

/** JS 판정 — SQL 과 같은 규칙. */
export function referrerSource(host: string): string {
  const h = host.trim().toLowerCase()
  for (const [pattern, label] of REFERRER_SOURCE_RULES) {
    if (new RegExp(pattern).test(h)) return label
  }
  return h.replace(PREFIX_RE, '')
}

/** SQL 판정식 — `"referrerHost"` 를 출처 이름으로. */
export function referrerSourceSql(): Prisma.Sql {
  const whens = REFERRER_SOURCE_RULES.map(
    ([pattern, label]) =>
      Prisma.sql`WHEN lower("referrerHost") ~ ${pattern}::text THEN ${label}::text`
  )
  return Prisma.sql`CASE ${Prisma.join(whens, ' ')} ELSE regexp_replace(lower("referrerHost"), '^(www|m|l|lm)[.]', '') END`
}
