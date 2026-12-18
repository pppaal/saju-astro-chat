/**
 * 처음 온 /calendar 의 'Example' 달(SamplePeek)과 /calendar/preview 의 'Make mine, free'(성장 계획 #4).
 *  - 예시 달은 받은 모델(실제 엔진 출력)만 그린다 — 이름표 'Example', 만든 인물 한 줄, 이유 한 줄,
 *    'See an example first' → /calendar/preview. 모델이 없으면 이름표 · 링크만(폼은 BirthGate 가 늘 띄운다).
 *  - peekReasonDay: 오늘(포함)부터 다음 좋은 날 → 없으면 그 달 최고의 날 → 없으면 null.
 *  - Make mine, free → /calendar.
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import type {
  DayKind,
  PlainCalendarModel,
  PlainDay,
  PlainMonth,
} from '@/lib/calendar-engine/plain/plainTypes'
import SamplePeek, { SamplePeekSkeleton, peekReasonDay } from '@/app/calendar/SamplePeek'
import MakeMineBar, { MAKE_MINE_HREF, makeMineLabel } from '@/app/calendar/preview/MakeMineBar'
import { sampleBornLine } from '@/app/calendar/preview/sample'

const day = (d: number, k: DayKind, line = `reason ${d}`): PlainDay =>
  ({ d, iso: `2026-12-${String(d).padStart(2, '0')}`, k, line }) as unknown as PlainDay

function month(kinds: DayKind[], best: number | null): PlainMonth {
  const days = kinds.map((k, i) => day(i + 1, k))
  const count = (ks: DayKind[]) => days.filter((d) => ks.includes(d.k)).length
  return {
    ym: '2026-12',
    y: 2026,
    m: 12,
    len: days.length,
    firstDow: 2,
    name: 'December',
    counts: {
      good: count(['good', 'best']),
      mixed: count(['mixed']),
      ordinary: count(['ordinary']),
      easy: count(['easy']),
    },
    best,
    days,
  } as unknown as PlainMonth
}

const kinds: DayKind[] = Array.from({ length: 31 }, (_, i) =>
  i === 20 ? 'best' : i % 5 === 0 ? 'good' : i % 7 === 3 ? 'easy' : 'ordinary'
)

describe('peekReasonDay', () => {
  const m = month(kinds, 21)
  it('picks the next good day from today (today included)', () => {
    expect(peekReasonDay(m, '2026-12-11')?.d).toBe(11)
    expect(peekReasonDay(m, '2026-12-12')?.d).toBe(16)
  })
  it('falls back to the best day when no good day is left', () => {
    const late = month(
      kinds.map((k, i) => (i < 20 ? k : 'ordinary')),
      6
    )
    expect(peekReasonDay(late, '2026-12-25')?.d).toBe(6)
  })
  it('returns null for a month with no good day at all', () => {
    expect(peekReasonDay(month(Array(31).fill('ordinary'), null), '2026-12-01')).toBeNull()
  })
})

describe('SamplePeek', () => {
  const model = {
    locale: 'en',
    todayIso: '2026-12-12',
    zone: 'Austin',
    months: [month(kinds, 21)],
  } as unknown as PlainCalendarModel

  it('labels the month as an example of a made-up person and links to the full example', () => {
    render(<SamplePeek model={model} locale="en" />)
    const peek = screen.getByTestId('sample-peek')
    expect(screen.getByText('Example')).toBeTruthy()
    expect(screen.getByText(sampleBornLine('en'))).toBeTruthy()
    expect(sampleBornLine('en')).toBe('A made-up person, born Feb 9, 1995, 6:40 AM, Seoul')
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^December 2026/)
    expect(peek.querySelectorAll('[data-kind]').length).toBe(31)
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      `December 2026: ${model.months[0].counts.good} good days, ${model.months[0].counts.easy} take-it-easy days`
    )
    // 이유 = 다음 좋은 날(16일)의 엔진 문장. 앞에 'For this person:' — 2인칭 엔진 문장이 내 이야기로
    // 읽히지 않게.
    const why = screen.getByText('reason 16')
    expect(why.textContent).toBe('For this person: reason 16')
    const link = screen.getByTestId('see-example')
    expect(link.getAttribute('href')).toBe('/calendar/preview')
    expect(link.textContent).toContain('See an example first')
    // 칸은 누를 수 없다(버튼 · 링크 없음 — 링크는 예시 전체 하나뿐).
    expect(peek.querySelectorAll('button').length).toBe(0)
    expect(peek.querySelectorAll('a').length).toBe(1)
  })

  it('without a model: badge and link only', () => {
    render(<SamplePeek model={null} locale="en" />)
    expect(screen.getByText('Example')).toBeTruthy()
    expect(screen.getByTestId('see-example').getAttribute('href')).toBe('/calendar/preview')
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('skeleton keeps the label and link while the month streams in', () => {
    render(<SamplePeekSkeleton locale="en" />)
    expect(screen.getByTestId('sample-peek').getAttribute('aria-busy')).toBe('true')
    expect(screen.getByText('Example')).toBeTruthy()
    expect(screen.getByTestId('see-example')).toBeTruthy()
  })
})

describe('MakeMineBar', () => {
  it("'Make mine, free' goes to /calendar", () => {
    render(<MakeMineBar locale="en" />)
    const a = screen.getByTestId('make-mine')
    expect(a.getAttribute('href')).toBe('/calendar')
    expect(MAKE_MINE_HREF).toBe('/calendar')
    expect(a.textContent).toBe('Make mine, free')
    expect(makeMineLabel('ko')).toBe('내 달력 만들기, 무료')
  })
})
