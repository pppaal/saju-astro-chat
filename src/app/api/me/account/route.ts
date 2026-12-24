import { NextRequest } from 'next/server'
import {
  withApiMiddleware,
  createAuthenticatedGuard,
  apiSuccess,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { prisma } from '@/lib/db/prisma'
import { deleteAccount, StoreAwayError } from '@/lib/user/deleteAccount'
import { logger } from '@/lib/logger'

// Three stores one after the other, then the database, then a last look.
export const maxDuration = 120

// DELETE /api/me/account — deletes the signed-in member and what belongs to them.
// What goes, what stays and the order: src/lib/user/deleteAccount.ts.
//
// The body must repeat the account e-mail (or "DELETE" for an account without one), so a stray
// request cannot delete anything. The answer `deleted: true` comes only after the account is gone;
// SERVICE_UNAVAILABLE means that it is still there; after any error the button works again.
// A session that outlives its account may press again: the clean-up runs once more.
export const DELETE = withApiMiddleware(
  async (req: NextRequest, context: ApiContext) => {
    const userId = context.userId!

    let body: { confirm?: unknown } = {}
    try {
      body = await req.json()
    } catch {
      // empty/invalid body — treated as a failed confirmation below
    }
    const provided = typeof body.confirm === 'string' ? body.confirm.trim().toLowerCase() : ''

    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, image: true },
      })

      const email = user ? user.email : context.session?.user?.email
      const expected = (email || '').trim().toLowerCase() || 'delete'
      if (!provided || provided !== expected) {
        return apiError(ErrorCodes.VALIDATION_ERROR, 'Confirmation does not match')
      }

      await deleteAccount(userId, user?.image ?? null)
      return apiSuccess({ deleted: true })
    } catch (err) {
      if (err instanceof StoreAwayError) {
        return apiError(ErrorCodes.SERVICE_UNAVAILABLE, 'Not finished, the account is still there')
      }
      logger.error('Error deleting account:', err)
      return apiError(ErrorCodes.DATABASE_ERROR, 'Internal server error')
    }
  },
  createAuthenticatedGuard({
    route: '/api/me/account',
    limit: 5,
    windowSeconds: 60,
  })
)
