/**
 * 어드민 방문자 화면의 '출처별 방문' — threads / instagram / tiktok / youtube / other / direct 를
 * 사이트 전체와 /free(소셜 바이오 랜딩)로 나눠 센다.
 *
 * 이 화면만 **미국 동부(America/New_York) 달력일** 기준이다(소셜 하루 dayKey.ts 와 같은
 * 경계). 나머지 방문자 지표·매출 화면의 KST 경계는 건드리지 않는다.
 *
 * 단위 = 방문자-일(visitorId × ET 하루). 한 방문자-일의 출처는 그날 첫 '출처 있는'
 * 페이지뷰(direct 가 아닌 것 중 가장 이른 것)로 정한다 — 바이오 링크로 /free 에 들어와
 * 내부 이동한 페이지들이 direct 로 새지 않게. 출처 신호가 하나도 없으면 direct.
 * /free 열은 그 방문자-일에 /free 를 본 경우만 센다.
 *
 * 한계: visitorId 해시는 UTC 자정(= ET 저녁 7·8시)에 바뀌므로, 그 시각을 걸친 사람은
 * ET 하루에 두 방문자-일로 셀 수 있다. UTM·인앱 표시는 2026-12 마이그레이션 이후 기록만
 * 있다(이전 행은 referrer 만으로 판정).
 *
 * 모든 함수는 `now` 를 주입받는다(테스트에서 시각 고정).
 */

import { Prisma } from '@prisma/client'
import { recentSocialDayKeys, socialDayKey, SOCIAL_DAY_TIMEZONE } from '@/lib/social/dayKey'
import { VISIT_SOURCE_BUCKETS, visitSourceSql, type VisitSourceBucket } from './visitSource'

export type SourceCounts = Record<VisitSourceBucket, number>

export interface VisitSourceBreakdown {
  timeZone: string
  /** 포함된 가장 이른 ET 날짜(YYYY-MM-DD). 전체 기간이면 null. */
  fromDay: string | null
  /** 오늘(ET) 날짜 키. */
  today: string
  /** 기간 내 방문자-일 — 사이트 전체. */
  site: SourceCounts
  /** 기간 내 방문자-일 — 그날 /free 를 본 경우. */
  free: SourceCounts
  todaySite: SourceCounts
  todayFree: SourceCounts
  /** 인앱 브라우저별 방문자-일(instagram/threads/facebook/none, 'unknown' = 기록 전 행). */
  inApp: Array<{ app: string; visits: number }>
  /** 많이 들어온 UTM 조합(최대 10개). */
  topUtm: Array<{ source: string; medium: string | null; campaign: string | null; visits: number }>
}

type Row = Record<string, unknown>
type RawQueryClient = { $queryRaw: <T = unknown>(query: Prisma.Sql) => Promise<T> }

const FREE_HUB = '/free'

const num = (v: unknown): number => (typeof v === 'bigint' ? Number(v) : Number(v ?? 0))

function emptyCounts(): SourceCounts {
  return { threads: 0, instagram: 0, tiktok: 0, youtube: 0, other: 0, direct: 0 }
}

/** ET 하루 키 SQL — "createdAt"(UTC 저장) → America/New_York 날짜. */
function etDaySql(): Prisma.Sql {
  return Prisma.sql`to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${SOCIAL_DAY_TIMEZONE}::text, 'YYYY-MM-DD')`
}

/**
 * 기간 → (거친 createdAt 하한, ET 날짜 하한). ET 자정은 같은 날짜의 UTC 04·05시라,
 * 그 날짜의 UTC 00:00 을 하한으로 잡으면 항상 넉넉하다(인덱스용) — 정확한 경계는 날짜 키로.
 */
export function etWindow(
  days: number | 'all',
  now: Date
): { coarseSince: Date; fromDay: string | null; today: string } {
  const today = socialDayKey(now)
  if (days === 'all') return { coarseSince: new Date(0), fromDay: null, today }
  const keys = recentSocialDayKeys(Math.max(1, Math.floor(days)), now)
  const fromDay = keys[keys.length - 1]
  return { coarseSince: new Date(`${fromDay}T00:00:00.000Z`), fromDay, today }
}

