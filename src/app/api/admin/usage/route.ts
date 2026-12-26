/**
 * Admin Usage Analytics API
 *
 * GET /api/admin/usage?days=30
 *
 * 데이터 분석용 집계 — "어떤 서비스를 어떤 시간대에 많이 썼나 + 어떤 타로
 * 스프레드가 많았나". 실제 활동이 쌓이는 테이블만 본다:
 *   - CounselorChatSession (운명상담/궁합 채팅) : type, createdAt
 *   - TarotReading                              : spreadId, spreadTitle, createdAt
 *   - CreditTransaction (CONSUME / REFUND)      : metadata.apiRoute 별 실제 소비 크레딧
 *
 * 이용 건수(세션·리딩 수)와 소비 크레딧은 다르다. 상담은 대화 1턴마다(creditCosts.ts),
 * 타로는 스프레드·후속 질문마다 차감되고 데일리·커플 타로는 무료다. 그래서
 * 크레딧은 원장(CONSUME − 오류 환급 REFUND)에서 서비스별로 따로 센다.
 *
 * 고객이 쓴 자유 텍스트(타로 질문 원문)는 집계 화면에 내보내지 않는다. 실제
 * 질문은 대부분 한 번씩만 나오는 개인 고민(제3자 이름 포함)이라 "인기 질문"
 * 목록은 곧 개별 고객의 사적인 질문 목록이 된다. 스프레드 종류만 센다.
 * (상담 keyTopics 는 현재 어떤 코드도 기록하지 않아 집계에서 뺐다.)
 * 시간대는 KST(Asia/Seoul) 기준 시(0-23)로 집계.
 *
 * createdAt 은 timestamp(3) WITHOUT time zone 에 UTC 벽시계 값이 들어 있다.
 * 이 타입에 `AT TIME ZONE 'Asia/Seoul'` 을 한 번만 쓰면 "이 값이 KST 다"로
 * 해석돼 −9h 로 밀린다(09:25 KST → 전날 15시). 반드시 'UTC' 로 먼저 timestamptz
 * 를 만든 뒤 KST 로 바꾼다(방문자 API 와 같은 방식). 윈도는 오늘(KST) 포함
 * N개 달력일이고, 일별 막대는 빈 날도 0 으로 채운다.
 */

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
import { logger } from '@/lib/logger'
import { adminDaysQuerySchema, formatZodErrors } from '@/lib/api/zodValidation'
import { runWithConcurrency } from '@/lib/utils/concurrency'
import { kstDayKeys, kstWindowStart, BUSINESS_TIME_ZONE } from '@/lib/admin/businessDay'

export const dynamic = 'force-dynamic'

type UsageServiceKey = 'saju' | 'compat' | 'tarot' | 'other'

/**
 * 원장 metadata.apiRoute → 서비스. 차감 경로는 'counselor/realtime',
 * 환급 경로는 '/api/counselor/realtime' 처럼 접두가 달라 정규화한다.
 */
