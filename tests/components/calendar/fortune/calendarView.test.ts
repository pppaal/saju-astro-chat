/**
 * 쉬운 달력 화면 도우미(압축 달력 K1r2r3) — 그려지는 표시(drawnState) · 이름(drawnTitle), 등급 줄(G1 · S1 ·
 * 공휴일), 다음 좋은 날, 머리 출생 줄 나누기, 달의 때(지난 · 이번 · 앞).
 * 판정 · 점수는 PlainMonth 그대로 — 고르기 · 이름 붙이기만 한다.
 */
import { describe, it, expect } from 'vitest'
import {
  drawnState,
  drawnTitle,
  gradeLine,
  holidayOf,
  indexMonths,
  markClass,
  monthPhase,
  nextGoodIso,
  whoParts,
} from '@/components/calendar/fortune/calendarView'
import styles from '@/components/calendar/fortune/FortuneCalendar.module.css'
import type { DayKind, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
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

describe('gradeLine', () => {
  const month = makeMonth('2026-12')
  const day = (d: number) => month.days[d - 1]

  it('marked days: the first engine grade sentence without its head', () => {
    expect(day(20).k).toBe('best')
    expect(gradeLine(day(20), month, 'en')).toBe('One of your better days in December.')
    expect(day(4).k).toBe('easy')
    expect(gradeLine(day(4), month, 'en')).toBe('One of your slower days in December.')
  })

  it('in-between days name the two ends; a mixed day adds that it can swing', () => {
    expect(day(24).k).toBe('ordinary')
    expect(gradeLine(day(24), month, 'en')).toBe(
      'Between your good and take-it-easy days in December.'
    )
    expect(day(23).k).toBe('mixed')
    expect(gradeLine(day(23), month, 'en')).toBe(
      'Between your good and take-it-easy days in December. The day can swing.'
    )
    expect(gradeLine(day(23), month, 'ko')).toBe(
      'December의 좋은 날과 쉬어 갈 날 사이예요. 하루가 오르내릴 수 있어요.'
    )
  })

  it('a holiday goes first, without its soft hyphen', () => {
    const m: PlainMonth = {
      ...month,
      events: month.events.map((e) =>
        e.kind === 'holiday' ? { ...e, label: 'Christ\u00ADmas' } : e
      ),
    }
    expect(holidayOf(m, 25)).toBe('Christmas')
    expect(holidayOf(m, 24)).toBeNull()
    expect(m.days[24].k).toBe('easy')
    expect(gradeLine(m.days[24], m, 'en')).toBe('Christmas. One of your slower days in December.')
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
