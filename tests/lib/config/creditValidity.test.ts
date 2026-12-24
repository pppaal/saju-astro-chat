/**
 * How long credits last: one table per kind of credit, and the end of a lot as people see it.
 * Calendar months follow the server clock, so dates are built and compared in local time.
 */
import { describe, expect, it } from 'vitest'
import {
  BONUS_GRANT_VALIDITY_MONTHS,
  FREE_CREDIT_VALIDITY_DAYS,
  PURCHASED_CREDIT_VALIDITY_MONTHS,
  addCalendarMonths,
  creditEndsAt,
  creditExpiresAt,
} from '@/lib/config/creditValidity'

function local(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

describe('credit validity constants', () => {
  it('bought credits 12 months, sign-up credits 90 days, other gifts 3 months', () => {
    expect(PURCHASED_CREDIT_VALIDITY_MONTHS).toBe(12)
    expect(FREE_CREDIT_VALIDITY_DAYS).toBe(90)
    expect(BONUS_GRANT_VALIDITY_MONTHS).toBe(3)
  })
})

describe('addCalendarMonths', () => {
  it('does not change its input', () => {
    const from = new Date(2027, 0, 31, 10, 30)
    const before = from.getTime()
    addCalendarMonths(from, 12)
    expect(from.getTime()).toBe(before)
  })

  it('keeps the day and the time of day', () => {
    expect(local(addCalendarMonths(new Date(2027, 2, 15, 9, 5), 12))).toBe('2028-03-15 09:05')
    expect(local(addCalendarMonths(new Date(2028, 2, 15, 9, 5), -12))).toBe('2027-03-15 09:05')
  })

  it.each([
    ['31 January to 31 January', new Date(2027, 0, 31, 8, 0), 12, '2028-01-31 08:00'],
    ['29 February runs over to 1 March', new Date(2028, 1, 29, 8, 0), 12, '2029-03-01 08:00'],
    ['30 November + 3 runs over to 1 March', new Date(2027, 10, 30, 8, 0), 3, '2028-03-01 08:00'],
  ])('%s', (_name, from, months, want) => {
    expect(local(addCalendarMonths(from, months))).toBe(want)
  })
})

describe('creditExpiresAt', () => {
  const day = new Date(2027, 0, 15, 12, 0)

  it('a bought pack lasts 12 months', () => {
    expect(local(creditExpiresAt('purchase', day))).toBe('2028-01-15 12:00')
  })

  it('the sign-up credits last 90 days', () => {
    expect(creditExpiresAt('signup', day).getTime() - day.getTime()).toBe(90 * 86_400_000)
  })

  it.each(['referral', 'promotion', 'gift'] as const)('%s credits last 3 months', (source) => {
    expect(local(creditExpiresAt(source, day))).toBe('2027-04-15 12:00')
  })
})

describe('creditEndsAt — the end of a lot that already exists', () => {
  const createdAt = new Date(2026, 9, 10, 12, 0)
  const threeMonths = new Date(2027, 0, 10, 12, 0)
  const pack = { stripePaymentId: 'pi_1', createdAt, expiresAt: threeMonths, expired: false }

  it('a bought pack stored with an earlier end lasts 12 months from the purchase', () => {
    expect(local(creditEndsAt(pack))).toBe('2027-10-10 12:00')
  })

  it('a later stored end is never shortened', () => {
    const later = new Date(2028, 0, 1)
    expect(creditEndsAt({ ...pack, expiresAt: later })).toEqual(later)
  })

  it('credits nobody paid for keep their stored end', () => {
    expect(creditEndsAt({ ...pack, stripePaymentId: null })).toEqual(threeMonths)
  })

  it('a pack marked as over keeps its stored end', () => {
    expect(creditEndsAt({ ...pack, expired: true })).toEqual(threeMonths)
  })
})
