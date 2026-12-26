/**
 * 쉬운 달력 화면 도우미(압축 달력 K1r2r3) — 그려지는 표시(drawnState) · 이름(drawnTitle), 회색 줄(그날의 이름 ·
 * 좋은 날의 짧은 시간), 이 달에 할 일 한 줄, 다음 좋은 날, 머리 출생 줄 나누기, 달의 때(지난 · 이번 · 앞).
 * 판정 · 점수는 PlainMonth 그대로 — 고르기 · 이름 붙이기만 한다.
 */
import { describe, it, expect } from 'vitest'
import {
  dayNote,
  dayTitle,
  drawnState,
  drawnTitle,
  holidayOf,
  indexMonths,
  markClass,
  monthAhead,
  monthPhase,
  monthPlan,
  nextGoodIso,
  shortHours,
  whoParts,
  wholeTimes,
} from '@/components/calendar/fortune/calendarView'
import styles from '@/components/calendar/fortune/FortuneCalendar.module.css'
import type { DayKind, PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { monthShareText } from '@/lib/calendar-engine/plain/shareCalendar'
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

  it('hours stand on the days for something big and on no other, in the window and on the card', () => {
    const kinds: Array<[number, DayKind, string[]]> = [
      [20, 'best', ['best 9 am–3 pm']],
      [22, 'good', ['best 9 am–3 pm']],
      [4, 'easy', []],
      [24, 'ordinary', []],
      [23, 'mixed', []],
    ]
    for (const [d, k, note] of kinds) {
      expect(day(d).k).toBe(k)
      for (const where of [win, card]) {
        // The element of the hours changes from day to day: it is explained in the fold, never here.
        const it: PlainDay = { ...day(d, HOURS), hoursOf: [['Earth', 'Metal']] }
        expect(dayNote(it, month, 'en', where), k).toEqual(note)
        expect(dayNote(day(d), month, 'en', where), k).toEqual([])
      }
    }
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
    expect(dayNote(day(24, HOURS), m, 'en', card)).toEqual(['Christmas Eve'])
    const good: PlainMonth = { ...m, events: [{ ...m.events[m.events.length - 1], d: 22 }] }
    expect(dayNote(day(22, HOURS), good, 'en', card)).toEqual(['Christmas Eve', 'best 9 am–3 pm'])
  })

  it('a day that is over says so and keeps its hours to itself', () => {
    const later = { window: true, todayIso: '2026-12-26' }
    expect(dayNote(day(20, HOURS), month, 'en', later)).toEqual(['Past day'])
    expect(dayNote(day(24, HOURS), month, 'en', later)).toEqual(['Past day'])
    expect(dayNote(day(25, HOURS), month, 'en', later)).toEqual(['Past day', 'Christmas Day'])
    expect(dayNote(day(23), month, 'ko', later)).toEqual(['지난 날'])
  })
})

describe('dayNote without the hours', () => {
  it('keeps the name of the day and that it is over, for a place where the hours have a line of their own', () => {
    const month = makeMonth('2026-12')
    const day = { ...month.days[24], k: 'good' as const, hours: '9:00 am – 3:00 pm' }
    const at = (todayIso: string) =>
      dayNote(day, month, 'en', { window: true, todayIso, hours: false })
    expect(at('2026-12-11')).toEqual(['Christmas Day'])
    expect(at('2026-12-26')).toEqual(['Past day', 'Christmas Day'])
  })
})

