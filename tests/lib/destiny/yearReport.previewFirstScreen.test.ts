/**
 * /2027 무료 미리보기 첫 화면(성장 계획 #6) — 내 시간의 사주 새해(입춘) → 첫 중요한 몇 주 → 만나는 횟수는
 * 작은 글. 글은 모두 엔진 값(입춘 순간 · 첫 구간 · 개수)에서 만들고, 잠긴 구간의 날짜 · 영역 · 글은 새
 * 칸에 없다. 영어 무료 미리보기에는 'stretch' 가 없다('key weeks').
 * 고정 엔진 출력(tests/fixtures/yearReport/{A,B,C}.json — 시카고 · LA · 뉴욕 보는 사람)으로 본다.
 *
 * @vitest-environment node
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  AREA_EMPHASIS,
  buildYearCalendar,
  calClock,
  calDateLong,
  type YearCalendar,
} from '@/lib/destiny/yearReport/calendarModel'
import { buildYearCalendarView, buildYearPreviewView } from '@/lib/destiny/yearReport/calendarView'
import type { YearPreviewView } from '@/lib/destiny/yearReport/calendarViewTypes'
import { cityZoneOrNull, newYearClockIn } from '@/lib/destiny/yearReport/newYearClock'
import { ipchunUtcOf } from '@/lib/destiny/yearReport/newYearInstant'
import { ipchunLine, yearInsideList, yearLandingCopy } from '@/app/2027/yearLandingCopy'

const NOW = new Date('2027-01-20T17:00:00Z')
const fx = (n: string) =>
  JSON.parse(readFileSync(join(__dirname, '../../fixtures/yearReport', n), 'utf-8'))
const FX = { A: fx('A.json'), B: fx('B.json'), C: fx('C.json') }
const cal = (p: 'A' | 'B' | 'C'): YearCalendar =>
  buildYearCalendar(FX[p].cross, FX[p].facts, FX[p].cross.datesTz, NOW)

/** 보는 사람 존 셋 — 픽스처의 datesTz 와 그 존에서 본 입춘(2027-02-04T01:46Z). */
const ZONES = {
  A: { tz: 'America/Chicago', time: '7:46\u00a0PM', zone: 'Central time', abbr: 'CT' },
  B: { tz: 'America/Los_Angeles', time: '5:46\u00a0PM', zone: 'Pacific time', abbr: 'PT' },
  C: { tz: 'America/New_York', time: '8:46\u00a0PM', zone: 'Eastern time', abbr: 'ET' },
} as const

function strings(x: unknown, out: string[] = []): string[] {
  if (typeof x === 'string') out.push(x)
  else if (Array.isArray(x)) for (const v of x) strings(v, out)
  else if (x && typeof x === 'object') for (const v of Object.values(x)) strings(v, out)
  return out
}

const MON = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}\b/g
const datesIn = (s: string | null | undefined) => (s ? (s.match(MON) ?? []) : [])

