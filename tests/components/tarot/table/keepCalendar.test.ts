import { describe, expect, it } from 'vitest'
import { dayFrom, daysAfter, dayWords, monthAfter, ymdOf } from '@/components/tarot/table/days'
import { lookBackIcs } from '@/components/tarot/table/keepCalendar'

const NOW = new Date('2026-12-23T18:30:00Z')

describe('days', () => {
  it('counts across a month, a year and a short month', () => {
    expect(ymdOf(daysAfter(new Date(2026, 11, 23), 14))).toBe('2027-01-06')
    expect(ymdOf(monthAfter(new Date(2027, 0, 31)))).toBe('2027-02-28')
    expect(ymdOf(monthAfter(new Date(2026, 11, 23)))).toBe('2027-01-23')
  })

  it('knows a day that does not exist', () => {
    expect(dayFrom('2027-02-30')).toBeNull()
    expect(dayFrom('soon')).toBeNull()
    expect(dayWords(dayFrom('2027-01-06') as Date, 'en')).toBe('January 6')
    expect(dayWords(dayFrom('2027-01-06') as Date, 'ko')).toBe('1월 6일')
  })
})

describe('the calendar file', () => {
  const file = (line: string, lang: 'en' | 'ko' = 'en') =>
    lookBackIcs({ on: dayFrom('2027-01-06') as Date, line, lang, id: 'turn-1' }, NOW)
  const unfold = (text: string) => text.replace(/\r\n[ \t]/g, '')

  it('is one all-day event with a nudge in the morning', () => {
    const lines = unfold(file('')).split('\r\n')
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(1)
    expect(lines).toEqual(
      expect.arrayContaining([
        'UID:tarot-turn-1@destinypal.com',
        'DTSTAMP:20261223T183000Z',
        'DTSTART;VALUE=DATE:20270106',
        'DTEND;VALUE=DATE:20270107',
        'SUMMARY:Look back at your cards',
        'TRIGGER:PT9H',
      ])
    )
  })

  it('carries the line someone wrote for themselves, escaped, and says nothing about it in the title', () => {
    const text = unfold(file('I sleep; and I’m fine, really\nthat’s it'))
    expect(text).toContain(
      'You’d know it was right if: I sleep\\; and I’m fine\\, really\\nthat’s it'
    )
    expect(text.match(/^SUMMARY:.*$/m)?.[0]).toBe('SUMMARY:Look back at your cards')
    expect(unfold(file(''))).not.toContain('right if')
    expect(unfold(file('잘 잔다', 'ko'))).toContain('맞았다고 볼 기준: 잘 잔다')
  })
})
