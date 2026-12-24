// src/lib/config/creditValidity.ts
// How long each kind of credit lasts (owner decisions of 30 November and 24 December 2026).
// The only place with these numbers: the granting code, the reading rules
// (src/lib/credits/lotValidity.ts) and the words on the pages all read them here. Locale JSON is
// pinned to them by tests/content/content-consistency.test.ts.
//
// No imports, so client components can use it without pulling in the database.

/** Bought credits (every paid pack, the first-purchase starter included): calendar months. */
export const PURCHASED_CREDIT_VALIDITY_MONTHS = 12

/** Free credits given at sign-up: days. */
export const FREE_CREDIT_VALIDITY_DAYS = 90

/** Friend bonuses and credits given by the team ('referral' | 'gift' | 'promotion'): months. */
export const BONUS_GRANT_VALIDITY_MONTHS = 3

const DAY_MS = 86_400_000

/** BonusCreditPurchase.source: where the credits came from. */
export type CreditGrantSource = 'purchase' | 'signup' | 'referral' | 'promotion' | 'gift'

/**
 * Adds calendar months to a copy of the date, in server local time. A day the target month does
 * not have runs over into the next one: 29 February 2028 + 12 months = 1 March 2029.
 */
export function addCalendarMonths(from: Date, months: number): Date {
  const d = new Date(from)
  d.setMonth(d.getMonth() + months)
  return d
}

/** The end of a new lot. `grantedAt` is the caller's "now". */
export function creditExpiresAt(source: CreditGrantSource, grantedAt: Date): Date {
  switch (source) {
    case 'purchase':
      return addCalendarMonths(grantedAt, PURCHASED_CREDIT_VALIDITY_MONTHS)
    case 'signup':
      return new Date(grantedAt.getTime() + FREE_CREDIT_VALIDITY_DAYS * DAY_MS)
    case 'referral':
    case 'promotion':
    case 'gift':
      return addCalendarMonths(grantedAt, BONUS_GRANT_VALIDITY_MONTHS)
  }
}

/**
 * The end of a lot that already exists, for showing it to people. A pack that was paid for lasts
 * its full time from the day of purchase even when an earlier end is stored; a stored later end
 * stays.
 */
export function creditEndsAt(lot: {
  stripePaymentId: string | null
  createdAt: Date
  expiresAt: Date
  expired: boolean
}): Date {
  if (!lot.stripePaymentId || lot.expired) return lot.expiresAt
  const full = addCalendarMonths(lot.createdAt, PURCHASED_CREDIT_VALIDITY_MONTHS)
  return full > lot.expiresAt ? full : lot.expiresAt
}
