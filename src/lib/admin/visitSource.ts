/**
 * 방문 출처 버킷 — threads / instagram / tiktok / youtube / other / direct. 어드민 방문자
 * 화면의 '출처별 방문'·무료 퍼널의 /free 유입 출처 전용(읽기 전용).
 *
 * 한 페이지뷰의 출처를 세 신호로 판정한다(위에서부터 첫 일치):
 *   1) threads   — utm_source 가 threads 별칭, 인앱 브라우저가 Threads, 또는 referrer 가 threads.net/com
 *   2) instagram — utm_source 가 instagram 별칭, 인앱 브라우저가 Instagram, 또는 referrer 가 instagram.com
 *   3) tiktok    — utm_source 가 tiktok 별칭(바이오 링크 utm_source=tiktok), 또는 referrer 가 tiktok.com
 *   4) youtube   — utm_source 가 youtube 별칭(채널 링크 utm_source=youtube), 또는 referrer 가
 *                  youtube.com / youtu.be
 *   5) other     — 다른 utm_source(공유 링크 utm_source=share 포함), Facebook 인앱, 또는 그 밖의
 *                  외부 referrer(OAuth·결제 복귀 호스트는 제외)
 *   6) direct    — 아무 신호 없음
 * Threads·Instagram 신호가 일반 UTM 보다 앞선다 — 공유 링크(utm_source=share)를 Instagram
 * 앱에서 연 방문은 instagram 으로 센다. 섞인 신호도 같은 순서다: utm_source=tiktok 링크를
 * Instagram 인앱 브라우저에서 열면 instagram(인앱이 실제로 본 앱). TikTok 인앱 브라우저는 UA 로
 * 따로 표시하지 않는다(PageView.inApp 은 instagram/threads/facebook 만) — 틱톡 바이오 링크는
 * UTM 으로 잡는다.
 *
 * SQL(visitSourceSql)과 JS(classifyVisitSource)가 같은 표를 쓴다 — 테스트가 SQL 의 WHEN 가지를
 * 순서대로 풀어 같은 행들에 대해 JS 와 같은 버킷이 나오는지, THEN 순서가 VISIT_SOURCE_BUCKETS 와
 * 같은지 대조한다(가지 순서를 바꾸면 테스트가 깨진다).
 */

import { Prisma } from '@prisma/client'

export const VISIT_SOURCE_BUCKETS = [
  'threads',
  'instagram',
  'tiktok',
  'youtube',
  'other',
  'direct',
] as const
export type VisitSourceBucket = (typeof VISIT_SOURCE_BUCKETS)[number]

/** 이름 있는 소셜 버킷(utm 별칭·referrer 호스트로 판정) — other/direct 를 뺀 것. */
export type NamedVisitSource = 'threads' | 'instagram' | 'tiktok' | 'youtube'

/** utm_source(정제 후 소문자) 별칭 — 바이오 링크·캠페인에서 흔히 쓰는 표기. */
export const UTM_SOURCE_ALIASES: Readonly<Record<NamedVisitSource, readonly string[]>> = {
  threads: ['threads', 'threads.net', 'threads.com', 'th'],
  instagram: ['instagram', 'instagram.com', 'ig', 'insta'],
  // sanitizeUtmValue 가 공백을 '_' 로 바꾼다('tik tok' → 'tik_tok').
  tiktok: ['tiktok', 'tiktok.com', 'tik_tok', 'tik-tok'],
  youtube: ['youtube', 'youtube.com', 'youtu.be', 'yt', 'youtube_shorts', 'yt_shorts'],
}

/** referrer 호스트 규칙(POSIX/JS 공통 부분집합, 소문자 대상). referrerSource.ts 와 같은 패턴. */
export const THREADS_HOST_PATTERN = '(^|[.])threads[.](net|com)$'
export const INSTAGRAM_HOST_PATTERN = '(^|[.])instagram[.]com$'
export const TIKTOK_HOST_PATTERN = '(^|[.])tiktok[.]com$'
export const YOUTUBE_HOST_PATTERN = '(^|[.])(youtube[.]com|youtu[.]be)$'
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
  if ((utm !== null && UTM_SOURCE_ALIASES.tiktok.includes(utm)) || hostIs(TIKTOK_HOST_PATTERN)) {
    return 'tiktok'
  }
  if ((utm !== null && UTM_SOURCE_ALIASES.youtube.includes(utm)) || hostIs(YOUTUBE_HOST_PATTERN)) {
    return 'youtube'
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
    WHEN "utmSource" IN (${aliases(UTM_SOURCE_ALIASES.tiktok)}) OR ${host} ~ ${TIKTOK_HOST_PATTERN}::text THEN ${'tiktok'}::text
    WHEN "utmSource" IN (${aliases(UTM_SOURCE_ALIASES.youtube)}) OR ${host} ~ ${YOUTUBE_HOST_PATTERN}::text THEN ${'youtube'}::text
    WHEN "utmSource" IS NOT NULL OR "inApp" = ${'facebook'}::text OR (${host} <> '' AND NOT (${nonSource})) THEN ${'other'}::text
    ELSE ${'direct'}::text
  END`
}

/** 이름 있는 소셜 버킷 — 무료 퍼널의 /free 유입 출처 목록이 호스트 대신 이 이름으로 묶는다. */
export const NAMED_VISIT_SOURCES: readonly NamedVisitSource[] = [
  'threads',
  'instagram',
  'tiktok',
  'youtube',
]

/** /free 유입 출처에서 출처 신호가 없는 방문의 라벨(예전 쿼리와 같은 문구). */
export const HUB_DIRECT_LABEL = '(직접/북마크)'

/**
 * 무료 퍼널 '/free 유입 출처' 쿼리 — 기간 내 hubPath 를 본 순방문자를 출처 라벨별로(상위 12).
 * 라벨: 이름 있는 소셜 버킷(threads·instagram·tiktok·youtube)이면 그 이름, 아니면 referrer
 * 호스트 → 'utm:<utm_source>' → '(직접/북마크)'. 틱톡 인앱 브라우저처럼 referrer 가 비는
 * 바이오 링크 방문(utm_source=tiktok)이 '직접'으로 새지 않게 한다. UTM 컬럼이 없으면
 * (마이그레이션 phantom-apply) 42703 으로 실패한다 — 호출부가 호스트만 보는 쿼리로 폴백.
 */
export function hubSourcesSql(since: Date, hubPath: string): Prisma.Sql {
  const named = Prisma.join(NAMED_VISIT_SOURCES.map((s) => Prisma.sql`${s}::text`))
  return Prisma.sql`
    SELECT CASE WHEN src IN (${named}) THEN src
        ELSE COALESCE(NULLIF("referrerHost", ''), ${'utm:'}::text || "utmSource", ${HUB_DIRECT_LABEL}::text)
      END AS source,
      COUNT(DISTINCT "visitorId") AS visitors
    FROM (
      SELECT "visitorId", "referrerHost", "utmSource", ${visitSourceSql()} AS src
      FROM "PageView" WHERE "createdAt" >= ${since} AND "path" = ${hubPath}
    ) x
    GROUP BY 1
    ORDER BY visitors DESC
    LIMIT 12
  `
}
