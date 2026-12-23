/**
 * POST /api/compatibility/couple: the free couple report for two births. Fast, without the dates.
 * Nothing is stored and no birth is written to a log.
 */
import { apiError, apiSuccess, ErrorCodes, withApiMiddleware } from '@/lib/api/middleware'
import { buildCoupleReport, isRefused, withoutDayNote } from '@/lib/compatibility/coupleReport'
import { COUPLE_NOTICES } from '@/lib/compatibility/coupleReport/notices'
import type { CoupleReportResponse } from '@/lib/compatibility/coupleReport/types'
import { readPeople } from './people'
import { openToAll, readBody, reportRequestSchema } from './request'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export const POST = withApiMiddleware<CoupleReportResponse>(
  async (req) => {
    const request = await readBody(req, reportRequestSchema)
    if (!request) return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_couple_request')
    const asked = await readPeople(request, new Date())
    if (!asked) return apiError(ErrorCodes.NOT_FOUND, 'invite_gone')
    const { input, options, byInvite } = asked
    if (isRefused(input, options)) {
      return apiSuccess({ refused: { why: 'under18', text: COUPLE_NOTICES.refusedUnder18 } })
    }
    const report = await buildCoupleReport(input, options)
    return apiSuccess({ report: byInvite ? withoutDayNote(report) : report })
  },
  openToAll('/api/compatibility/couple', 30)
)