describe('first screen: the Korean new year in the viewer’s time, from the engine', () => {
  it('the Ipchun minute is the engine’s instant, read on the viewer’s clock (3 zones)', () => {
    const utc = ipchunUtcOf(2027)
    expect(utc).toBe('2027-02-04T01:46:00Z')
    for (const p of ['A', 'B', 'C'] as const) {
      const c = cal(p)
      const z = ZONES[p]
      expect(c.tz).toBe(z.tz)
      // 엔진(facts.year.start)과 출생 정보 없는 첫 화면이 같은 순간을 쓴다.
      expect(c.clocks.ipchun.utc).toBe(utc)
      expect(ipchunUtcOf(2028)).toBe(c.clocks.nextIpchun.utc)

      const pv = buildYearPreviewView(c, 'en')
      expect(pv.lead.kicker).toBe('Your Korean new year starts')
      expect(pv.lead.date).toBe('Wed, Feb 3')
      expect(pv.lead.time).toBe(z.time)
      expect(pv.lead.timeNote).toBe('your time')
      // 엔진 달력 값 그대로(calendarModel 의 날짜 · 시각 꼴).
      expect(pv.lead.date).toBe(calDateLong(c.clocks.ipchun.date, 'en', 2027))
      // 엔진 시각 글에서 빈칸만 줄바꿈 없는 빈칸으로(keepTogether).
      expect(pv.lead.time).toBe(calClock(c.clocks.ipchun.time, 'en').replace(' ', '\u00a0'))
      expect(pv.newYear.dateShort).toBe(pv.lead.date)
      // 출생 정보 없는 첫 화면(newYearClockIn)이 같은 날짜 · 시각 · 존 이름을 쓴다.
      expect(newYearClockIn(utc!, z.tz, 'en')).toEqual({
        date: pv.lead.date,
        time: pv.lead.time,
        zone: z.zone,
        abbr: z.abbr,
      })
      expect(pv.tzName).toBe(z.zone)
      expect(pv.tzAbbr).toBe(z.abbr)
      const ko = buildYearPreviewView(c, 'ko')
      expect(newYearClockIn(utc!, z.tz, 'ko')).toMatchObject({
        date: ko.lead.date,
        time: ko.lead.time,
      })

      // 입춘은 한 번, 쉬운 말로 — 한국은 이미 다음 날이라는 것도 엔진 값.
      // 첫 화면은 한 문장만(리뷰 F2) — 한국 날짜 · 음력설 · 설날은 '2월, 내 달력에서' 카드(febNote)로.
      expect(pv.lead.ipchun).toBe(
        'Not Jan 1. Korean saju turns the year at Ipchun, the first day of spring.'
      )
      expect(strings(pv.lead).join(' ')).not.toMatch(/Seollal|Lunar New Year|In Korea/)
      expect(pv.newYear.febNote).toBe(
        `When your saju year turns, it’s already ${pv.newYear.koreaDate} in Korea. ` +
          `Lunar New Year is a different holiday: ${pv.newYear.lunarNewYear}, or ${pv.newYear.seollal} in Korea, where it’s called Seollal.`
      )
      expect([pv.newYear.koreaDate, pv.newYear.lunarNewYear, pv.newYear.seollal]).toEqual([
        'Feb 4',
        'Feb 6',
        'Feb 7',
      ])
      expect(buildYearPreviewView(c, 'ko').newYear.febNote).toContain('설날')
      expect(
        strings(pv.lead)
          .join(' ')
          .match(/Ipchun/g)
      ).toHaveLength(1)
    }
  })

  it('then the first key weeks (dates + area) and the count only as small text', () => {
    for (const p of ['A', 'B', 'C'] as const) {
      const c = cal(p)
      const first = c.stretches[0]
      const pv = buildYearPreviewView(c, 'en')
      const word = AREA_EMPHASIS[first.area].en
      expect(pv.lead.firstWeeks).toBe(`Your first key weeks: ${pv.first!.rangeLabel}, ${word}`)
      // 열린 세 줄: 사주 → 영역 · 출생 차트 → 영역 · 같은 삶의 쪽(엔진 수렴의 영역 · 날짜).
      expect(pv.cross).toEqual({
        kicker: 'Your first key weeks · free',
        area: word[0].toUpperCase() + word.slice(1),
        rows: [
          { side: 'saju', who: 'Korean saju', area: word },
          { side: 'sky', who: 'Your birth chart', area: word },
        ],
        same: `Same part of life: ${word[0].toUpperCase() + word.slice(1)}, ${pv.first!.rangeLabel}`,
        why: `Why each side says ${word}`,
      })
      // 막대 설명에 개수는 없다(리뷰 F3) — 겹치는 몇 주는 막대 하나로 그려지고, 개수는 우연 수준이다.
      expect(pv.lead.stripNote).toBe(
        'Bars: weeks when Korean saju and your birth chart point at the same part of your life.'
      )
      expect(pv.lead.stripNote).not.toMatch(/\d/)
      // "agree" · "proof" · "accurate" · "confirmed" 는 쓰지 않는다.
      for (const s of strings({ lead: pv.lead, cross: pv.cross }))
        expect(s).not.toMatch(/\bagree|proof|accurate|confirmed/i)
    }
  })

  it('a year with no meeting says so plainly and has no first-weeks block', () => {
    const c = cal('A')
    const none: YearCalendar = { ...c, stretches: [], counts: { ...c.counts, stretches: 0 } }
    const pv = buildYearPreviewView(none, 'en')
    expect(pv.first).toBeNull()
    expect(pv.cross).toBeNull()
    expect(pv.lead.firstWeeks).toBeNull()
    expect(pv.lead.stripNote).toBe(
      'In 2027, Korean saju and your birth chart never point at the same part of your life in the same weeks.'
    )
  })

  it('newYearClockIn reads other zones and refuses unknown ones; only city zones count as a device clock', () => {
    const utc = ipchunUtcOf(2027)!
    expect(newYearClockIn(utc, 'Asia/Seoul', 'en')).toEqual({
      date: 'Thu, Feb 4',
      time: '10:46\u00a0AM',
      zone: 'Korea time',
      abbr: 'KST',
    })
    expect(newYearClockIn(utc, 'Asia/Seoul', 'ko')).toMatchObject({
      date: '2월 4일 (목)',
      time: '오전\u00a010시\u00a046분',
    })
    expect(newYearClockIn(utc, 'Europe/London', 'en')).toMatchObject({
      date: 'Thu, Feb 4',
      time: '1:46\u00a0AM',
    })
    // 시각은 줄바꿈 없는 빈칸으로 한 덩어리(리뷰 F4) — 랜딩 · 미리보기 · 링크 그림 · 카드에서 '5:46' / 'PM' 으로 갈리지 않게.
    for (const tz of ['America/Los_Angeles', 'America/New_York', 'Asia/Seoul'])
      for (const lang of ['en', 'ko'] as const)
        expect(newYearClockIn(utc, tz, lang)!.time, `${tz} ${lang}`).not.toMatch(/ /)
    expect(newYearClockIn(utc, 'America/Los_Angeles', 'en')!.time).toBe('5:46\u00a0PM')
    expect(newYearClockIn(utc, 'Etc/Bogus', 'en')).toBeNull()
    expect(newYearClockIn('not-a-date', 'America/New_York', 'en')).toBeNull()
    expect(cityZoneOrNull('America/Chicago')).toBe('America/Chicago')
    expect(cityZoneOrNull('UTC')).toBeNull()
    expect(cityZoneOrNull('Etc/GMT+5')).toBeNull()
    expect(cityZoneOrNull('Mars/Olympus_Mons')).toBeNull()
    expect(cityZoneOrNull(null)).toBeNull()
  })
})

