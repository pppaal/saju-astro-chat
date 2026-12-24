/**
 * 쉬운 달력 화면 도우미(압축 달력 K1r2r3) — 그려지는 표시(drawnState) · 이름(drawnTitle), 회색 줄(이달에서의 자리 ·
 * 그날의 이름 · 짧은 시간), 다음 좋은 날, 머리 출생 줄 나누기, 달의 때(지난 · 이번 · 앞).
 * 판정 · 점수는 PlainMonth 그대로 — 고르기 · 이름 붙이기만 한다.
 */
import { describe, it, expect } from 'vitest'
import {
  dayNote,
  drawnState,
  drawnTitle,
  holidayOf,
  indexMonths,
  markClass,
  monthPhase,
  nextGoodIso,
  shortHours,
  whoParts,
} from '@/components/calendar/fortune/calendarView'
import styles from '@/components/calendar/fortune/FortuneCalendar.module.css'
import type { DayKind, PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { makeMonth } from './fixture'

const KINDS: DayKind[] = ['good', 'best', 'easy', 'mixed', 'ordinary']

describe('drawnState / drawnTitle', () => {
  it('draws good, best and easy as themselves and leaves mixed and ordinary blank', () => {
    expect(KINDS.map((k) => drawnState(k))).toEqual(['good', 'best', 'easy', 'none', 'none'])
  })

  it('names every kind in plain words, both in-between kinds the same', () => {
    expect(KINDS.map((k) => drawnTitle(k, 'en'))).toEqual([
      'Good day',
      'Best day',
      'Take it easy',
      'In-between day',
      'In-between day',
    ])
    const ko = KINDS.map((k) => drawnTitle(k, 'ko'))
    expect(ko[3]).toBe('중간인 날')
    expect(ko[4]).toBe('중간인 날')
    expect(new Set(ko.slice(0, 3)).size).toBe(3)
  })

  it('gives the best day its own tint class, separate from good (owner T1)', () => {
    expect(markClass('best')).toBe(styles.mBest)
    expect(markClass('good')).toBe(styles.mGood)
    expect(markClass('easy')).toBe(styles.mEasy)
    expect(markClass('best')).toBeTruthy()
    expect(markClass('best')).not.toBe(markClass('good'))
  })
})

describe('shortHours', () => {
  it('says the hours in the fewest letters', () => {
    const en: Array<[string, string]> = [
      ['3:00 pm – 11:00 pm', '3–11 pm'],
      ['9:00 am – 3:00 pm', '9 am–3 pm'],
      ['7:30 am – 11:30 am', '7:30–11:30 am'],
      ['9:00 am – 12:00 pm', '9 am–noon'],
      ['12:00 pm – 3:00 pm', 'noon–3 pm'],
      ['9:00 pm – 12:00 am', '9 pm–midnight'],
      ['9:00 pm – 1:00 am', '9 pm–1 am'],
      ['12:30 pm – 3:00 pm', '12:30–3 pm'],
    ]
    for (const [long, short] of en) expect(shortHours(long, 'en'), long).toBe(short)
    const ko: Array<[string, string]> = [
      ['오후 3:00 – 오후 11:00', '오후 3–11시'],
      ['오전 9:00 – 오후 3:00', '오전 9시–오후 3시'],
      ['오전 7:30 – 오전 11:30', '오전 7시 반–11시 반'],
      ['오전 9:00 – 오후 12:00', '오전 9시–낮 12시'],
      ['오후 9:00 – 오전 12:00', '오후 9시–밤 12시'],
    ]
    for (const [long, short] of ko) expect(shortHours(long, 'ko'), long).toBe(short)
  })

  it('keeps the longest stretch when there are two, and invents nothing for a form it does not know', () => {
    expect(shortHours('7:00 am – 9:00 am and 3:00 pm – 9:00 pm', 'en')).toBe('3–9 pm')
    expect(shortHours('오전 7:00 – 오전 11:00, 오후 3:00 – 오후 5:00', 'ko')).toBe('오전 7–11시')
    expect(shortHours(null, 'en')).toBeNull()
    expect(shortHours('late morning', 'en')).toBeNull()
  })
})

describe('dayNote', () => {
  const month = makeMonth('2026-12')
  const day = (d: number, hours: string | null = null) => ({ ...month.days[d - 1], hours })
  const HOURS = '9:00 am – 3:00 pm'
  const win = { window: true, todayIso: '2026-12-01' }
  const card = { ...win, window: false }

  it('window: a day with a mark says where it stands in the month, then its hours', () => {
    // 'Best day in December' stands in its name already.
    expect(day(20).k).toBe('best')
    expect(dayNote(day(20, HOURS), month, 'en', win)).toEqual(['best 9 am–3 pm'])
    expect(dayNote(day(20), month, 'en', win)).toEqual([])
    expect(day(22).k).toBe('good')
    expect(dayNote(day(22), month, 'en', win)).toEqual([
      `One of ${month.counts.good} good days in December`,
    ])
    expect(day(4).k).toBe('easy')
    expect(dayNote(day(4, HOURS), month, 'en', win)).toEqual([
      `One of ${month.counts.easy} slower days in December`,
      'easiest 9 am–3 pm',
    ])
    expect(dayNote(day(22), { ...month, counts: { ...month.counts, good: 1 } }, 'en', win)).toEqual(
      ['The one good day in December']
    )
  })

  it('an in-between day has only its name and its hours, or nothing', () => {
    expect(day(24).k).toBe('ordinary')
    expect(dayNote(day(24, HOURS), month, 'en', win)).toEqual(['easiest 9 am–3 pm'])
    expect(dayNote(day(23), month, 'en', win)).toEqual([])
  })

  it('today card: the name of the day and its hours, never the place in the month', () => {
    expect(dayNote(day(20, HOURS), month, 'en', card)).toEqual(['best 9 am–3 pm'])
    expect(dayNote(day(20), month, 'en', card)).toEqual([])
  })

  it('the element of the hours stands in the window, not on the small card', () => {
    const d: PlainDay = { ...day(24, HOURS), hoursOf: [['Earth', 'Metal']] }
    expect(dayNote(d, month, 'en', win)).toEqual([
      'easiest 9 am–3 pm (Earth\u00a0and\u00a0Metal\u00a0hours)',
    ])
    expect(dayNote(d, month, 'en', card)).toEqual(['easiest 9 am–3 pm'])
  })

  it('the full name of a day takes the first place, never the name cut for a small cell', () => {
    const m: PlainMonth = {
      ...month,
      events: [
        ...month.events.map((e) => (e.kind === 'holiday' ? { ...e, label: 'Christ\u00ADmas' } : e)),
        { d: 24, kind: 'day', label: 'Christmas Eve', text: 'Christmas Eve' },
      ],
    }
    const named = (label: string, text: string) =>
      holidayOf({ ...m, events: [{ d: 25, kind: 'holiday', label, text }] }, 25)
    expect(named('Presi\u00ADdents’', 'Presidents’ Day · US public holiday')).toBe(
      'Presidents’ Day'
    )
    // A short name that everybody uses stays short.
    expect(named('MLK Day', 'Martin Luther King Jr. Day · US public holiday')).toBe('MLK Day')
    expect(holidayOf(m, 25)).toBe('Christmas Day')
    expect(holidayOf(m, 24)).toBe('Christmas Eve')
    expect(holidayOf(m, 9)).toBeNull()
    expect(dayNote(day(25), m, 'en', win)).toEqual(['Christmas Day'])
    expect(dayNote(day(24, HOURS), m, 'en', card)).toEqual(['Christmas Eve', 'easiest 9 am–3 pm'])
  })

  it('a day that is over says so and keeps its hours to itself', () => {
    const later = { window: true, todayIso: '2026-12-26' }
    expect(dayNote(day(20, HOURS), month, 'en', later)).toEqual(['Past day'])
    expect(dayNote(day(24, HOURS), month, 'en', later)).toEqual(['Past day'])
    expect(dayNote(day(25, HOURS), month, 'en', later)).toEqual(['Past day', 'Christmas Day'])
    expect(dayNote(day(23), month, 'ko', later)).toEqual(['지난 날'])
  })
})

describe('nextGoodIso', () => {
  it('finds the first good or best day after the given day, from today when the day has passed', () => {
    const idx = indexMonths({ '2026-12': makeMonth('2026-12') })
    // 패턴: 1 good · 2 mixed · 3 ordinary · 4 easy · 5 good · 6 ordinary · 7 mixed · 8 good …
    expect(nextGoodIso(idx, '2026-12-11', '2026-12-11')).toBe('2026-12-12')
    expect(nextGoodIso(idx, '2026-12-12', '2026-12-11')).toBe('2026-12-15')
    // 지난 날을 열었으면 오늘부터 — 오늘이 좋은 날이면 오늘.
    expect(nextGoodIso(idx, '2026-12-02', '2026-12-12')).toBe('2026-12-12')
    const easy = indexMonths({ '2026-12': makeMonth('2026-12', { allEasy: true }) })
    expect(nextGoodIso(easy, '2026-12-11', '2026-12-11')).toBeNull()
  })
})

describe('whoParts', () => {
  it('splits the server birth line into date, time and the first place word', () => {
    expect(whoParts('Mar 14, 1992 · 8:30 AM · Austin, United States', false)).toEqual({
      date: 'Mar 14, 1992',
      time: '8:30 AM',
      city: 'Austin',
    })
    // 예시 달은 'Sample · ' 를 떼고 읽는다(장소 없음).
    expect(whoParts('Sample · Feb 9, 1995 · 6:40 AM', true)).toEqual({
      date: 'Feb 9, 1995',
      time: '6:40 AM',
      city: null,
    })
    // 출생 시각 미상 — 시각 조각이 없다.
    expect(whoParts('Mar 14, 1992 · Chicago', false)).toEqual({
      date: 'Mar 14, 1992',
      time: null,
      city: 'Chicago',
    })
  })
})

describe('monthPhase', () => {
  it('compares the month with the viewer-zone today', () => {
    expect(monthPhase('2026-11', '2026-12-18')).toBe('past')
    expect(monthPhase('2026-12', '2026-12-18')).toBe('now')
    expect(monthPhase('2027-01', '2026-12-18')).toBe('future')
    expect(monthPhase('2026-12', '2026-12-01')).toBe('now')
  })
})
