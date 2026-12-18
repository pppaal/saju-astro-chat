/**
 * 성장 계획 #2 — 저장한 날짜가 막다른 길이 되지 않게: 달력 파일 · 무료 2027 미리보기 파일의 일정마다
 * URL: 속성 + 설명 끝 "Your full month: destinypal.com/calendar?utm_source=ics". 출생 정보는 없다.
 * 산 리포트의 파일은 그대로(되돌아오는 링크 없음).
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { ICS_BACKLINK_SHORT, icsBacklinkLine, icsBacklinkUrl } from '@/lib/share/icsBacklink'
import { buildIcs as buildCalIcs, googleCalendarLink } from '@/lib/calendar-engine/plain/ics'
import { buildIcs as buildYearIcs, type IcsEvent } from '@/lib/destiny/yearReport/ics'
import { buildYearCalendar, type YearCalendar } from '@/lib/destiny/yearReport/calendarModel'
import { buildYearCalendarView, buildYearPreviewView } from '@/lib/destiny/yearReport/calendarView'

const unfold = (ics: string) => ics.replace(/\r\n /g, '')
const URL_RE =
  /^https:\/\/destinypal\.com\/calendar\?utm_source=ics&utm_medium=(cal_file|y27_file)$/

describe('icsBacklink', () => {
  it('is a bare /calendar link with only utm tags — no birth data can ride on it', () => {
    expect(icsBacklinkUrl('cal_file')).toBe(
      'https://destinypal.com/calendar?utm_source=ics&utm_medium=cal_file'
    )
    expect(icsBacklinkUrl('y27_file')).toMatch(URL_RE)
    expect(ICS_BACKLINK_SHORT).toBe('destinypal.com/calendar?utm_source=ics')
    expect(icsBacklinkLine('en')).toBe('Your full month: destinypal.com/calendar?utm_source=ics')
    expect(icsBacklinkLine('ko')).toBe('이달 전체 보기: destinypal.com/calendar?utm_source=ics')
    for (const u of [icsBacklinkUrl('cal_file'), icsBacklinkUrl('y27_file')]) {
      const q = new URL(u).searchParams
      expect([...q.keys()].sort()).toEqual(['utm_medium', 'utm_source'])
    }
  })
})

describe('calendar .ics (FortuneCalendar) carries the backlink', () => {
  const notes = [
    {
      iso: '2026-12-20',
      title: 'Good day',
      lines: ['Your top day, compared with your other days in December.', 'Good for: steady work'],
    },
    { iso: '2026-12-22', title: 'Take it easy', lines: ['A slower day.'] },
  ]

  it('every event has a URL: line and the "Your full month" description line', () => {
    const ics = unfold(buildCalIcs(notes, '2026-12-11'))
    const events = ics.split('BEGIN:VEVENT').slice(1)
    expect(events).toHaveLength(2)
    for (const ev of events) {
      const url = ev.match(/\r\nURL:([^\r\n]+)/)?.[1]
      expect(url).toBe(icsBacklinkUrl('cal_file'))
      expect(url).toMatch(URL_RE)
      expect(ev).toMatch(
        /DESCRIPTION:[^\r\n]*\\n\\nYour full month: destinypal\.com\/calendar\?utm_source=ics\r\n/
      )
    }
    const enc = new TextEncoder()
    for (const line of buildCalIcs(notes, '2026-12-11').split('\r\n'))
      expect(enc.encode(line).length).toBeLessThanOrEqual(75)
  })

  it('UIDs do not change with the backlink or the language (re-adding does not duplicate)', () => {
    const uids = (s: string) => s.match(/UID:[^\r\n]+/g)
    expect(uids(buildCalIcs(notes, '2026-12-11', 'ko'))).toEqual(
      uids(buildCalIcs(notes, '2026-12-11', 'en'))
    )
    expect(unfold(buildCalIcs(notes, '2026-12-11', 'ko'))).toContain(
      '이달 전체 보기: destinypal.com/calendar?utm_source=ics'
    )
  })

  it('the Google Calendar link carries the same line in its details', () => {
    const u = new URL(googleCalendarLink(notes[0]))
    expect(u.searchParams.get('details')).toBe(
      `${notes[0].lines.join('\n')}\n\nYour full month: destinypal.com/calendar?utm_source=ics`
    )
  })
})

describe('/2027 free preview files carry the backlink; paid report files do not', () => {
  const NOW = new Date('2027-01-20T17:00:00Z')
  const fx = (n: string) =>
    JSON.parse(readFileSync(join(process.cwd(), 'tests/fixtures/yearReport', n), 'utf8'))
  const cal = (p: 'A' | 'B' | 'C'): YearCalendar => {
    const f = fx(`${p}.json`)
    return buildYearCalendar(f.cross, f.facts, f.cross.datesTz, NOW)
  }

  const previewEvents = (c: YearCalendar): IcsEvent[] => {
    const pv = buildYearPreviewView(c, 'en')
    return [pv.first?.ics, ...Object.values(pv.days).map((d) => d.ics)].filter(
      (e): e is IcsEvent => !!e
    )
  }

  it('every preview event (first stretch + its peak day) has url + the line', () => {
    for (const p of ['A', 'B', 'C'] as const) {
      const evs = previewEvents(cal(p))
      expect(evs.length, p).toBeGreaterThan(0)
      for (const e of evs) {
        expect(e.url, `${p} ${e.uid}`).toBe(icsBacklinkUrl('y27_file'))
        expect(e.desc.endsWith('\n\nYour full month: destinypal.com/calendar?utm_source=ics')).toBe(
          true
        )
      }
      const ics = unfold(buildYearIcs(evs, '20270120T000000Z'))
      expect(ics.match(/\r\nURL:/g)?.length).toBe(evs.length)
      expect(ics).toContain(
        '\r\nURL:https://destinypal.com/calendar?utm_source=ics&utm_medium=y27_file\r\n'
      )
    }
  })

  it('the paid report view and its files stay as they were (no url, no backlink line)', () => {
    const c = cal('A')
    const v = buildYearCalendarView({ calendar: c, text: null, lang: 'en', uidBase: 'ckrep0001' })
    const s = JSON.stringify(v)
    expect(s).not.toContain('utm_source=ics')
    expect(s).not.toContain('"url"')
    const evs = v.stretches.map((x) => x.ics)
    expect(buildYearIcs(evs, '20270120T000000Z')).not.toMatch(/\r\nURL:/)
  })
})