describe('free preview: nothing locked leaks into the new first-screen fields', () => {
  const TOP = [
    'lang',
    'year',
    'seal',
    'yearName',
    'yearKo',
    'tzName',
    'tzAbbr',
    'count',
    'strip',
    'signature',
    'newYear',
    'lead',
    'cross',
    'feb',
    'first',
    'days',
    'locked',
    'unknown',
    'counts',
    'stamp',
    'card', // 무료 My 2027 카드(성장 계획 #5) — 아래에서 같은 잣대로 본다
  ]

  it('field by field: the payload has only the known keys, and the new ones hold only free values', () => {
    for (const p of ['A', 'B', 'C'] as const)
      for (const lang of ['en', 'ko'] as const) {
        const c = cal(p)
        const pv = buildYearPreviewView(c, lang)
        expect(Object.keys(pv).sort(), `${p} ${lang}`).toEqual([...TOP].sort())
        expect(Object.keys(pv.lead).sort()).toEqual(
          ['date', 'firstWeeks', 'ipchun', 'kicker', 'stripNote', 'time', 'timeNote'].sort()
        )
        expect(Object.keys(pv.newYear).sort()).toEqual(
          [
            'dateLong',
            'dateShort',
            'febNote',
            'koreaDate',
            'lunarNewYear',
            'seollal',
            'time',
          ].sort()
        )
        expect(Object.keys(pv.cross!).sort()).toEqual(['area', 'kicker', 'rows', 'same', 'why'])

        const first = c.stretches[0]
        const full = buildYearCalendarView({ calendar: c, text: null, lang, uidBase: 'x' })
        const fresh = JSON.stringify({
          lead: pv.lead,
          cross: pv.cross,
          d: pv.newYear.dateShort,
          card: pv.card,
        })
        // 잠긴 구간의 날짜 · 제목 · 한 줄 · 할 일은 새 칸에 없다.
        for (const st of full.stretches.slice(1)) {
          if (st.rangeLabel !== pv.first!.rangeLabel)
            expect(fresh, `${p} ${lang} ${st.ref}`).not.toContain(st.rangeLabel)
          for (const t of [st.title, st.line, st.do].filter((x) => x.length > 8))
            expect(fresh).not.toContain(t)
        }
        // 새 칸의 영역은 첫 구간의 것뿐이다.
        const word = AREA_EMPHASIS[first.area][lang]
        expect(pv.cross!.rows.map((r) => r.area)).toEqual([word, word])
        expect(pv.lead.firstWeeks!.endsWith(`, ${word}`)).toBe(true)
        // 새 칸의 날짜는 입춘 · 한국 날짜 · 음력설 · 설날 · 첫 구간의 날짜뿐이다(영어 날짜로 확인).
        if (lang === 'en') {
          const allowed = new Set(
            [
              pv.newYear.dateShort,
              pv.newYear.koreaDate,
              pv.newYear.lunarNewYear,
              pv.newYear.seollal,
              pv.first!.rangeLabel,
              'Jan 1', // "Not Jan 1." — 고정 설명
            ].flatMap(datesIn)
          )
          for (const d of strings({ lead: pv.lead, cross: pv.cross, card: pv.card }).flatMap(
            datesIn
          ))
            expect(allowed.has(d), `${p} ${d}`).toBe(true)
        }
        // 무료 첫 구간 칸은 보관된 리포트의 첫 구간과 같은 값이다(영어 이름표 'weeks' 만 다르다).
        const paid = full.stretches[0]
        expect(Object.keys(pv.first!).sort()).toEqual(Object.keys(paid).sort())
        for (const k of Object.keys(paid) as Array<keyof typeof paid>) {
          if (k === 'pill' || k === 'pillShort' || k === 'ics' || k === 'whyTone') continue
          expect(pv.first![k], `${p} ${lang} ${k}`).toEqual(paid[k])
        }
        expect(pv.first!.ics.start).toEqual(paid.ics.start)
        expect(pv.first!.ics.end).toEqual(paid.ics.end)
      }
  })
})

