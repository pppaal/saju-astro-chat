// src/app/api/cron/indexnow/route.ts
//
// Tells Bing, Naver and the other search engines of IndexNow which of our pages are new or changed, so they
// don't have to wait for their next visit. Google does not take part; it reads the page list (sitemap.ts).
//
// Two kinds of pages go out:
// - the daily ones: the text of /fortune and of its 12 animals is new every day,
// - every other page of the page list once, after each change (its day in lib/seo/pageDates.ts is new).
//
// 보안은 다른 cron 과 동일: IP 레이트리밋 → timing-safe CRON_SECRET. INDEXNOW_KEY 미설정이면 no-op(선택 기능).
//
// Vercel cron: vercel.json, every day at 05:15 UTC. That is a quarter past midnight in New York (an hour later
// in summer), when the daily texts have just changed.

import { NextResponse } from 'next/server'
import { logger } from '@/lib/logger'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import {
  isIndexNowConfigured,
  markTold,
  pingIndexNow,
  untoldPages,
  type ChangedPage,
} from '@/lib/seo/indexnow'
import { ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import sitemap from '@/app/sitemap'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function validateCronSecret(request: Request): boolean {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    logger.error('[Cron indexnow] CRON_SECRET not set - rejecting request')
    return false
  }
  return timingSafeCompare(authHeader ?? '', `Bearer ${cronSecret}`)
}

/** Pages with a new text every day. */
function dailyPaths(): string[] {
  const paths = ['/fortune', ...ZODIAC_ANIMALS.map((a) => `/fortune/${a.slug}`)]
  // /ko 경로 프리픽스(proxy.ts 리라이트) 규약: 베어 경로 = en, /ko/... = ko.
  // 영어 전용(KO_ENABLED=false) 중엔 /ko 가 영어 URL 로 308 이라 베어 경로만 핑한다.
  return KO_ENABLED ? paths.flatMap((p) => [p, `/ko${p}`]) : paths
}

/** Pages of the page list whose last change has a day. */
function datedPages(): ChangedPage[] {
  return sitemap().flatMap(({ url, lastModified }) =>
    typeof lastModified === 'string' ? [{ path: new URL(url).pathname, day: lastModified }] : []
  )
}

async function handle(request: Request): Promise<NextResponse> {
  const ip = getClientIp(request.headers)
  const rl = await rateLimit(`cron:indexnow:${ip}`, { limit: 5, windowSeconds: 60 })
  if (!rl.allowed) {
    return createErrorResponse({
      code: ErrorCodes.RATE_LIMITED,
      locale: extractLocale(request),
      route: 'cron/indexnow',
    })
  }
  if (!validateCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (!isIndexNowConfigured()) {
    return NextResponse.json({ success: true, skipped: 'not_configured' })
  }
  const changed = await untoldPages(datedPages())
  const result = await pingIndexNow([...dailyPaths(), ...changed.map(({ path }) => path)])
  // Only what they took counts as told. After an error the same pages go out again the next night.
  if (result.ok) await markTold(changed)
  // 핑 실패는 best-effort — 크론 자체는 성공으로 끝내되 결과를 그대로 싣는다
  // (Vercel 크론 재시도로 해결될 문제가 아니고, 다음 날 다시 시도된다).
  return NextResponse.json({ success: true, ...result, changed: changed.length })
}

export async function GET(request: Request) {
  return handle(request)
}
export async function POST(request: Request) {
  return handle(request)
}
