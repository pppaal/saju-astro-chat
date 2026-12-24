// src/app/api/admin/automation-status/route.ts
//
// 자동화 상태 — vercel.json 의 정기 작업 전부와 새 오류 알림이 지금 할 수 있는 상태인지.
// 이 라우트는 설정과 기록을 읽기만 하고, 이름·시간·설명은 @/lib/admin/automationJobs,
// 상태 판정과 문구는 @/lib/admin/automationRows 에 있다. 비밀값은 내보내지 않고 있는지 여부만.
// 소셜 숫자는 src/lib/social/status.ts 스냅샷 — 어드민 소셜 화면과 같은 값.

import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiSuccess,
  type ApiContext,
} from '@/lib/api/middleware'
import { lastAdminFinding } from '@/lib/admin/adminAlert'
import { buildAutomationRows } from '@/lib/admin/automationRows'
import { prisma } from '@/lib/db/prisma'
import { isClaudeAvailable } from '@/lib/llm/claude'
import { logger } from '@/lib/logger'
import { sentryClientSecret } from '@/lib/ops/sentryWebhook'
import { countAdminDevices } from '@/lib/push/adminTargets'
import { getWebPush } from '@/lib/push/webPush'
import { isIndexNowConfigured } from '@/lib/seo/indexnow'
import { socialDayKey } from '@/lib/social/dayKey'
import { templateFallbackEnabled } from '@/lib/social/draftTemplates'
import { getIgTokenStatus } from '@/lib/social/igToken'
import { insightsConfigured } from '@/lib/social/insights'
import { autoPublishLocales, configuredPlatforms } from '@/lib/social/publish'
import { crisisAlertEnabled } from '@/lib/social/replies/crisisAlert'
import { draftRunsDoneFor } from '@/lib/social/schedule'
import { buildSocialStatus } from '@/lib/social/status'
import { getThreadsTokenStatus } from '@/lib/social/threadsToken'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** 하나를 읽지 못해도 나머지 줄은 보여 준다 — 못 읽은 것은 null(화면엔 "읽지 못했어요"). */
async function readOrNull<T>(what: string, read: () => Promise<T>): Promise<T | null> {
  try {
    return await read()
  } catch (error) {
    logger.warn('[admin/automation-status] could not read', {
      what,
      error: error instanceof Error ? error.message : 'unknown',
    })
    return null
  }
}

/** 둘 중 나중 시각 (ISO 문자열은 글자 순서가 시간 순서다). */
const later = (a: string | null, b: string | null): string | null => ((a ?? '') > (b ?? '') ? a : b)

export const GET = withApiMiddleware(
  async (_req: NextRequest, _context: ApiContext) => {
    const now = new Date()
    const cronSecret = Boolean(process.env.CRON_SECRET)
    const vapid = getWebPush() !== null
    const sentry = sentryClientSecret() !== null
    const socialPlatforms = configuredPlatforms()
    const platforms = (['instagram', 'threads'] as const).filter((p) => socialPlatforms.includes(p))

    const [social, devices, adminDevices, threads, instagram, creditUse, freeCredits, siteError] =
      await Promise.all([
        readOrNull('social', () => buildSocialStatus(now)),
        readOrNull('devices', () =>
          prisma.pushSubscription.count({ where: { failCount: { lt: 5 } } })
        ),
        readOrNull('adminDevices', countAdminDevices),
        readOrNull('threadsLink', getThreadsTokenStatus),
        readOrNull('instagramLink', getIgTokenStatus),
        readOrNull('lastFound', () => lastAdminFinding('credit_use')),
        readOrNull('lastFound', () => lastAdminFinding('free_credits')),
        readOrNull('lastFound', () => lastAdminFinding('site_error')),
      ])

    return apiSuccess({
      gates: {
        cronSecret,
        vapid,
        claude: isClaudeAvailable(),
        socialPlatforms,
        sentry,
        activeSubscriptions: devices,
      },
      automations: buildAutomationRows(
        {
          cronReady: cronSecret,
          pushReady: vapid,
          devices,
          adminDevices,
          platforms,
          autoPublish: autoPublishLocales().length > 0,
          templatePosts: templateFallbackEnabled(),
          crisisScan: crisisAlertEnabled(),
          insightsReady: insightsConfigured(),
          social,
          draftRunsDone: draftRunsDoneFor(socialDayKey(now), now),
          links: { threads, instagram },
          errorsConnected: sentry,
          searchPing: isIndexNowConfigured(),
          lastFound: { credits: later(creditUse, freeCredits), siteError },
        },
        now
      ),
    })
  },
  createAdminGuard({ route: 'admin/automation-status' })
)
