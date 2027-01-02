// src/app/api/cron/sales-ai/route.ts
//
// The daily run of the sales AI (src/lib/sales/run.ts): counts every day, thinks on Mondays and on every seventh day
// without a sale, and takes at most one written card. Money guard, limits and the stop switch are in there.
// Guarded like the other cron routes: rate limit per address, then CRON_SECRET in constant time.
//
// Vercel cron: vercel.json, daily 06:10 UTC, after midnight in New York, so that the day before has ended.

import { NextResponse } from 'next/server'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { logger } from '@/lib/logger'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { runSales } from '@/lib/sales/run'
import { timingSafeCompare } from '@/lib/security/timingSafe'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// One answer of the strong model at most, given up after 280 seconds.
export const maxDuration = 300
const CALL_DEADLINE_MS = 280_000

function isCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    logger.error('[Cron sales-ai] CRON_SECRET not set - rejecting request')
    return false
  }
  return timingSafeCompare(request.headers.get('authorization') ?? '', `Bearer ${secret}`)
}

export async function GET(request: Request) {
  const start = Date.now()
  const limit = await rateLimit(`cron:sales-ai:${getClientIp(request.headers)}`, {
    limit: 5,
    windowSeconds: 60,
  })
  if (!limit.allowed) {
    return createErrorResponse({
      code: ErrorCodes.RATE_LIMITED,
      locale: extractLocale(request),
      route: 'cron/sales-ai',
    })
  }
  if (!isCron(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const outcome = await runSales(new Date(start), { deadlineMs: start + CALL_DEADLINE_MS })
    return NextResponse.json({ success: true, outcome })
  } catch (error) {
    logger.error('[Cron sales-ai] failed', {
      error: error instanceof Error ? error.name : 'unknown',
    })
    return NextResponse.json({ success: false, error: 'sales_run_failed' }, { status: 500 })
  }
}
