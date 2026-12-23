import { describe, expect, it } from 'vitest'
import { dayText, listText, monthText, rangeText, timeText } from '@/lib/zodiacYear/format'
import { yearFor } from '@/lib/zodiacYear/yearFor'

/** Blanks that don't break look like any other to a reader. */
const plain = (text: string) => text.replace(/\u00a0/g, ' ')

describe('days and times as text', () => {
  it('writes days in English and Korean', () => {
    const style = { weekday: true, year: true }
    expect(plain(dayText('2027-02-03', 'en', style))).toBe('Wednesday, February 3, 2027')
    expect(dayText('2027-02-03', 'ko', style)).toBe('2027년 2월 3일 수요일')
    expect(plain(dayText('2028-01-05', 'en', { short: true, weekday: true }))).toBe('Wed, Jan 5')
  })

  it('writes noon and midnight the way people do', () => {
    const en = ['00:56', '11:59', '12:30', '20:46'].map((time) => plain(timeText({ time }, 'en')))
    expect(en).toEqual(['12:56 a.m.', '11:59 a.m.', '12:30 p.m.', '8:46 p.m.'])
    expect(timeText({ time: '00:56' }, 'ko')).toBe('오전 12시 56분')
    expect(timeText({ time: '20:46' }, 'ko')).toBe('오후 8시 46분')
  })

  it('writes ranges and lists', () => {
    const year = { first: '1996-02-19', last: '1997-02-06' }
    expect(plain(rangeText(year, 'en', { short: true, year: true }))).toBe(
      'Feb 19, 1996 to Feb 6, 1997'
    )
    expect(rangeText(year, 'ko', { year: true })).toBe('1996년 2월 19일 ~ 1997년 2월 6일')
    expect(listText(['April', 'August', 'January 2028'], 'en')).toBe(
      'April, August and January 2028'
    )
    expect(listText(['June'], 'en')).toBe('June')
  })

  it('names the year of a month only when it isn’t the page’s', () => {
    expect(monthText('2027-08-07', 'en', 2027)).toBe('August')
    expect(monthText('2028-01-05', 'en', 2027)).toBe('January 2028')
    expect(monthText('2028-01-05', 'ko', 2027)).toBe('2028년 1월')
  })
})

describe('the year the pages show', () => {
  it('is 2027 as long as nothing newer is written', () => {
    for (const now of ['2026-12-23T12:00:00Z', '2027-06-01T00:00:00Z', '2027-12-01T06:00:00Z'])
      expect(yearFor(new Date(now))).toEqual({ year: 2027, over: false })
  })

  it('is over from the minute the saju year ends', () => {
    expect(yearFor(new Date('2028-02-04T07:30:00Z')).over).toBe(false)
    expect(yearFor(new Date('2028-02-04T07:32:00Z'))).toEqual({ year: 2027, over: true })
  })
})
