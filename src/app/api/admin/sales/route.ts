// src/app/api/admin/sales/route.ts
//
// The page "매출 AI". GET gives the numbers and what the sales AI keeps; POST carries one button out and answers
// with what is kept now. Only "analyze" counts again, so stopping never waits for the database. Counting works without Redis, so the page never fails only because Redis is away.
// The lines in AdminAuditLog are written by store.ts and run.ts, next to the change they describe.

import { NextRequest } from 'next/server'
import { z } from 'zod'
import {
  apiError,
  apiSuccess,
  createAdminGuard,
  ErrorCodes,
  withApiMiddleware,
  type ApiContext,
  type ErrorCode,
} from '@/lib/api/middleware'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { loadSalesReport } from '@/lib/sales/report'
import { runSales } from '@/lib/sales/run'
import { readMonths, readSales, setStopped, undoChange } from '@/lib/sales/store'
import type { RunOutcome, SalesAction, SalesActor, SalesAnswer, SalesView } from '@/lib/sales/types'
import { readReach } from '@/lib/social/reach/numbers'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// "analyze" waits for one answer of the strong model.
export const maxDuration = 300
// The call is given up here, so that there is time left to count again and to answer.
const ANALYZE_DEADLINE_MS = 240_000

const GUARD = createAdminGuard({ route: 'admin/sales' })

const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('stop') }),
  z.object({ action: z.literal('start') }),
  z.object({ action: z.literal('analyze') }),
  z.object({ action: z.literal('undo'), id: z.string().min(1).max(100) }),
])

async function view(): Promise<SalesView> {
  const now = new Date()
  const [store, report, reach, months] = await Promise.all([
    readSales(now),
    loadSalesReport(now),
    readReach(28, now).catch(() => null),
    readMonths(),
  ])
  return { ...store, report, reach, months, yearOnSale: isYearReportEnabled() }
}

/** `words` is the key the page looks its sentence up with (src/app/admin/sales/words.ts). */
interface Refusal {
  code: ErrorCode
  words: string
}
const NOT_SAVED: Refusal = { code: ErrorCodes.SERVICE_UNAVAILABLE, words: 'not_saved' }

// 'looked', 'unread', 'no_money' and 'ai_failed' are no refusals: the run counted, and the view says how it ended.
const RUN_REFUSED: Partial<Record<RunOutcome, Refusal>> = {
  locked: { code: ErrorCodes.BAD_REQUEST, words: 'locked' },
  stopped: { code: ErrorCodes.BAD_REQUEST, words: 'stopped' },
  off: { code: ErrorCodes.BAD_REQUEST, words: 'off' },
  no_store: NOT_SAVED,
}
const UNDO_REFUSED = {
  done: undefined,
  moved_on: { code: ErrorCodes.BAD_REQUEST, words: 'moved_on' },
  not_found: { code: ErrorCodes.NOT_FOUND, words: 'not_found' },
  no_store: NOT_SAVED,
} satisfies Record<string, Refusal | undefined>

async function carryOut(
  body: SalesAction,
  by: SalesActor,
  now: Date
): Promise<Refusal | undefined> {
  switch (body.action) {
    case 'stop':
    case 'start':
      return (await setStopped(body.action === 'stop', by, now)) ? undefined : NOT_SAVED
    case 'undo':
      return UNDO_REFUSED[await undoChange(body.id, by, now)]
    case 'analyze':
      return RUN_REFUSED[
        await runSales(now, { asked: true, deadlineMs: now.getTime() + ANALYZE_DEADLINE_MS })
      ]
  }
}

export const GET = withApiMiddleware(async (_req: NextRequest, _context: ApiContext) => {
  return apiSuccess(await view())
}, GUARD)

export const POST = withApiMiddleware(async (req: NextRequest, context: ApiContext) => {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_payload')
  const by: SalesActor = {
    email: context.session?.user?.email || 'unknown',
    ...(context.userId ? { userId: context.userId } : {}),
  }
  const refused = await carryOut(parsed.data, by, new Date())
  if (refused) return apiError(refused.code, refused.words)
  const answer: SalesAnswer = parsed.data.action === 'analyze' ? await view() : await readSales()
  return apiSuccess(answer)
}, GUARD)