export async function loadVisitSourceBreakdown(
  db: RawQueryClient,
  opts: { days: number | 'all'; now: Date }
): Promise<VisitSourceBreakdown> {
  const { coarseSince, fromDay, today } = etWindow(opts.days, opts.now)
  // 전체 기간이면 날짜 하한 없음('0000-00-00' 은 어떤 키보다 작다).
  const minDay = fromDay ?? '0000-00-00'

  const attributionRows =
    (await db.$queryRaw<Row[]>(Prisma.sql`
      WITH win AS (
        SELECT "visitorId", "path", "createdAt", ${etDaySql()} AS day, ${visitSourceSql()} AS src
        FROM "PageView" WHERE "createdAt" >= ${coarseSince}
      ),
      vd AS (
        SELECT DISTINCT ON ("visitorId", day) "visitorId", day, src
        FROM win WHERE day >= ${minDay}
        ORDER BY "visitorId", day, (src = 'direct'), "createdAt"
      ),
      fv AS (
        SELECT DISTINCT "visitorId", day FROM win WHERE day >= ${minDay} AND "path" = ${FREE_HUB}
      )
      SELECT vd.src AS src,
        COUNT(*) AS visits,
        COUNT(fv."visitorId") AS free_visits,
        COUNT(*) FILTER (WHERE vd.day = ${today}) AS today_visits,
        COUNT(fv."visitorId") FILTER (WHERE vd.day = ${today}) AS today_free_visits
      FROM vd LEFT JOIN fv ON fv."visitorId" = vd."visitorId" AND fv.day = vd.day
      GROUP BY vd.src
    `)) ?? []

  const inAppRows =
    (await db.$queryRaw<Row[]>(Prisma.sql`
      SELECT COALESCE("inApp", 'unknown') AS app,
        COUNT(DISTINCT ("visitorId" || '|' || day)) AS visits
      FROM (
        SELECT "visitorId", "inApp", ${etDaySql()} AS day
        FROM "PageView" WHERE "createdAt" >= ${coarseSince}
      ) x
      WHERE day >= ${minDay}
      GROUP BY 1 ORDER BY visits DESC
    `)) ?? []

  const utmRows =
    (await db.$queryRaw<Row[]>(Prisma.sql`
      SELECT "utmSource" AS source, "utmMedium" AS medium, "utmCampaign" AS campaign,
        COUNT(DISTINCT ("visitorId" || '|' || day)) AS visits
      FROM (
        SELECT "visitorId", "utmSource", "utmMedium", "utmCampaign", ${etDaySql()} AS day
        FROM "PageView" WHERE "createdAt" >= ${coarseSince} AND "utmSource" IS NOT NULL
      ) x
      WHERE day >= ${minDay}
      GROUP BY 1, 2, 3 ORDER BY visits DESC LIMIT 10
    `)) ?? []

  const site = emptyCounts()
  const free = emptyCounts()
  const todaySite = emptyCounts()
  const todayFree = emptyCounts()
  for (const r of attributionRows) {
    const src = String(r.src) as VisitSourceBucket
    if (!(VISIT_SOURCE_BUCKETS as readonly string[]).includes(src)) continue
    site[src] += num(r.visits)
    free[src] += num(r.free_visits)
    todaySite[src] += num(r.today_visits)
    todayFree[src] += num(r.today_free_visits)
  }

  return {
    timeZone: SOCIAL_DAY_TIMEZONE,
    fromDay,
    today,
    site,
    free,
    todaySite,
    todayFree,
    inApp: inAppRows.map((r) => ({ app: String(r.app), visits: num(r.visits) })),
    topUtm: utmRows.map((r) => ({
      source: String(r.source),
      medium: r.medium == null ? null : String(r.medium),
      campaign: r.campaign == null ? null : String(r.campaign),
      visits: num(r.visits),
    })),
  }
}

// ── 컬럼 self-heal ─────────────────────────────────────────────────────────
// 마이그레이션(20261210071500_pageview_utm_inapp)이 phantom-apply 돼 컬럼이 없으면
// 위 쿼리가 42703 으로 죽는다. 라이브 앱 커넥션으로 직접 추가(IF NOT EXISTS, 멱등).
export const PAGEVIEW_SOURCE_DDL: readonly string[] = [
  `ALTER TABLE "PageView" ADD COLUMN IF NOT EXISTS "utmSource" TEXT`,
  `ALTER TABLE "PageView" ADD COLUMN IF NOT EXISTS "utmMedium" TEXT`,
  `ALTER TABLE "PageView" ADD COLUMN IF NOT EXISTS "utmCampaign" TEXT`,
  `ALTER TABLE "PageView" ADD COLUMN IF NOT EXISTS "inApp" TEXT`,
]

/** "column does not exist" (Prisma P2022 / Postgres 42703) 인가. */
export function isMissingColumnError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code
  if (code === 'P2022' || code === '42703') return true
  const msg = err instanceof Error ? err.message : String(err ?? '')
  return /column .* does not exist/i.test(msg)
}
