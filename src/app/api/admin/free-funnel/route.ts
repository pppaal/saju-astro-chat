// src/app/api/admin/free-funnel/route.ts
//
// 무료 퍼널 지표 — 소셜 바이오 랜딩(/free)이 실제로 트래픽을 받고, 무료 도구를
// 거쳐 상담사(유료)까지 전환되는지를 PageView(영구 저장)로 집계한다.
// recordCounter('funnel.*') 는 인메모리/인스턴스별이라 어드민 신뢰지표로 못 쓰고,
// PageView 는 DB 라 경로·방문자·유입출처가 다 영구 보존된다.
//
// 3단계 퍼널은 "/free 를 거친 방문자" 기준으로 계산한다(진짜 전환):
//   1) 허브: 기간 내 /free 를 본 방문자
//   2) 무료 도구: 그중 허브가 보여주는 무료 도구(FREE_TOOL_PATHS, 하위 경로 포함)를 쓴 사람
//   3) 상담사: 2단계 인원 중 첫 /free 조회 이후이자 첫 무료 도구 사용 이후에
//      상담사 페이지에 간 사람(화면 라벨 '도구 사용 후, /free 이후'와 같은 조건)
// 3단계는 2단계의 부분집합이라 '직전 단계 대비 %'가 의미를 가진다(예전엔 도구를 안
// 쓴 사람, /free 나 도구보다 먼저 상담사에 간 사람까지 세서 전환율이 부풀었다).
// 기간은 오늘(KST) 포함 KST 달력일 N개 — 개요·가입 퍼널과 같은 경계(businessDay).
// 방문자 해시(visitorId)는 하루마다 바뀌므로 같은 날(UTC) 안의 여정만 이어진다.
// 추가로 경로별 순방문자와 /free 유입 출처(소셜 버킷 → referrer 호스트 → utm_source)를
// 보여 인스타/틱톡/유튜브 같은 채널이 실제로 사람을 보내는지 확인한다.

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { prisma } from '@/lib/db/prisma'
import { Prisma } from '@prisma/client'
import { logger } from '@/lib/logger'
import { adminDaysQuerySchema, formatZodErrors } from '@/lib/api/zodValidation'
import { getShareCreatedCounts } from '@/lib/metrics/shareCounts'
import { FREE_TOOL_DETAIL_PATHS, FREE_TOOL_PATHS } from '@/lib/free/freeToolPaths'
import { kstWindowStart } from '@/lib/admin/businessDay'
import { HUB_DIRECT_LABEL, hubSourcesSql } from '@/lib/admin/visitSource'
import { isMissingColumnError } from '@/lib/admin/visitSourceBreakdown'

export const dynamic = 'force-dynamic'

// 퍼널 경로 정의 — 무료 허브 → 무료 도구(합집합) → 상담사(유료, 합집합).
const HUB = '/free'
const COUNSELORS = ['/destiny-counselor', '/compatibility/counselor']
// 공유 링크 공개 페이지(/r/{token}) — 경로별 방문에서 '/r' 하나로 묶는다.
const SHARE_LANDING = '/r'

// "path 가 무료 도구(또는 하위 경로)" SQL 조건.
function toolPathCondition(column: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`(${Prisma.join(
    FREE_TOOL_PATHS.map((p) => Prisma.sql`${column} = ${p} OR ${column} LIKE ${`${p}/%`}`),
    ' OR '
  )})`
}

type Row = Record<string, unknown>
const n = (v: unknown): number => (typeof v === 'bigint' ? Number(v) : Number(v ?? 0))

