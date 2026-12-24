/**
 * What this tab remembers, so that nothing is lost on "back", "forward" and reload: the form, and the
 * report on the screen. Only sessionStorage: it stays on this phone and goes away with the tab.
 */
import type {
  CoupleReport,
  CoupleReportRequest,
  SharedDates,
} from '@/lib/compatibility/coupleReport/types'
import { COUPLE_REPORT_VERSION } from '@/lib/compatibility/coupleReport/types'
import { EMPTY_DRAFT, type CoupleDraft } from './draft'

const FORM = 'destinypal:couple:form:v1'
const REPORT = 'destinypal:couple:report:v1'
const INVITE = 'destinypal:couple:invite:v1'
const THEIR_TICKS = 'destinypal:couple:ticks:v1'

/** A link this tab made. With `undo` it can be taken back. */
export interface MadeLink {
  token: string
  url: string
  undo: string
  /** The dates are behind it, too. They come later than the report. */
  dated: boolean
}

/** A link that waits for the other one's birthday. */
export interface InviteLink extends MadeLink {
  /** What the visitor had typed for it. After a change in the form it is not the right link anymore. */
  about: string
}

/** A finished report with all the page needs to go on with it. */
export interface Shown {
  report: CoupleReport
  request: CoupleReportRequest
  dates: SharedDates | null
  /** The same dates, signed by the server, to put behind a link. */
  sealed: string | null
  /** Line ids the visitor ticked. */
  ticked: string[]
  /** Links to this report, the newest last. */
  links: MadeLink[]
}

function read<Kept>(key: string, looksRight: (kept: Kept) => boolean): Kept | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(key) ?? 'null') as Kept | null
    return kept && looksRight(kept) ? kept : null
  } catch {
    return null
  }
}

function keep(key: string, value: object | null): void {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value))
    else sessionStorage.removeItem(key)
  } catch {
    // A private window may have no room for it. The page works without.
  }
}

export const readForm = () =>
  read<CoupleDraft>(
    FORM,
    ({ me, them }) => typeof me?.birthday === 'string' && typeof them?.birthday === 'string'
  )

export const keepForm = (draft: CoupleDraft) => keep(FORM, draft === EMPTY_DRAFT ? null : draft)

export const readShown = () =>
  read<Shown>(
    REPORT,
    ({ report, request, ticked, links }) =>
      report?.v === COUPLE_REPORT_VERSION &&
      Boolean(request?.first) &&
      Array.isArray(ticked) &&
      Array.isArray(links)
  )

export const keepShown = (shown: Shown | null) => keep(REPORT, shown)

/** The links of this tab that wait for the other one's birthday. */
export const readInvites = () => read<InviteLink[]>(INVITE, Array.isArray) ?? []

export const keepInvites = (links: InviteLink[]) => keep(INVITE, links)

/** What the sender of a link ticked, for a reload of the page behind that link. */
export const readTheirTicks = (page: string) =>
  read<{ page: string; ticks: string }>(
    THEIR_TICKS,
    (kept) => kept.page === page && typeof kept.ticks === 'string'
  )?.ticks

export const keepTheirTicks = (page: string, ticks: string) => keep(THEIR_TICKS, { page, ticks })
