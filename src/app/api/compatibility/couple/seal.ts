/**
 * Our signature under the dates. They take seconds to work out, so the page hands them back when a
 * link is made. The signature shows that they are ours, unchanged, and belong to these two people.
 */
import { createHmac } from 'crypto'
import type {
  CouplePersonInput,
  CoupleReportInput,
  StoredCoupleReport,
} from '@/lib/compatibility/coupleReport/types'
import { timingSafeCompare } from '@/lib/security/timingSafe'

type StoredDates = NonNullable<StoredCoupleReport['dates']>

const PURPOSE = 'destinypal/couple-dates/v1'
const SECRET_LENGTH = 16

/** One of the server's secrets, turned into a key that is good for nothing but this. */
function sealKey(): Buffer | null {
  const { NEXTAUTH_SECRET, AUTH_SECRET, TOKEN_ENCRYPTION_KEY } = process.env
  const secret = [NEXTAUTH_SECRET, AUTH_SECRET, TOKEN_ENCRYPTION_KEY].find(
    (value) => (value?.trim().length ?? 0) >= SECRET_LENGTH
  )
  return secret ? createHmac('sha256', secret).update(PURPOSE).digest() : null
}

/** Whom the dates are about. Goes into the signature, never into the sealed text. */
const person = ({ name, birthDate, birthTime, place }: CouplePersonInput) => [
  name ?? null,
  birthDate,
  birthTime ?? null,
  place ? [place.latitude, place.longitude, place.timeZone] : null,
]

function sign(text: string, { kind, people }: CoupleReportInput): string | null {
  const key = sealKey()
  const about = JSON.stringify([kind, ...people.map(person)])
  return key && createHmac('sha256', key).update(`${about}\n${text}`).digest('base64url')
}

export function sealDates(dates: StoredDates, input: CoupleReportInput): string | null {
  const text = Buffer.from(JSON.stringify(dates)).toString('base64url')
  const signature = sign(text, input)
  return signature && `${text}.${signature}`
}

/** Null for a string that isn't ours, was changed, or was made for two other people. */
export function openDates(
  sealed: string | null | undefined,
  input: CoupleReportInput
): StoredDates | null {
  const [text, signature] = sealed?.split('.') ?? []
  if (!text || !signature) return null
  const expected = sign(text, input)
  if (!expected || !timingSafeCompare(signature, expected)) return null
  return JSON.parse(Buffer.from(text, 'base64url').toString()) as StoredDates
}
