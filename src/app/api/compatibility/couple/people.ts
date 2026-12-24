/** From a request to the two people of a report. */
import type {
  CoupleKind,
  CoupleReportInput,
  CoupleReportOptions,
  CoupleReportRequest,
} from '@/lib/compatibility/coupleReport/types'
import { readInviter } from './links'

export interface Asked {
  input: CoupleReportInput
  options: CoupleReportOptions
  /** The other one came by invite. That birthday stays here, and no part of the answer gives it away. */
  byInvite: boolean
}

/** Null when the invite is gone. */
export async function readPeople(
  { kind, first, second, timeZone }: CoupleReportRequest,
  now: Date
): Promise<Asked | null> {
  const options = { now, timeZone }
  if (!('invite' in second)) {
    return { input: { kind, people: [first, second] }, options, byInvite: false }
  }
  const inviter = await readInviter(second.invite, now)
  if (!inviter) return null
  const people = [first, inviter.person] as [typeof first, typeof first]
  return { input: { kind: kindFor(kind, inviter.kind), people }, options, byInvite: true }
}

/**
 * The friend can always ask for the friends version. Anything else is what the sender said, so that
 * nobody gets "a crush" or "married" written about somebody who asked for something else.
 */
function kindFor(asked: CoupleKind, sender: CoupleKind | null): CoupleKind {
  if (asked === 'friends') return asked
  // A link of the old report did not say it, and an invite was never about a crush.
  return sender ?? (asked === 'crush' ? 'friends' : asked)
}
