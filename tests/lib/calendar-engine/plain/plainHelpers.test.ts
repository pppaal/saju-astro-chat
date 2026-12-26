/**
 * 쉬운 달력 순수 도우미 — 수월한 시간(시진) · 캘린더 파일(.ics) · 공휴일 · 기능 플래그.
 */
import { describe, it, expect } from 'vitest'
import type { ActiveSignal } from '@/lib/calendar-engine/types'
import {
  roundedClock,
  smootherHourBlocks,
  smootherHours,
} from '@/lib/calendar-engine/plain/smootherHours'
import { buildIcs, googleCalendarLink, icsEscape, icsFold } from '@/lib/calendar-engine/plain/ics'
import {
  holidaysInMonth,
  knownDays,
  knownDaysInMonth,
  koreanFixedHolidays,
  nthWeekday,
  usFederalHolidays,
} from '@/lib/calendar-engine/plain/publicHolidays'
import { calendarV2Enabled } from '@/lib/config/calendarV2'

function hour(
  stem: string,
  branch: string,
  start: string,
  end: string,
  polarity: number,
  extra: Record<string, string> = {}
): ActiveSignal {
  return {
    id: `saju.hour.${stem}${branch}.${start}`,
    source: 'saju',
    kind: 'pillar-sibsin',
    name: `${stem}${branch}`,
    polarity: polarity as ActiveSignal['polarity'],
    layer: 'hourly',
    active: { start: `2026-12-20T${start}:00+09:00`, end: `2026-12-20T${end}:00+09:00` },
    weight: 0.3,
    evidence: {
      detail: { hourStem: stem, hourBranch: branch, clockStart: start, clockEnd: end, ...extra },
    },
  } as unknown as ActiveSignal
}

describe('smoother hours', () => {
  const day = [
    hour('丙', '寅', '03:30', '05:30', 2), // 깨어 있는 시간 밖
    hour('丁', '卯', '05:30', '07:30', 1), // 07:00 전 시작
    hour('戊', '辰', '07:30', '09:30', 1),
    hour('己', '巳', '09:30', '11:30', 2),
    hour('庚', '午', '11:30', '13:30', -1),
    hour('辛', '未', '13:30', '15:30', 1),
    hour('壬', '申', '15:30', '17:30', 0),
    hour('癸', '酉', '17:30', '19:30', 1),
  ]

  it('keeps plus hours that start between 7 am and 10 pm, merges neighbours, max two blocks', () => {
    expect(smootherHourBlocks(day)).toEqual([
      ['07:30', '11:30'],
      ['13:30', '15:30'],
    ])
    expect(smootherHours(day, 'show', 'en')).toBe('7:30 am – 11:30 am and 1:30 pm – 3:30 pm')
  })

  it('shows nothing with fewer than two plus hours', () => {
    expect(smootherHours([hour('戊', '辰', '07:30', '09:30', 1)], 'show', 'en')).toBeNull()
    expect(smootherHours([], 'show', 'en')).toBeNull()
  })

  it('no birth time: shows the hours only when the helpful element is stable (mode show)', () => {
    // natalBalanceStability stable → 'show' (the windows come from the yongsin, not the hour pillar)
    expect(smootherHours(day, 'show', 'en')).toBe('7:30 am – 11:30 am and 1:30 pm – 3:30 pm')
    // unstable → 'dependsOnHour' → null; the sheet says 'Depends on your birth hour'
    expect(smootherHours(day, 'dependsOnHour', 'en')).toBeNull()
  })

  it('reads each hour pillar once (the midnight pillar can appear twice in a day)', () => {
    const twice = [
      hour('甲', '子', '07:30', '09:30', 1),
      hour('甲', '子', '21:30', '23:30', 1),
      hour('乙', '丑', '12:30', '14:30', 1),
    ]
    expect(smootherHourBlocks(twice)).toEqual([
      ['07:30', '09:30'],
      ['12:30', '14:30'],
    ])
  })

  it('uses the piece window for a split hour', () => {
    const split = [
      hour('戊', '辰', '07:30', '09:30', 1, {
        segment: 'b',
        pieceStart: '08:00',
        pieceEnd: '09:30',
      }),
      hour('己', '巳', '09:30', '11:30', 1),
    ]
    expect(smootherHourBlocks(split)).toEqual([['08:00', '11:30']])
  })

  it('rounds to the half hour', () => {
    expect(roundedClock('07:41', 'en')).toBe('7:30 am')
    expect(roundedClock('07:46', 'en')).toBe('8:00 am')
    expect(roundedClock('12:10', 'en')).toBe('12:00 pm')
    expect(roundedClock('13:31', 'ko')).toBe('오후 1:30')
  })

  it('is pure', () => {
    const before = JSON.stringify(day)
    smootherHours(day, 'show', 'en')
    expect(JSON.stringify(day)).toBe(before)
  })
})

