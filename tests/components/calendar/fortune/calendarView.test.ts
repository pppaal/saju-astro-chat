/**
 * 쉬운 달력 화면 도우미 — '남은 최고의 날'(지난 날을 부르지 않는다, audit F6)과 달의 때(지난 · 이번 · 앞).
 * 판정 · 점수는 PlainMonth 그대로 — 고르기만 한다.
 */
import { describe, it, expect } from 'vitest'
import { bestDayLeft, monthPhase } from '@/components/calendar/fortune/calendarView'
import type { PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { makeMonth } from './fixture'

/** 날마다 등급 · 점수를 정한 달(나머지는 보통 날). */
function monthWith(best: number | null, days: Record<number, ['good' | 'best' | 'easy', number]>) {
  const m = makeMonth('2026-12', { best: null })
  return {
    ...m,
    best,
    days: m.days.map((d) => {
      const set = days[d.d]
      return set ? { ...d, k: set[0], score: set[1] } : { ...d, k: 'ordinary' as const, score: 50 }
    }),
  } satisfies PlainMonth
}

describe('bestDayLeft', () => {
  it("names the engine's best day while it is still ahead (today counts)", () => {
    const m = monthWith(20, { 12: ['good', 95], 20: ['best', 90] })
    expect(bestDayLeft(m, '2026-12-11')).toBe('2026-12-20')
    expect(bestDayLeft(m, '2026-12-20')).toBe('2026-12-20')
  })

  it('after the best day passed, picks the top good day left; ties go to the earlier day', () => {
    const m = monthWith(5, { 5: ['best', 99], 9: ['good', 80], 14: ['good', 77], 22: ['good', 77] })
    expect(bestDayLeft(m, '2026-12-11')).toBe('2026-12-14')
    expect(bestDayLeft(m, '2026-12-06')).toBe('2026-12-09')
  })

  it('never names a passed day, and returns null when no good day is left', () => {
    const m = monthWith(5, { 5: ['best', 99], 9: ['good', 80], 30: ['easy', 10] })
    for (const today of ['2026-12-10', '2026-12-25', '2026-12-31']) {
      const iso = bestDayLeft(m, today)
      expect(iso).toBeNull()
    }
    const all = makeMonth('2026-12')
    for (let d = 1; d <= 31; d++) {
      const today = `2026-12-${String(d).padStart(2, '0')}`
      const iso = bestDayLeft(all, today)
      if (iso) expect(iso >= today).toBe(true)
    }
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