describe('"stretch" is gone from the English free preview and landing copy', () => {
  it('preview payload (cards, peak day, calendar file, unknown-time note)', () => {
    for (const p of ['A', 'B', 'C'] as const) {
      const pv: YearPreviewView = buildYearPreviewView(cal(p), 'en')
      const hits = strings(pv).filter((s) => /stretch/i.test(s))
      expect(hits, p).toEqual([])
    }
  })

  it('landing copy, the Ipchun line and the unlock list', () => {
    const copy = yearLandingCopy('en', 2027, 25)
    const clock = newYearClockIn(ipchunUtcOf(2027)!, 'America/New_York', 'en')!
    const all = [
      ...strings(copy),
      ...strings(ipchunLine('en', clock)),
      ...yearInsideList('en', { more: 4, calls: 2, days: 12 }),
      ...yearInsideList('en', { more: 1, calls: 1, days: 1 }),
    ]
    expect(all.filter((s) => /stretch/i.test(s))).toEqual([])
    expect(copy.free).toContain('Your first key weeks in full, with the reasons from both sides')
    expect(yearInsideList('en', { more: 4, calls: 2, days: 12 }).slice(0, 2)).toEqual([
      '4 more sets of key weeks, each with the reason from saju and from your stars',
      '2 sets of “your call” weeks, where only one reading is busy',
    ])
    expect(ipchunLine('en', clock)).toEqual({
      before: 'The Korean new year starts ',
      when: 'Wed, Feb 3, 8:46\u00a0PM',
      after: ' your time (Eastern time).',
      note: 'Not Jan 1. Korean saju turns the year at Ipchun, the first day of spring.',
    })
  })
})
