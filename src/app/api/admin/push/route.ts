// src/app/api/admin/push/route.ts
//
// 푸시 진단 + 자가 테스트 — "알림이 안 와요"를 추측 없이 한 번에 좁힌다.
//   GET  : VAPID 설정·CRON_SECRET·구독 수·내 구독 상태·마지막 자동 발송을 한눈에.
//   POST : 현재 어드민 본인 구독으로 테스트 푸시 즉시 발송.
// 셋(설정/구독/크론) 중 어디가 끊겼는지 바로 보인다.

import { NextRequest } from 'next/server'
import { enabledLocale } from '@/i18n/localeSwitch'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { logAdminButton } from '@/lib/admin/buttonLog'
import { prisma } from '@/lib/db/prisma'
import { getWebPush } from '@/lib/push/webPush'
import { sendPushToTargets } from '@/lib/push/sender'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export const GET = withApiMiddleware(
  async (_req: NextRequest, context: ApiContext) => {
    const userId = context.userId
    const now = Date.now()
    // 실제 발송 결과 — 관리자 본인 구독(테스트 발송)은 빼고 본다. lastSentAt 은
    // 성공 발송 때만 갱신되므로 '마지막으로 고객에게 알림이 나간 시각'이 된다.
    const othersWhere = userId ? { userId: { not: userId } } : {}
    const [total, active, failing, lastSentAgg, sentLast24h, mine] = await Promise.all([
      prisma.pushSubscription.count(),
      prisma.pushSubscription.count({ where: { failCount: { lt: 5 } } }),
      // 최근 발송이 실패 중인 구독(5회 연속 실패면 삭제되므로 1~4회).
      prisma.pushSubscription.count({ where: { failCount: { gt: 0, lt: 5 } } }),
      prisma.pushSubscription.aggregate({ where: othersWhere, _max: { lastSentAt: true } }),
      prisma.pushSubscription.count({
        where: { ...othersWhere, lastSentAt: { gte: new Date(now - 24 * 60 * 60 * 1000) } },
      }),
      userId
        ? prisma.pushSubscription.findMany({
            where: { userId },
            select: { id: true, locale: true, lastSentAt: true, failCount: true, createdAt: true },
            orderBy: { createdAt: 'desc' },
          })
        : Promise.resolve([]),
    ])

    return apiSuccess({
      vapidConfigured: getWebPush() !== null,
      cronSecretSet: Boolean(process.env.CRON_SECRET),
      subscriptions: { total, active, failing },
      delivery: {
        lastSentAt: lastSentAgg._max.lastSentAt?.toISOString() ?? null,
        sentLast24h,
      },
      mine,
    })
  },
  createAdminGuard({ route: 'admin/push/diagnostics' })
)

export const POST = withApiMiddleware(
  async (_req: NextRequest, context: ApiContext) => {
    const userId = context.userId
    if (!userId) return apiError(ErrorCodes.UNAUTHORIZED, 'no_user')

    if (getWebPush() === null) {
      return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'vapid_not_configured')
    }

    const subs = await prisma.pushSubscription.findMany({
      where: { userId },
      select: { id: true, endpoint: true, p256dh: true, auth: true, failCount: true, locale: true },
    })
    if (subs.length === 0) {
      return apiError(ErrorCodes.NOT_FOUND, 'no_subscription')
    }

    const summary = await sendPushToTargets(
      subs,
      (t) => {
        // 수신 로케일은 스위치를 거친다 — 영어 전용 중엔 옛 'ko' 행도 영어(실사용자와 같은 문구).
        const ko = enabledLocale(subs.find((s) => s.id === t.id)?.locale, 'ko') === 'ko'
        return {
          title: ko ? 'DestinyPal 테스트 알림' : 'DestinyPal test',
          body: ko
            ? '이 알림이 보이면 푸시가 정상 동작합니다 ✓'
            : 'If you see this, push is working ✓',
          url: '/calendar',
          tag: 'test',
        }
      },
      { ttlSeconds: 600, label: 'admin-test' }
    )

    await logAdminButton(context, {
      action: 'push.test',
      targetType: 'push',
      details: { devices: subs.length, sent: summary.sent, failed: summary.failed },
      error: summary.sent > 0 ? undefined : 'not_delivered',
    })
    return apiSuccess({ summary })
  },
  createAdminGuard({ route: 'admin/push/test' })
)
