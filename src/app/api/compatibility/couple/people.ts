/** From a request to the two people of a report. */
import type {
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
  const byInvite = 'invite' in second
  const other = byInvite ? (await readInviter(second.invite, now))?.person : second
  return other
    ? { input: { kind, people: [first, other] }, options: { now, timeZone }, byInvite }
    : null
}
