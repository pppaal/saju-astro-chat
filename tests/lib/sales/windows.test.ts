import { describe, expect, it } from 'vitest'
import { easternDayStart, isInside, salesWindows, wholeDaysSince } from '@/lib/sales/windows'

const hours = (w: { from: string; to: string }) =>
  (Date.parse(w.to) - Date.parse(w.from)) / 3_600_000

describe('days in US Eastern time', () => {
  it.each([
    ['2027-01-02', '2027-01-02T05:00:00.000Z'],
    ['2026-07-04', '2026-07-04T04:00:00.000Z'],
    // The clocks go forward at two in the morning of 8 March and back at two in the morning of 1 November.
    ['2026-03-08', '2026-03-08T05:00:00.000Z'],
    ['2026-03-09', '2026-03-09T04:00:00.000Z'],
    ['2026-11-01', '2026-11-01T04:00:00.000Z'],
    ['2026-11-02', '2026-11-02T05:00:00.000Z'],
  ])('%s starts at %s', (day, start) => {
    expect(easternDayStart(day).toISOString()).toBe(start)
  })

  it('changes the day at midnight in New York, not in UTC', () => {
    const late = salesWindows(new Date('2027-01-06T04:59:00.000Z'))
    const early = salesWindows(new Date('2027-01-06T05:00:00.000Z'))
    expect(late.today.from).toBe('2027-01-05T05:00:00.000Z')
    expect(early.today.from).toBe('2027-01-06T05:00:00.000Z')
    expect(early.yesterday).toMatchObject({ from: late.today.from, to: early.today.from })
  })
})

describe('the windows', () => {
  const now = new Date('2026-07-15T18:30:00.000Z')
  const w = salesWindows(now)

  it('are whole days that have ended, and today so far', () => {
    expect(w.today).toMatchObject({ from: '2026-07-15T04:00:00.000Z', to: now.toISOString() })
    expect([w.yesterday, w.last7, w.prev7, w.last28].map(hours)).toEqual([24, 168, 168, 672])
    expect(w.last7.to).toBe(w.today.from)
    expect(w.last28.to).toBe(w.today.from)
    expect(w.prev7.to).toBe(w.last7.from)
  })

  it('are an hour shorter or longer when the clocks change inside', () => {
    expect(hours(salesWindows(new Date('2026-03-09T12:00:00Z')).yesterday)).toBe(23)
    expect(hours(salesWindows(new Date('2026-03-12T12:00:00Z')).last7)).toBe(167)
    expect(hours(salesWindows(new Date('2026-11-02T12:00:00Z')).yesterday)).toBe(25)
    expect(hours(salesWindows(new Date('2026-11-12T12:00:00Z')).prev7)).toBe(169)
    expect(hours(salesWindows(new Date('2026-11-12T12:00:00Z')).last28)).toBe(673)
  })

  it('hold their first moment and not their last', () => {
    expect(isInside(w.yesterday, new Date(w.yesterday.from))).toBe(true)
    expect(isInside(w.yesterday, new Date(w.yesterday.to))).toBe(false)
  })

  it('say when the buttons of the site were dead inside', () => {
    const marks = (at: string) =>
      Object.entries(salesWindows(new Date(at))).flatMap(([k, v]) => (v.deadButtons ? [k] : []))
    // 1 January 02:02 to 10:04 UTC is the evening of 31 December and the morning of 1 January in New York.
    expect(marks('2027-01-01T01:00:00Z')).toEqual([])
    expect(marks('2027-01-01T12:00:00Z')).toEqual(['today', 'yesterday', 'last7', 'last28'])
    expect(marks('2027-01-02T12:00:00Z')).toEqual(['yesterday', 'last7', 'last28'])
    expect(marks('2027-01-08T12:00:00Z')).toEqual(['last7', 'prev7', 'last28'])
    expect(marks('2027-02-20T12:00:00Z')).toEqual([])
  })
})

describe('whole days without a sale', () => {
  const now = new Date('2026-03-12T14:00:00.000Z')
  it.each([
    ['today', '2026-03-12T04:00:00.000Z', 0],
    ['yesterday', '2026-03-12T03:59:59.000Z', 0],
    ['the day before', '2026-03-11T03:59:59.000Z', 1],
    ['before the clocks changed', '2026-03-05T04:59:59.000Z', 7],
  ])('a sale %s', (_, at, days) => {
    expect(wholeDaysSince(new Date(at), now)).toBe(days)
  })
})