describe('calendar file (.ics)', () => {
  const note = {
    iso: '2026-12-20',
    title: 'Best day · DestinyPal',
    lines: [
      'Your top day, compared with your other days in December.',
      'Good for: steady work that adds up; checking the details carefully.',
      'A reading is a tendency, not a promise.',
    ],
  }

  it('writes all-day, transparent events with CRLF lines of at most 75 octets', () => {
    const ics = buildIcs([note], '2026-12-11')
    expect(ics.endsWith('\r\n')).toBe(true)
    expect(ics).toContain('DTSTART;VALUE=DATE:20261220')
    expect(ics).toContain('DTEND;VALUE=DATE:20261221')
    expect(ics).toContain('DTSTAMP:20261211T000000Z')
    expect(ics).toContain('TRANSP:TRANSPARENT')
    const enc = new TextEncoder()
    for (const line of ics.split('\r\n')) expect(enc.encode(line).length).toBeLessThanOrEqual(75)
    expect(ics.replace(/\r\n /g, '')).toContain(
      'DESCRIPTION:Your top day\\, compared with your other days in December.\\nGood for: steady work that adds up\\; checking'
    )
  })

  it('crosses year ends and is deterministic', () => {
    const a = buildIcs([{ ...note, iso: '2026-12-31' }], '2026-12-11')
    expect(a).toContain('DTEND;VALUE=DATE:20270101')
    expect(buildIcs([note], '2026-12-11')).toBe(buildIcs([note], '2026-12-11'))
  })

  it('never carries birth details (it takes none)', () => {
    const ics = buildIcs([note], '2026-12-11')
    expect(ics).not.toMatch(/1995|06:40|Seoul|BIRTH/i)
  })

  it('folds multibyte text without splitting a character', () => {
    const long = `SUMMARY:${'최고의 날 '.repeat(20)}`
    const folded = icsFold(long)
    expect(folded.replace(/\r\n /g, '')).toBe(long)
    const enc = new TextEncoder()
    for (const line of folded.split('\r\n')) expect(enc.encode(line).length).toBeLessThanOrEqual(75)
  })

  it('escapes TEXT values', () => {
    expect(icsEscape('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne')
  })

  it('builds a Google Calendar all-day template link', () => {
    const url = new URL(googleCalendarLink(note))
    expect(url.origin).toBe('https://calendar.google.com')
    expect(url.searchParams.get('action')).toBe('TEMPLATE')
    expect(url.searchParams.get('dates')).toBe('20261220/20261221')
    expect(url.searchParams.get('text')).toBe(note.title)
    // 성장 계획 #2 — 설명 끝에 되돌아오는 링크 한 줄(share/icsBacklink).
    expect(url.searchParams.get('details')).toBe(
      `${note.lines.join('\n')}\n\nYour full month: destinypal.com/calendar?utm_source=ics`
    )
  })
})

describe('public holidays', () => {
  it('computes US federal holidays by rule', () => {
    const y26 = Object.fromEntries(usFederalHolidays(2026).map((h) => [h.key, h.iso]))
    expect(y26.thanksgiving).toBe('2026-11-26')
    expect(y26.labor).toBe('2026-09-07')
    expect(y26.memorial).toBe('2026-05-25')
    expect(y26.columbus).toBe('2026-10-12')
    const y27 = Object.fromEntries(usFederalHolidays(2027).map((h) => [h.key, h.iso]))
    expect(y27.mlk).toBe('2027-01-18')
    expect(y27.presidents).toBe('2027-02-15')
    expect(y27.memorial).toBe('2027-05-31')
  })

  it('nthWeekday handles first and last', () => {
    expect(nthWeekday(2026, 9, 1, 1)).toBe(7)
    expect(nthWeekday(2027, 5, 1, -1)).toBe(31)
  })

  it('picks the holiday set by screen locale', () => {
    expect(holidaysInMonth(2026, 12, 'en').map((h) => h.key)).toEqual(['christmas'])
    expect(holidaysInMonth(2027, 1, 'en').map((h) => h.key)).toEqual(['newYear', 'mlk'])
    expect(holidaysInMonth(2026, 10, 'ko').map((h) => h.key)).toEqual(['krFoundation', 'krHangul'])
    expect(koreanFixedHolidays(2026)).toHaveLength(8)
  })

  it('knows the dates everybody knows, and never lists them as public holidays', () => {
    const y27 = Object.fromEntries(knownDays(2027, 'en').map((h) => [h.key, h.iso]))
    expect(y27).toEqual({
      valentine: '2027-02-14',
      mothersDay: '2027-05-09',
      fathersDay: '2027-06-20',
      halloween: '2027-10-31',
      christmasEve: '2027-12-24',
      newYearsEve: '2027-12-31',
    })
    expect(knownDaysInMonth(2026, 12, 'en').map((h) => h.key)).toEqual([
      'christmasEve',
      'newYearsEve',
    ])
    expect(knownDaysInMonth(2027, 5, 'ko').map((h) => h.key)).toEqual(['krParents'])
    const off = new Set(
      [...usFederalHolidays(2027), ...koreanFixedHolidays(2027)].map((h) => h.iso)
    )
    for (const L of ['en', 'ko'] as const)
      for (const h of knownDays(2027, L)) expect(off.has(h.iso), h.key).toBe(false)
  })
})

describe('CALENDAR_V2 flag', () => {
  it('is on by default and for any value other than off / 0 / false (the kill switch)', () => {
    expect(calendarV2Enabled({})).toBe(true)
    for (const v of ['', 'on', 'ON', ' on ', '1', 'true', 'True', 'yes', 'enabled', 'offf']) {
      expect(calendarV2Enabled({ CALENDAR_V2: v })).toBe(true)
    }
    for (const v of ['off', 'OFF', ' off ', '0', 'false', 'False', ' FALSE']) {
      expect(calendarV2Enabled({ CALENDAR_V2: v })).toBe(false)
    }
  })
})
