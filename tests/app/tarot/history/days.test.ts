import { describe, expect, it } from 'vitest'
import { byMonth, fullDay, shortDay } from '@/app/tarot/history/days'
import type { SavedTarotReading } from '@/app/tarot/history/historyClientUtils'

const at = (...parts: [number, number, number, number?, number?]) => new Date(...parts).getTime()

describe('the day of a saved reading', () => {
  const now = new Date(2026, 11, 23, 0, 30)

  it('says today and yesterday by the calendar, not by hours', () => {
    expect(shortDay(at(2026, 11, 23, 0, 5), 'en', now)).toBe('Today')
    expect(shortDay(at(2026, 11, 22, 23, 50), 'en', now)).toBe('Yesterday')
    expect(shortDay(at(2026, 11, 22, 23, 50), 'ko', now)).toBe('어제')
  })

  it('says the date for everything older', () => {
    expect(shortDay(at(2026, 11, 4, 12), 'en', now)).toBe('Dec 4')
    expect(shortDay(at(2026, 11, 4, 12), 'ko', now)).toBe('12월 4일')
    expect(fullDay(at(2026, 11, 4, 12), 'en')).toBe('December 4, 2026')
    expect(fullDay(at(2026, 11, 4, 12), 'ko')).toBe('2026년 12월 4일')
  })
})

describe('byMonth', () => {
  const reading = (id: string, timestamp: number) => ({ id, timestamp }) as SavedTarotReading

  it('keeps the order and starts a new group with every month', () => {
    const months = byMonth(
      [
        reading('a', at(2026, 11, 20)),
        reading('b', at(2026, 11, 1)),
        reading('c', at(2025, 11, 9)),
      ],
      'en'
    )
    expect(months.map(({ title, readings }) => [title, readings.map(({ id }) => id)])).toEqual([
      ['December 2026', ['a', 'b']],
      ['December 2025', ['c']],
    ])
  })
})
