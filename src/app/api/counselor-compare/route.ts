// The answers of the counselor comparison, for reading them outside the admin screen. Only made-up people and what the AI
// answered them: nothing about members. Reads and nothing else: it cannot ask, choose or spend. Whoever has no key gets
// the same answer as for an address that does not exist. Can go once the answers have been read.
import { createHash } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { apiError, createSimpleGuard, ErrorCodes, withApiMiddleware } from '@/lib/api/middleware'
import { BookError } from '@/lib/admin/counselorCompare/book'
import { readFile, readView } from '@/lib/admin/counselorCompare/view'
import { timingSafeCompare } from '@/lib/security/timingSafe'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** SHA-256 of the key: 32 random bytes that are written down nowhere in this repository. */
const KEY_SHA256 = 'f92819d1a45e1141653bccee08f521e460d6727dd8712e9fcd54bfc3eeec9d15'

export const GET = withApiMiddleware<object>(
  async (req: NextRequest) => {
    const key = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '')
    if (!timingSafeCompare(createHash('sha256').update(key).digest('hex'), KEY_SHA256)) {
      return apiError(ErrorCodes.NOT_FOUND)
    }
    try {
      const { done, running, all, stop, more } = await readView()
      return NextResponse.json(
        { done, running, all, stop, more, ...(await readFile()) },
        { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } }
      )
    } catch (err) {
      if (err instanceof BookError) return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'no_book')
      throw err
    }
  },
  createSimpleGuard({ route: 'counselor-compare', limit: 20 })
)
