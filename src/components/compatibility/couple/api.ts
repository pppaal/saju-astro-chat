/** The page's requests. Nothing is sent before the visitor presses a button. */
import { apiFetch } from '@/lib/api/ApiClient'
import type {
  CoupleDatesResponse,
  CoupleInviteView,
  CoupleReportRequest,
  CoupleReportResponse,
  CoupleShareRequest,
  CoupleShareResponse,
  CoupleUndoRequest,
} from '@/lib/compatibility/coupleReport/types'
import { logger } from '@/lib/logger'

/**
 * offline: no network. busy: too many requests. under18: not allowed for a link. gone: the link is not
 * there anymore. failed: anything else.
 */
export type Trouble = 'offline' | 'busy' | 'under18' | 'gone' | 'failed'
export type Answer<Data> =
  | { data: Data; trouble?: undefined }
  | { data?: undefined; trouble: Trouble }

const REPORT = '/api/compatibility/couple'
const DATES = `${REPORT}/dates`
const SHARE = `${REPORT}/share`

/** The dates take a few seconds; nobody waits longer than this for anything. */
const PATIENCE_MS = 30_000

async function call<Data>(method: string, url: string, body?: object): Promise<Answer<Data>> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), PATIENCE_MS)
  try {
    const res = await apiFetch(url, {
      method,
      signal: stop.signal,
      suppressAuthModal: true,
      ...(body && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })
    if (res.status === 429) return { trouble: 'busy' }
    if (res.status === 403) return { trouble: 'under18' }
    if (res.status === 404) return { trouble: 'gone' }
    const json = (await res.json().catch(() => null)) as { data?: Data } | null
    if (!res.ok || !json?.data) return { trouble: 'failed' }
    return { data: json.data }
  } catch (error) {
    logger.warn('[couple] request failed', error instanceof Error ? error.name : 'unknown')
    return { trouble: navigator.onLine === false ? 'offline' : 'failed' }
  } finally {
    clearTimeout(timer)
  }
}

export const fetchReport = (request: CoupleReportRequest) =>
  call<CoupleReportResponse>('POST', REPORT, request)

export const fetchDates = (request: CoupleReportRequest) =>
  call<CoupleDatesResponse>('POST', DATES, request)

export const makeLink = (request: CoupleShareRequest) =>
  call<CoupleShareResponse>('POST', SHARE, request)

/** Nothing else this tab knows about the link goes along. */
export const takeLinkBack = ({ token, undo }: CoupleUndoRequest) =>
  call<unknown>('DELETE', SHARE, { token, undo })

/** The signed-in visitor's own link for new people. */
export const fetchMyInvite = () =>
  call<{ referralUrl: string }>('POST', '/api/referral/create-code')

export const fetchInvite = (token: string) =>
  call<CoupleInviteView>('GET', `${SHARE}?token=${encodeURIComponent(token)}`)