function serviceOfApiRoute(route: string | null): UsageServiceKey {
  const r = (route ?? '').replace(/^\/+/, '').replace(/^api\//, '')
  if (r.includes('compatibility')) return 'compat'
  if (r.includes('tarot')) return 'tarot'
  // 신년 리포트(차감 'year-report' · 환급 '/api/year-report')는 사주가 이끄는 유료 리딩이라 사주로 센다.
  if (r.includes('counselor') || r.includes('destiny') || r.startsWith('year-report')) return 'saju'
  return 'other'
}

export const GET = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    try {
      // 잘못된 days 는 silent clamp 대신 422 — 오타를 기본값으로 흡수하면
      // 운영자가 의도와 다른 기간을 보고 있는 걸 알아챌 수 없다.
      const { searchParams } = new URL(req.url)
      const parsedQuery = adminDaysQuerySchema.safeParse(Object.fromEntries(searchParams))
      if (!parsedQuery.success) {
        return apiError(
          ErrorCodes.VALIDATION_ERROR,
          'days must be an integer between 1 and 365',
          formatZodErrors(parsedQuery.error)
        )
      }
      const { days } = parsedQuery.data
      const now = new Date()
      const since = kstWindowStart(days, now)

      // 6개 집계를 한꺼번에 던지면 그만큼 커넥션을 동시에 빌려 풀을 압박한다
      // (ECHECKOUTTIMEOUT 원인). 동시 실행을 3개로 제한.
      const [counselorByType, tarotTotal, hourlyRows, tarotSpreadRows, dailyRows, creditRows] =
        await runWithConcurrency(
          [
            // 서비스별(상담 type) 세션 수
            () =>
              prisma.counselorChatSession.groupBy({
                by: ['type'],
                where: { createdAt: { gte: since } },
                _count: { id: true },
              }),
            // 타로 총 건수
            () => prisma.tarotReading.count({ where: { createdAt: { gte: since } } }),
            // 시간대별(KST) 분포 — 상담 + 타로 합산
            () =>
              prisma.$queryRaw<Array<{ hour: number; source: string; count: bigint }>>`
          SELECT EXTRACT(HOUR FROM ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Seoul')::int AS hour,
                 'counselor' AS source, COUNT(*)::bigint AS count
          FROM "CounselorChatSession" WHERE "createdAt" >= ${since}
          GROUP BY 1
          UNION ALL
          SELECT EXTRACT(HOUR FROM ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Seoul')::int AS hour,
                 'tarot' AS source, COUNT(*)::bigint AS count
          FROM "TarotReading" WHERE "createdAt" >= ${since}
          GROUP BY 1
        `,
            // 타로 스프레드별 건수 — 질문 원문 대신 스프레드 종류만.
            () =>
              prisma.tarotReading.groupBy({
                by: ['spreadId'],
                where: { createdAt: { gte: since } },
                _count: { id: true },
                _max: { spreadTitle: true },
              }),
            // 일별 추이 — 상담 + 타로 합산 (KST 일자)
            () =>
              prisma.$queryRaw<Array<{ day: string; source: string; count: bigint }>>`
          SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS day,
                 'counselor' AS source, COUNT(*)::bigint AS count
          FROM "CounselorChatSession" WHERE "createdAt" >= ${since}
          GROUP BY 1
          UNION ALL
          SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS day,
                 'tarot' AS source, COUNT(*)::bigint AS count
          FROM "TarotReading" WHERE "createdAt" >= ${since}
          GROUP BY 1
        `,
            // 서비스별 소비 크레딧 — 원장 CONSUME(음수) / REFUND(양수, 오류 환급)
            () =>
              prisma.$queryRaw<Array<{ route: string | null; type: string; amount: bigint }>>`
          SELECT "metadata"->>'apiRoute' AS route, "type"::text AS type,
                 SUM("amount")::bigint AS amount
          FROM "CreditTransaction"
          WHERE "type" IN ('CONSUME', 'REFUND') AND "createdAt" >= ${since}
          GROUP BY 1, 2
        `,
          ],
          3
        )

      // 시간대 0-23 정규화 (상담+타로 합산)
      const hourly = Array.from({ length: 24 }, (_, h) => ({
        hour: h,
        counselor: 0,
        tarot: 0,
        total: 0,
      }))
      for (const r of hourlyRows) {
        const h = Number(r.hour)
        if (h >= 0 && h < 24) {
          const n = Number(r.count)
          if (r.source === 'tarot') hourly[h].tarot += n
          else hourly[h].counselor += n
          hourly[h].total += n
        }
      }

      // 일별 합산
      const dailyMap = new Map<
        string,
        { day: string; counselor: number; tarot: number; total: number }
      >()
      for (const r of dailyRows) {
        const cur = dailyMap.get(r.day) ?? { day: r.day, counselor: 0, tarot: 0, total: 0 }
        const n = Number(r.count)
        if (r.source === 'tarot') cur.tarot += n
        else cur.counselor += n
        cur.total += n
        dailyMap.set(r.day, cur)
      }
      // 윈도 안의 모든 KST 날짜를 0 으로 채워 막대 간격을 날짜와 맞춘다.
      const daily = kstDayKeys(days, now).map(
        (day) => dailyMap.get(day) ?? { day, counselor: 0, tarot: 0, total: 0 }
      )

      // 서비스별 소비 크레딧 (총 소비 · 오류 환급 · 순소비)
      const creditsByService: Record<
        UsageServiceKey,
        { consumed: number; refunded: number; net: number }
      > = {
        saju: { consumed: 0, refunded: 0, net: 0 },
        compat: { consumed: 0, refunded: 0, net: 0 },
        tarot: { consumed: 0, refunded: 0, net: 0 },
        other: { consumed: 0, refunded: 0, net: 0 },
      }
      for (const r of creditRows) {
        const bucket = creditsByService[serviceOfApiRoute(r.route)]
        const n = Number(r.amount)
        if (r.type === 'CONSUME') bucket.consumed += Math.abs(n)
        else if (r.type === 'REFUND') bucket.refunded += n
      }
      for (const b of Object.values(creditsByService)) b.net = b.consumed - b.refunded

      const services = [
        ...counselorByType.map((c) => ({ service: `상담:${c.type}`, count: c._count.id })),
        { service: '타로', count: tarotTotal },
      ].sort((a, b) => b.count - a.count)

      return apiSuccess({
        rangeDays: days,
        since: since.toISOString(),
        timeZone: BUSINESS_TIME_ZONE,
        generatedAt: now.toISOString(),
        services,
        creditsByService,
        hourly,
        daily,
        tarotSpreads: tarotSpreadRows
          .map((r) => ({
            spreadId: r.spreadId,
            title: r._max?.spreadTitle ?? r.spreadId,
            count: r._count.id,
          }))
          .sort((a, b) => b.count - a.count),
      } as Record<string, unknown>)
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err)
      const code = (err as { code?: string } | null)?.code
      logger.error('[admin/usage] error', { code, err })
      return apiError(
        ErrorCodes.INTERNAL_ERROR,
        `usage failed${code ? ` [${code}]` : ''}: ${detail}`
      )
    }
  },
  createAdminGuard({
    route: '/api/admin/usage',
    limit: 30,
    windowSeconds: 60,
  })
)