describe('monthPlan', () => {
  // The marks of the fixture: good on 1, 5, 8, 12, 15, 19, 20 (best), 22, 26, 29; easy on 4, 11, 18, 25.
  const month = makeMonth('2026-12')

  it('names the best day still to come by its own name, with the line that day has', () => {
    const plan = (iso: string, m = month) =>
      `${monthPlan(m, iso, 'en').split('. ')[0]}.`.replace('..', '.')
    expect(plan('2026-12-11')).toBe('Sunday the 20th is your best day.')
    // The best day is over: the next highest, and never a day that is gone.
    expect(plan('2026-12-21')).toBe('Saturday the 26th is a good day.')
    expect(plan('2026-12-20')).toBe('Today is your best day.')
    // Today is good and another good day is left: today's card says it already, so the line names the other.
    expect(plan('2026-12-22')).toBe('Saturday the 26th is a good day.')
    expect(monthPlan(month, '2026-12-29', 'ko')).toBe('오늘은 좋은 날이에요.')
    const acts = makeMonth('2026-12', { acts: true })
    // The best day itself: its name, never the line of the card above once more.
    expect(plan('2026-12-20', acts)).toBe('Today is your best day to ask a favor.')
    expect(monthPlan(makeMonth('2026-12', { acts: 'old' }), '2026-12-11', 'en')).toBe(
      'Sunday the 20th is your best day to ask a favor: ask for the big favor (day 20). ' +
        'Take it easy on the 18th and the 25th.'
    )
    // A day with a picture: the name is enough, the rest stands under its picture.
    expect(monthPlan(acts, '2026-12-11', 'en')).toBe(
      'Sunday the 20th is your best day to ask a favor. Take it easy on the 18th and the 25th.'
    )
    // The month line, the window and the shared text name one and the same thing.
    const best = acts.days[19]
    expect(dayTitle(best, 'en')).toBe('Best day to ask a favor')
    expect(monthPlan(acts, '2026-12-11', 'en').toLowerCase()).toContain(
      dayTitle(best, 'en').toLowerCase()
    )
    expect(monthShareText(acts, '2026-12-11', 'en').toLowerCase()).toContain(
      dayTitle(best, 'en').toLowerCase()
    )
    // A cloud says what can wait. A month saved before the kinds has no such name.
    expect(dayTitle(acts.days[3], 'en')).toBe('Big work stuff: another day')
    expect(dayTitle(month.days[3], 'en')).toBe('Take it easy')
  })

  it('never names some of the days to take it easy: all of them, or how many there are', () => {
    const easy = (...days: number[]): PlainMonth => ({
      ...month,
      days: month.days.map((d) => ({
        ...d,
        k: days.includes(d.d) ? 'easy' : d.k === 'easy' ? 'mixed' : d.k,
      })),
    })
    const slow = (days: number[], iso = '2026-12-10') =>
      monthPlan(easy(...days), iso, 'en').split('. ')[1]
    expect(slow([13, 14])).toBe('Take it easy on the 13th and the 14th.')
    expect(slow([17])).toBe('Take it easy on the 17th.')
    expect(slow([3, 13, 14, 23, 25, 28])).toBe(
      '5 more days to take it easy, the first on the 13th.'
    )
    // Before the month begins every cloud of the grid is counted.
    expect(slow([3, 13, 14, 23, 25, 28], '2026-11-30')).toBe(
      '6 days to take it easy, the first on the 3rd.'
    )
    // Today's own card says it about today, and what is over is over.
    expect(slow([13, 14], '2026-12-14')).toBeUndefined()
    expect(monthPlan(easy(3, 13, 14, 23, 25), '2026-12-10', 'ko')).toContain(
      '쉬어 갈 날이 앞으로 4번 있고, 첫 번째는 13일이에요.'
    )
  })

  it('turns to the next month when this one has no good day left', () => {
    const jan = makeMonth('2027-01')
    expect(monthAhead(month, jan, '2026-12-29')).toBe(month)
    expect(monthAhead(month, jan, '2026-12-30')).toBe(jan)
    // Not here yet, or a month that is not this one: the month on the page.
    expect(monthAhead(month, undefined, '2026-12-30')).toBe(month)
    expect(monthAhead(month, jan, '2027-01-02')).toBe(month)
    expect(monthPlan(jan, '2026-12-30', 'en', true)).toBe(
      'In January, Wednesday the 20th is your best day. 4 days to take it easy, the first on the 4th.'
    )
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

describe('wholeTimes', () => {
  it('no row ends inside a time, and the text stays the same', () => {
    expect(
      wholeTimes('born Feb 9, 1995, 6:40 AM, Seoul (Moon, 6:30 pm). I am 6 a month old.')
    ).toBe('born Feb 9, 1995, 6:40\u00a0AM, Seoul (Moon, 6:30\u00a0pm). I am 6 a month old.')
    expect(wholeTimes('(달과 토성, 오후 6:30). 오전 내내')).toBe(
      '(달과 토성, 오후\u00a06:30). 오전 내내'
    )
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
