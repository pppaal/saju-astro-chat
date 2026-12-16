/**
 * 신년 리포트 v3 달력 파일(.ics) — RFC 5545 이스케이프 · 75옥텟 줄 접기(한글 포함) · 종일/시각 일정 ·
 * Google 캘린더 템플릿 링크.
 *
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import {
  buildIcs,
  googleCalendarUrl,
  icsDate,
  icsEscape,
  icsFold,
  icsUtc,
  type IcsEvent,
} from '@/lib/destiny/yearReport/ics'

const STAMP = '20270120T000000Z'
const DAY: IcsEvent = {
  uid: 'ckrep0001-kd04-2027@destinypal.com',
  title: 'How you come across (DestinyPal 2027)',
  desc: 'Line one, with a comma; and a semicolon.\nSecond line \\ backslash.',
  allDay: true,
  start: '20270213',
  end: '20270214',
  file: 'destinypal-2027-feb-13.ics',
}
const TIMED: IcsEvent = {
  uid: 'ckrep0001-kd01-2027@destinypal.com',
  title: 'Your Korean new year (DestinyPal 2027)',
  desc: 'The saju year turns.',
  allDay: false,
  start: icsUtc('2027-02-04T00:46:00Z'),
  end: icsUtc('2027-02-04T00:46:00Z', 60),
  file: 'destinypal-2027-feb-3.ics',
}

const utf8 = (s: string) => new TextEncoder().encode(s).length

describe('ics helpers', () => {
  it('dates and UTC instants', () => {
    expect(icsDate('2027-02-13')).toBe('20270213')
    expect(icsUtc('2027-02-04T00:46:12.345Z')).toBe('20270204T004612Z')
    expect(icsUtc('2027-02-04T23:30:00Z', 60)).toBe('20270205T003000Z')
  })

  it('escapes TEXT values', () => {
    expect(icsEscape('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne')
  })

  it('folds at 75 octets without splitting a multibyte character', () => {
    const line = `DESCRIPTION:${'사주와 별이 만나는 날 '.repeat(12)}`
    const folded = icsFold(line)
    const parts = folded.split('\r\n')
    expect(parts.length).toBeGreaterThan(1)
    for (const p of parts) expect(utf8(p)).toBeLessThanOrEqual(75)
    for (const p of parts.slice(1)) expect(p.startsWith(' ')).toBe(true)
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join('')).toBe(line)
    expect(folded).not.toContain('�')
    expect(icsFold('SUMMARY:short')).toBe('SUMMARY:short')
  })
})

describe('buildIcs', () => {
  const ics = buildIcs([DAY, TIMED], STAMP)

  it('one calendar, CRLF lines, a stable UID per event', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true)
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(ics).toContain('UID:ckrep0001-kd04-2027@destinypal.com\r\n')
    expect(ics).toContain(`DTSTAMP:${STAMP}\r\n`)
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/\n/)
  })

  it('days are all-day and free (no busy block); the new year is a one-hour timed event', () => {
    expect(ics).toContain(
      'DTSTART;VALUE=DATE:20270213\r\nDTEND;VALUE=DATE:20270214\r\nTRANSP:TRANSPARENT'
    )
    expect(ics).toContain('DTSTART:20270204T004600Z\r\nDTEND:20270204T014600Z')
  })

  it('escapes the description', () => {
    const unfolded = ics.replace(/\r\n /g, '')
    expect(unfolded).toContain(
      'DESCRIPTION:Line one\\, with a comma\\; and a semicolon.\\nSecond line \\\\ backslash.'
    )
  })
})

describe('googleCalendarUrl', () => {
  it('builds a template link with the same dates', () => {
    const u = new URL(googleCalendarUrl(DAY))
    expect(u.origin).toBe('https://calendar.google.com')
    expect(u.searchParams.get('action')).toBe('TEMPLATE')
    expect(u.searchParams.get('dates')).toBe('20270213/20270214')
    expect(u.searchParams.get('text')).toBe(DAY.title)
    expect(u.searchParams.get('details')).toBe(DAY.desc)
  })
})
