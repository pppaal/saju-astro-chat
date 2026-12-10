/**
 * 방문 출처 버킷 — threads / instagram / other / direct. 어드민 방문자 화면의
 * '출처별 방문' 전용(읽기 전용).
 *
 * 한 페이지뷰의 출처를 세 신호로 판정한다(위에서부터 첫 일치):
 *   1) threads   — utm_source 가 threads 별칭, 인앱 브라우저가 Threads, 또는 referrer 가 threads.net/com
 *   2) instagram — utm_source 가 instagram 별칭, 인앱 브라우저가 Instagram, 또는 referrer 가 instagram.com
 *   3) other     — 다른 utm_source(공유 링크 utm_source=share 포함), Facebook 인앱, 또는 그 밖의
 *                  외부 referrer(OAuth·결제 복귀 호스트는 제외)
 *   4) direct    — 아무 신호 없음
 * Threads·Instagram 신호가 일반 UTM 보다 앞선다 — 공유 링크(utm_source=share)를 Instagram
 * 앱에서 연 방문은 instagram 으로 센다.
 *
 * SQL(visitSourceSql)과 JS(classifyVisitSource)가 같은 표를 쓴다 — 테스트가 대조한다.
 */

import { Prisma } from '@prisma/client'

export const VISIT_SOURCE_BUCKETS = ['threads', 'instagram', 'other', 'direct'] as const
export type VisitSourceBucket = (typeof VISIT_SOURCE_BUCKETS)[number]

/** utm_source(정제 후 소문자) 별칭 — 바이오 링크·캠페인에서 흔히 쓰는 표기. */
export const UTM_SOURCE_ALIASES: Readonly<Record<'threads' | 'instagram', readonly string[]>> = {
  threads: ['threads', 'threads.net', 'threads.com', 'th'],
  instagram: ['instagram', 'instagram.com', 'ig', 'insta'],
}

/** referrer 호스트 규칙(POSIX/JS 공통 부분집합, 소문자 대상). referrerSource.ts 와 같은 패턴. */
export const THREADS_HOST_PATTERN = '(^|[.])threads[.](net|com)$'
export const INSTAGRAM_HOST_PATTERN = '(^|[.])instagram[.]com$'
/** 외부 유입이 아닌 referrer — Google 로그인 복귀, Stripe 결제 복귀. */
export const NON_SOURCE_HOST_PATTERNS: readonly string[] = [
  '^accounts[.]google[.]',
  '(^|[.])stripe[.]com$',
]

export interface VisitSourceSignals {
  utmSource?: string | null
  inApp?: string | null
  referrerHost?: string | null
}

/** JS 판정 — SQL 과 같은 규칙. */
export function classifyVisitSource(row: VisitSourceSignals): VisitSourceBucket {
  const utm = row.utmSource ?? null
  const host = (row.referrerHost ?? '').trim().toLowerCase()
  const hostIs = (pattern: string) => host !== '' && new RegExp(pattern).test(host)

  if (
    (utm !== null && UTM_SOURCE_ALIASES.threads.includes(utm)) ||
    row.inApp === 'threads' ||
    hostIs(THREADS_HOST_PATTERN)
  ) {
    return 'threads'
  }
  if (
    (utm !== null && UTM_SOURCE_ALIASES.instagram.includes(utm)) ||
    row.inApp === 'instagram' ||
    hostIs(INSTAGRAM_HOST_PATTERN)
  ) {
    return 'instagram'
  }
  const externalHost =
    host !== '' && !NON_SOURCE_HOST_PATTERNS.some((p) => new RegExp(p).test(host))
  if (utm !== null || row.inApp === 'facebook' || externalHost) return 'other'
  return 'direct'
}

/** SQL 판정식 — PageView 한 행을 버킷 이름(text)으로. */
export function visitSourceSql(): Prisma.Sql {
  const host = Prisma.sql`lower(COALESCE("referrerHost", ''))`
  const aliases = (list: readonly string[]) => Prisma.join(list.map((a) => Prisma.sql`${a}::text`))
  const nonSource = Prisma.join(
    NON_SOURCE_HOST_PATTERNS.map((p) => Prisma.sql`${host} ~ ${p}::text`),
    ' OR '
  )
  return Prisma.sql`CASE
    WHEN "utmSource" IN (${aliases(UTM_SOURCE_ALIASES.threads)}) OR "inApp" = ${'threads'}::text OR ${host} ~ ${THREADS_HOST_PATTERN}::text THEN ${'threads'}::text
    WHEN "utmSource" IN (${aliases(UTM_SOURCE_ALIASES.instagram)}) OR "inApp" = ${'instagram'}::text OR ${host} ~ ${INSTAGRAM_HOST_PATTERN}::text THEN ${'instagram'}::text
    WHEN "utmSource" IS NOT NULL OR "inApp" = ${'facebook'}::text OR (${host} <> '' AND NOT (${nonSource})) THEN ${'other'}::text
    ELSE ${'direct'}::text
  END`
}
