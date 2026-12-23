/**
 * POST /api/compatibility/couple/dates: the days and months for both. It takes seconds, because it
 * needs whole calendar months for two people, so the page asks for it after the report is there.
 */
import { apiError, apiSuccess, ErrorCodes, withApiMiddleware } from '@/lib/api/middleware'
import { buildDatesToStore, isRefused } from '@/lib/compatibility/coupleReport'
import type { CoupleDatesResponse } from '@/lib/compatibility/coupleReport/types'
import { anyUnder18 } from '@/lib/compatibility/minors'
import { readPeople } from '../people'
import { openToAll, readBody, reportRequestSchema } from '../request'
import { sealDates } from '../seal'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 30

export const POST = withApiMiddleware<CoupleDatesResponse>(
  async (req) => {
    const request = await readBody(req, reportRequestSchema)
    if (!request) return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_couple_request')
    const asked = await readPeople(request, new Date())
    if (!asked) return apiError(ErrorCodes.NOT_FOUND, 'invite_gone')
    const { input, options, byInvite } = asked
    if (isRefused(input, options)) return apiError(ErrorCodes.FORBIDDEN, 'under18')

    const { dates, stored } = await buildDatesToStore(input, options)
    const births = input.people.map(({ birthDate }) => birthDate)
    return apiSuccess({
      dates: byInvite ? stored : dates,
      sealed: anyUnder18(births, options) ? null : sealDates(stored, input),
    })
  },
  openToAll('/api/compatibility/couple/dates', 10)
)
