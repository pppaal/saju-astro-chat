// Asks the prepared questions of the counselor comparison without anybody pressing the button (see
// src/lib/admin/counselorCompare). One run is one server function's worth of questions, so vercel.json calls it every few
// minutes. When all answers are there, or the limit of the cost is reached, a run does nothing. After a stop it goes on by
// itself only a few times. Can go, together with its lines in vercel.json, once the answers have been read.
import { NextResponse } from 'next/server'
import { round } from '@/lib/admin/counselorCompare/ask'
import { goOnAlone } from '@/lib/admin/counselorCompare/book'
import { readView } from '@/lib/admin/counselorCompare/view'
import { createErrorResponse, ErrorCodes } from '@/lib/api/errorHandler'
import { extractLocale } from '@/lib/api/middleware'
import { isClaudeAvailable } from '@/lib/llm/claude'
import { logger } from '@/lib/logger'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { timingSafeCompare } from '@/lib/security/timingSafe'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

const ROUTE = 'cron/counselor-compare'

export async function GET(request: Request): Promise<NextResponse> {
  const started = Date.now()
  const ip = getClientIp(request.headers)
  const { allowed } = await rateLimit(`cron:counselor-compare:${ip}`, {
    limit: 5,
    windowSeconds: 60,
  })
  if (!allowed) {
    return createErrorResponse({
      code: ErrorCodes.RATE_LIMITED,
      locale: extractLocale(request),
      route: ROUTE,
    })
  }
  const secret = process.env.CRON_SECRET
  if (!secret) logger.error(`[${ROUTE}] CRON_SECRET not set - rejecting request`)
  if (
    !secret ||
    !timingSafeCompare(request.headers.get('authorization') ?? '', `Bearer ${secret}`)
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!isClaudeAvailable()) return NextResponse.json({ success: true, skipped: 'not_configured' })

  try {
    const before = await readView()
    if (before.done < before.all && before.stop !== 'limit') {
      await goOnAlone()
      await round(started)
    }
    const { done, running, all, spentUsd, stop } = await readView()
    return NextResponse.json({ success: true, done, running, all, spentUsd, stop })
  } catch (err) {
    logger.error(`[${ROUTE}] failed`, err)
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  }
}