// /free 유입 출처 — 소셜 버킷(threads·instagram·tiktok·youtube) 이름으로 묶는다(hubSourcesSql).
// UTM 컬럼이 아직 없으면(마이그레이션 phantom-apply — 방문자 화면이 self-heal 한다) 예전처럼
// referrer 호스트만으로 센다. 컬럼 누락이 아닌 실패는 그대로 던져 아래 catch 가 빈 값으로 폴백.
async function loadHubSources(since: Date): Promise<Row[]> {
  try {
    return await prisma.$queryRaw<Row[]>(hubSourcesSql(since, HUB))
  } catch (err) {
    if (!isMissingColumnError(err)) throw err
    return prisma.$queryRaw<Row[]>(Prisma.sql`
      SELECT COALESCE("referrerHost", ${HUB_DIRECT_LABEL}::text) AS source,
        COUNT(DISTINCT "visitorId") AS visitors
      FROM "PageView"
      WHERE "createdAt" >= ${since} AND "path" = ${HUB}
      GROUP BY 1
      ORDER BY visitors DESC
      LIMIT 12
    `)
  }
}

export const GET = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    try {
      const parsed = adminDaysQuerySchema.safeParse(
        Object.fromEntries(new URL(req.url).searchParams)
      )
      if (!parsed.success) {
        return apiError(
          ErrorCodes.VALIDATION_ERROR,
          'days must be an integer between 1 and 365',
          formatZodErrors(parsed.error)
        )
      }
      const { days } = parsed.data
      const now = new Date()
      const since = kstWindowStart(days, now)

      // 레퍼럴 전환 — PageView 와 독립(영구 모델). 추천 링크로 가입(referrerId) →
      // 친구 첫 결제로 보상 완료(ReferralReward.status='completed')가 진짜 전환.
      // 코호트 기준: 기간 안에 추천으로 가입한 사람들 중 결제·대기 인원. (예전엔
      // 결제는 '기간 안에 완료된 보상', 대기는 전체 기간이라 서로 다른 사람을 나눴다.)
      const referral = await (async () => {
        try {
          const cohort = await prisma.user.findMany({
            where: { referrerId: { not: null }, createdAt: { gte: since } },
            select: { id: true },
          })
          const ids = cohort.map((u) => u.id)
          const [paid, pending] = ids.length
            ? await Promise.all([
                prisma.referralReward.count({
                  where: { status: 'completed', referredUserId: { in: ids } },
                }),
                prisma.referralReward.count({
                  where: { status: 'pending', referredUserId: { in: ids } },
                }),
              ])
            : [0, 0]
          const signups = ids.length
          const paidRate = signups > 0 ? Math.round((paid / signups) * 1000) / 10 : 0
          return { signups, paid, pending, paidRate }
        } catch (e) {
          logger.warn('[admin/free-funnel] referral query failed', {
            code: (e as { code?: string })?.code,
          })
          // 못 읽은 것을 0명으로 답하지 않는다 — 화면이 "불러오지 못했다"고 말한다.
          return null
        }
      })()

      // 공유 생성수 — Redis 일별 카운터(영구) 합산. Redis 없거나 실패면 available=false.
      const shares = await getShareCreatedCounts(days, now)

      const counselorList = Prisma.join(COUNSELORS)
      const pathCol = Prisma.sql`"path"`

      try {
        const [funnelRows, pathRows, refRows] = await Promise.all([
          // /free 를 거친 방문자 기준 3단계 교집합 퍼널.
          prisma.$queryRaw<Row[]>(Prisma.sql`
            WITH hub AS (
              SELECT "visitorId", MIN("createdAt") AS first_hub FROM "PageView"
              WHERE "createdAt" >= ${since} AND "path" = ${HUB}
              GROUP BY "visitorId"
            ),
            hub_tool AS (
              SELECT p."visitorId", MIN(p."createdAt") AS first_tool FROM "PageView" p
              JOIN hub h ON h."visitorId" = p."visitorId"
              WHERE p."createdAt" >= ${since} AND ${toolPathCondition(Prisma.sql`p."path"`)}
              GROUP BY p."visitorId"
            ),
            hub_tool_counselor AS (
              SELECT DISTINCT p."visitorId" FROM "PageView" p
              JOIN hub h ON h."visitorId" = p."visitorId"
              JOIN hub_tool t ON t."visitorId" = p."visitorId"
              WHERE p."createdAt" >= ${since} AND p."path" IN (${counselorList})
                AND p."createdAt" >= h.first_hub
                AND p."createdAt" >= t.first_tool
            )
            SELECT
              (SELECT COUNT(*) FROM hub) AS hub,
              (SELECT COUNT(*) FROM hub_tool) AS hub_tool,
              (SELECT COUNT(*) FROM hub_tool_counselor) AS hub_counselor
          `),
          // 경로별 순방문자 / 총조회 (퍼널 경유 무관 — 전체 도달). 무료 도구의 하위
          // 경로(띠 궁합 조합, 타로 카드별 등)는 도구 경로 하나로 묶는다. 공유 링크
          // 도착(/r/{token})도 '/r' 하나로 묶어 공유→유입 루프를 볼 수 있게 한다. 달력 예시 달 ·
          // 출생 쿼리 결과(비콘 가상 경로)는 묶지 않고 따로 — 랜딩 대비 결과 비율을 보려고.
          prisma.$queryRaw<Row[]>(Prisma.sql`
            SELECT
              CASE WHEN "path" IN (${Prisma.join([...FREE_TOOL_DETAIL_PATHS])}) THEN "path"
              WHEN "path" LIKE ${`${SHARE_LANDING}/%`} THEN ${SHARE_LANDING}::text
              ${Prisma.join(
                FREE_TOOL_PATHS.map(
                  (p) => Prisma.sql`WHEN "path" LIKE ${`${p}/%`} THEN ${p}::text`
                ),
                ' '
              )} ELSE "path" END AS "path",
              COUNT(DISTINCT "visitorId") AS visitors,
              COUNT(*) AS views
            FROM "PageView"
            WHERE "createdAt" >= ${since}
              AND ("path" = ${HUB} OR "path" IN (${counselorList}) OR ${toolPathCondition(pathCol)}
                OR "path" LIKE ${`${SHARE_LANDING}/%`})
            GROUP BY 1
            ORDER BY visitors DESC
          `),
          // /free 유입 출처 — 인스타/틱톡/유튜브 등 외부 채널이 실제로 보내는지.
          loadHubSources(since),
        ])

        const f = funnelRows[0] ?? {}
        const hub = n(f.hub)
        const hubTool = n(f.hub_tool)
        const hubCounselor = n(f.hub_counselor)

        const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0)

        return apiSuccess({
          rangeDays: days,
          funnel: {
            hub,
            tool: hubTool,
            counselor: hubCounselor,
            toolRate: pct(hubTool, hub), // 허브 → 무료 도구 전환%
            counselorRate: pct(hubCounselor, hubTool), // 무료 도구 → 상담사 전환%
          },
          paths: pathRows.map((r) => ({
            path: String(r.path),
            visitors: n(r.visitors),
            views: n(r.views),
          })),
          sources: refRows.map((r) => ({
            source: String(r.source),
            visitors: n(r.visitors),
          })),
          referral,
          shares,
        } as Record<string, unknown>)
      } catch (dbErr) {
        // PageView 테이블이 아직 없거나(신규 배포) 쿼리 실패 — 빈 값으로 폴백.
        logger.warn('[admin/free-funnel] query failed, returning empty', {
          code: (dbErr as { code?: string })?.code,
        })
        return apiSuccess({
          rangeDays: days,
          funnel: { hub: 0, tool: 0, counselor: 0, toolRate: 0, counselorRate: 0 },
          paths: [],
          sources: [],
          referral,
          shares,
          unavailable: true,
        } as Record<string, unknown>)
      }
    } catch (err) {
      logger.error('[admin/free-funnel] error', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal server error')
    }
  },
  createAdminGuard({ route: '/api/admin/free-funnel', limit: 30, windowSeconds: 60 })
)
