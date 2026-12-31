// The button of /admin/counselor-compare: eight prepared questions of made-up people to three versions of the counselor.
// GET            what stands where (?talk=<id>: its answers, ?file=1: everything as a file)
// POST start     somebody pressed the button; next: the open page asks for the next ones; choose: what was liked best
// Members, credits and the counselor on the site are not touched. The limit of the cost is kept in book.ts.
import { after, NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import {
  apiError,
  apiSuccess,
  createAdminGuard,
  ErrorCodes,
  withApiMiddleware,
  type ApiContext,
} from '@/lib/api/middleware'
import { round } from '@/lib/admin/counselorCompare/ask'
import { BookError, choose, goOn } from '@/lib/admin/counselorCompare/book'
import { LETTERS, MAX_USD, TALKS } from '@/lib/admin/counselorCompare/questions'
import { readFile, readTalk, readView } from '@/lib/admin/counselorCompare/view'
import { logAdminAction } from '@/lib/auth/adminAudit'
import { isClaudeAvailable } from '@/lib/llm/claude'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

// The open page looks every few seconds for as long as it is open, and each look keeps the counter of the limit alive
// (redis-rate-limit.ts renews its end every time). So the limit holds a whole day of looking.
const GUARD = createAdminGuard({ route: 'admin/counselor-compare', limit: 20_000 })

const letter = z.enum(LETTERS as ['가', '나', '다'])
const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.enum(['start', 'next']) }),
  z.object({
    action: z.literal('choose'),
    talk: z.enum(TALKS.map((t) => t.id) as [string, ...string[]]),
    best: z.union([letter, z.literal('same')]),
    good: z.array(letter).max(LETTERS.length),
  }),
])

const failed = (err: unknown) => {
  if (!(err instanceof BookError)) throw err
  logger.error('[admin/counselor-compare] no book', err)
  return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'no_book')
}

export const GET = withApiMiddleware<object>(async (req: NextRequest, _context: ApiContext) => {
  const asked = new URL(req.url).searchParams
  try {
    const talk = asked.get('talk')
    if (talk) return apiSuccess({ answers: await readTalk(talk) })
    if (asked.has('file')) {
      return new NextResponse(JSON.stringify(await readFile(), null, 1), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="answers.json"',
          'Cache-Control': 'no-store',
        },
      })
    }
    return apiSuccess({ compare: await readView() })
  } catch (err) {
    return failed(err)
  }
}, GUARD)

export const POST = withApiMiddleware(async (req: NextRequest, context: ApiContext) => {
  const started = Date.now()
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_payload')
  const wish = parsed.data
  try {
    if (wish.action === 'choose') {
      await choose(wish.talk, { best: wish.best, good: wish.good })
      return apiSuccess({ compare: await readView() })
    }
    if (!isClaudeAvailable()) return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'no_key')
    if (wish.action === 'start') {
      await goOn()
      await logAdminAction({
        adminEmail: context.session?.user?.email || 'unknown',
        adminUserId: context.userId ?? undefined,
        action: 'counselor.compare.start',
        targetType: 'counselor_compare',
        targetId: 'first',
        metadata: { maxUsd: MAX_USD },
        ipAddress: context.ip,
      })
    }
    const compare = await readView()
    if (compare.more) after(() => round(started))
    return apiSuccess({ compare })
  } catch (err) {
    return failed(err)
  }
}, GUARD)
