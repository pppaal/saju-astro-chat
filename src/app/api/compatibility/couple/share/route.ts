/**
 * /api/compatibility/couple/share
 *   POST    a link to the finished report, or an invite "add your birthday". With `again` the dates
 *           go behind a report link that was made before they were there
 *   GET     what a friend's browser may know about an invite: a first name and what the two are
 *   DELETE  takes a link back
 *
 * The report behind a link is written here again from the two births, so no text of a browser is ever
 * stored, and the births themselves are not stored with it. Nothing is stored for anybody under 18.
 */
import {
  apiError,
  apiSuccess,
  ErrorCodes,
  withApiMiddleware,
  type ApiContext,
} from '@/lib/api/middleware'
import {
  buildCoupleReport,
  inputToStore,
  isRefused,
  reportToStore,
} from '@/lib/compatibility/coupleReport'
import type {
  CoupleInviteView,
  CoupleShareRequest,
  CoupleShareResponse,
} from '@/lib/compatibility/coupleReport/types'
import { isUnder18 } from '@/lib/compatibility/minors'
import { logger } from '@/lib/logger'
import { recordCounter } from '@/lib/metrics/index'
import { bumpShareCreated } from '@/lib/metrics/shareCounts'
import { siteBaseUrl } from '@/lib/tarot/shareLink'
import { deleteLink, readInviter, renewReport, saveLink, type NewLink } from '../links'
import { readPeople } from '../people'
import { openToAll, readBody, shareRequestSchema, tokenSchema, undoRequestSchema } from '../request'
import { openDates } from '../seal'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const ROUTE = '/api/compatibility/couple/share'
const TOO_YOUNG = 'under18'
const GONE = 'invite_gone'

export const POST = withApiMiddleware<CoupleShareResponse>(
  async (req, context: ApiContext) => {
    const request = await readBody(req, shareRequestSchema)
    if (!request) return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_couple_request')
    const now = new Date()
    const link =
      request.what === 'invite' ? inviteLink(request, now) : await reportLink(request, now)
    if (link === TOO_YOUNG) return apiError(ErrorCodes.FORBIDDEN, TOO_YOUNG)
    if (link === GONE) return apiError(ErrorCodes.NOT_FOUND, GONE)

    // No new link, so nothing is counted a second time.
    if (request.what === 'result' && request.again && link.kind === 'couple') {
      return (await renewReport(request.again, link))
        ? apiSuccess({ ...request.again, url: addressOf(link, request.again.token) })
        : apiError(ErrorCodes.NOT_FOUND, 'link_not_renewed')
    }

    const saved = await saveLink(link)
    if (!saved) {
      logger.error('[compatibility/couple/share] link not stored')
      return apiError(ErrorCodes.INTERNAL_ERROR, 'share_create_failed')
    }
    recordCounter('compatibility.share.created', 1, { source: context.userId ? 'user' : 'guest' })
    await bumpShareCreated('compatibility')

    return apiSuccess({ ...saved, url: addressOf(link, saved.token) })
  },
  openToAll(ROUTE, 12)
)

const addressOf = ({ kind }: NewLink, token: string) =>
  `${siteBaseUrl()}${kind === 'couple' ? '/r/' : '/compatibility/free?invite='}${token}`

type InviteRequest = Extract<CoupleShareRequest, { what: 'invite' }>
type ReportRequest = Extract<CoupleShareRequest, { what: 'result' }>

function inviteLink({ kind, person }: InviteRequest, now: Date): NewLink | typeof TOO_YOUNG {
  if (isUnder18(person.birthDate, { now })) return TOO_YOUNG
  return { v: 1, kind: 'couple-invite', relation: kind, person }
}

async function reportLink(
  { sealedDates, again: _again, ...request }: ReportRequest,
  now: Date
): Promise<NewLink | typeof TOO_YOUNG | typeof GONE> {
  const asked = await readPeople(request, now)
  if (!asked) return GONE
  const { input, options } = asked
  if (isRefused(input, options)) return TOO_YOUNG
  const written = await buildCoupleReport(inputToStore(input), options)
  const report = reportToStore(written, openDates(sealedDates, input))
  return report ? { v: 1, kind: 'couple', report, from: written.you ?? 0 } : TOO_YOUNG
}

export const GET = withApiMiddleware<CoupleInviteView>(
  async (req) => {
    const { success, data: token } = tokenSchema.safeParse(req.nextUrl.searchParams.get('token'))
    const inviter = success ? await readInviter(token, new Date()) : null
    return apiSuccess({
      invite: inviter && { name: inviter.person.name ?? null, kind: inviter.kind },
    })
  },
  openToAll(`${ROUTE}:invite`, 60)
)

export const DELETE = withApiMiddleware<{ deleted: true }>(
  async (req) => {
    const request = await readBody(req, undoRequestSchema)
    if (!request) return apiError(ErrorCodes.VALIDATION_ERROR, 'invalid_undo_request')
    const gone = await deleteLink(request.token, request.undo)
    return gone ? apiSuccess({ deleted: true }) : apiError(ErrorCodes.NOT_FOUND, 'link_not_deleted')
  },
  openToAll(`${ROUTE}:undo`, 12)
)
