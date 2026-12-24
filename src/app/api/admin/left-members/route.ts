/**
 * GET /api/admin/left-members
 *
 * How much is still stored for member numbers without an account (people who left). Admin only, read
 * only: numbers of rows and people, never who. Nothing is deleted here.
 */
import {
  apiError,
  apiSuccess,
  createAdminGuard,
  ErrorCodes,
  withApiMiddleware,
} from '@/lib/api/middleware'
import { countLeftMembers } from '@/lib/admin/leftMembers'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export const GET = withApiMiddleware(
  async () => {
    try {
      return apiSuccess(await countLeftMembers())
    } catch (err) {
      logger.error('[admin/left-members] error', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Could not count')
    }
  },
  createAdminGuard({ route: '/api/admin/left-members', limit: 6, windowSeconds: 60 })
)
