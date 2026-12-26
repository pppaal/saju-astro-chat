/**
 * 쉬운 달력 공유 본문(성장 계획 #5) — 'Share my month' · 'Share this day' 가 공유 라우트로 보내는 본문.
 *
 *  - 본문 키는 정해진 것뿐(이름 · 생년월일 · 출생 시각 · 출생지 · 좌표 · 존 · 근거 카드 · 상세 없음).
 *  - 합성 달(fixture)의 근거 · 차트 줄에 있는 출생 말('birth-year Pig', 'Feb 9, 1995, 6:40 AM, Seoul',
 *    'birth Venus')이 본문 어디에도 없다.
 *  - 시트 한 줄의 'Your saju … today:' 머리는 떼고 경향 구절만, 날짜 중립('today' 없음).
 *  - 표시 문자열(marks)은 그 달의 표시와 같은 순서 · 같은 길이, firstDow 는 그 달의 1일 요일.
 *  - 길이는 라우트 zod 상한 안(기간 60 · 헤드라인 280/160 · 하이라이트 160 · 날짜 라벨 40).
 */
import { describe, it, expect } from 'vitest'
import {
  dayShareBody,
  dayShareText,
  monthShareBody,
  monthShareText,
  shareClause,
  TONE_OF_MARK,
} from '@/lib/calendar-engine/plain/shareCalendar'
import { MARKS_RE, decodeMarks } from '@/lib/share/dayMarks'
import { makeMonth } from '../../../components/calendar/fortune/fixture'

const BIRTH_BITS = [
  /birth/i,
  /\b1995\b/,
  /6:40/,
  /Seoul/,
  /\bPig\b/,
  /Venus/,
  /Uranus/,
  /UTC/,
  /latitude|longitude/i,
  /\$|credit/i,
]

function expectNoBirthData(obj: unknown) {
  const s = JSON.stringify(obj)
  for (const re of BIRTH_BITS) expect(s, `matched ${re}`).not.toMatch(re)
}

describe('monthShareBody', () => {
  const m = makeMonth('2026-12')

  it('carries only the period, headline, highlights and marks', () => {
    const b = monthShareBody(m, 'en')
    expect(Object.keys(b).sort()).toEqual(
      ['firstDow', 'headline', 'highlights', 'isKo', 'marks', 'periodLabel'].sort()
    )
    expect(b.isKo).toBe(false)
    expect(b.periodLabel).toBe('December 2026')
    expect(b.headline).toBe(`My December: ${m.counts.good} good days`)
    expect(b.highlights[0]).toMatch(/^Best day: Sun, Dec 20\. /)
    expect(b.highlights[1]).toMatch(/^Good days: Dec 1, /)
    expect(b.highlights[2]).toMatch(/^Take it easy: Dec 4, /)
  })

  it('marks follow the engine marks, in day order, and firstDow is the 1st of the month', () => {
    const b = monthShareBody(m, 'en')
    expect(b.marks).toMatch(MARKS_RE)
    expect(decodeMarks(b.marks)).toEqual(m.days.map((d) => d.k))
    expect(b.firstDow).toBe(m.firstDow)
  })

  it('never carries birth data, evidence words or the chart note', () => {
    expectNoBirthData(monthShareBody(m, 'en'))
    expectNoBirthData(monthShareBody(m, 'ko'))
  })

  it('stays inside the route limits', () => {
    for (const L of ['en', 'ko'] as const) {
      const b = monthShareBody(m, L)
      expect(b.periodLabel.length).toBeLessThanOrEqual(60)
      expect(b.headline.length).toBeLessThanOrEqual(280)
      expect(b.highlights.length).toBeLessThanOrEqual(5)
      for (const h of b.highlights) expect(h.length).toBeLessThanOrEqual(160)
    }
  })

  it('a month with no best day leaves the best line out', () => {
    const b = monthShareBody(makeMonth('2027-02', { allEasy: true }), 'en')
    expect(b.highlights.join(' ')).not.toMatch(/Best day/)
    expect(b.headline).toBe('My February: 0 good days')
  })
})

describe('dayShareBody', () => {
  const m = makeMonth('2026-12')
  const best = m.days.find((d) => d.k === 'best')!

  it('the headline is the tendency clause, without "your saju" or "today"', () => {
    const b = dayShareBody(best, 'en')
    expect(b.headline).toBe('Tasks tend to move (day 20).')
    expect(b.headline).not.toMatch(/\byour\b|\btoday\b/i)
    expect(b.dateLabel).toBe('Sun, Dec 20, 2026')
    expect(b.mark).toBe('best')
    expect(b.tone).toBe(TONE_OF_MARK.best)
    expect(b.subline).toMatch(/^Good for: /)
  })

  it('never carries birth data or evidence words', () => {
    for (const d of m.days) {
      expectNoBirthData(dayShareBody(d, 'en'))
      expectNoBirthData(dayShareBody(d, 'ko'))
    }
  })

  it('carries only the route fields', () => {
    expect(Object.keys(dayShareBody(best, 'en')).sort()).toEqual(
      ['dateLabel', 'headline', 'isKo', 'mark', 'score', 'subline', 'tone'].sort()
    )
  })

  it('stays inside the route limits', () => {
    for (const d of m.days) {
      const b = dayShareBody(d, 'en')
      expect(b.dateLabel.length).toBeLessThanOrEqual(40)
      expect(b.headline.length).toBeLessThanOrEqual(160)
      expect((b.subline ?? '').length).toBeLessThanOrEqual(160)
      expect(Number.isInteger(b.score) && b.score >= 0 && b.score <= 100).toBe(true)
    }
  })
})

describe('a month with one thing to do and one to leave', () => {
  const m = makeMonth('2026-12', { acts: true })
  const best = m.days.find((d) => d.k === 'best')!
  const easy = m.days.find((d) => d.k === 'easy')!

  it('a day keeps its kind, so nobody has to work it out again', () => {
    expect(dayShareBody(best, 'en').act).toEqual({
      kind: best.acts!.kind,
      side: 'do',
      title: best.acts!.title,
    })
    expect(dayShareBody(easy, 'en').act).toEqual({
      kind: easy.acts!.kind,
      side: 'leave',
      title: easy.acts!.title,
    })
    // A sun without one kind has a picture of its own, and under 19 two kinds have other ones.
    const as = (o: object) => dayShareBody({ ...best, acts: { ...best.acts!, ...o } }, 'en').act
    expect(as({ kind: 'any' })?.kind).toBe('any')
    expect(as({ kind: 'date', young: true })?.young).toBe(true)
    expect(as({ kind: 'chores', young: true })).not.toHaveProperty('young')
    // A row stored before the kinds has none.
    expect(as({ kind: undefined, side: undefined })).toBeUndefined()
    expect(dayShareBody({ ...best, acts: undefined }, 'en')).not.toHaveProperty('act')
  })

  it('a month keeps the kind and the name of its best day, and nothing more about it', () => {
    expect(monthShareBody(m, 'en').best).toEqual(dayShareBody(best, 'en').act)
    expect(monthShareBody({ ...m, best: null }, 'en')).not.toHaveProperty('best')
    expect(monthShareBody(makeMonth('2026-12'), 'en')).not.toHaveProperty('best')
  })

  /** The reasons and the four signs would tell the birth animals to whoever gets the link. */
  const WHY = /\bsigns?\b|helper animal|born on|Rooster|Rabbit|Dog\b|Goat|자리|사주|Why:|왜:/

  it('shares what to do or to leave, never why', () => {
    const month = monthShareBody(m, 'en')
    expect(month.highlights[0]).toBe('Best day: Sun, Dec 20. Ask for the big favor (day 20).')
    const day = dayShareBody(best, 'en')
    expect(day.headline).toBe(best.acts!.do!.text)
    expect(day.subline).toBe(best.acts!.leave!.text)
    expect(dayShareBody(easy, 'en').headline).toBe(easy.acts!.leave!.text)
    // 'Good day for rest' on a day to take it easy: the line is about resting, not the thing to leave.
    const rest = { ...easy, acts: { ...easy.acts!, kind: 'rest' as const, side: 'do' as const } }
    expect(rest.acts.lead).toBe('leave')
    expect(dayShareBody(rest, 'en').headline).toBe(rest.acts.do!.text)
    expect(dayShareBody(rest, 'en').subline).toBe(rest.acts.leave!.text)
    expect(dayShareText(rest, 'en')).toContain(rest.acts.do!.text)
    const one = { ...best, acts: { ...best.acts!, leave: null } }
    expect(dayShareBody(one, 'en').subline).toBeUndefined()
    for (const L of ['en', 'ko'] as const) {
      expect(JSON.stringify(monthShareBody(m, L))).not.toMatch(WHY)
      expect(monthShareText(m, '2026-12-01', L)).not.toMatch(WHY)
      for (const d of m.days) {
        expect(JSON.stringify(dayShareBody(d, L))).not.toMatch(WHY)
        expect(dayShareText(d, L)).not.toMatch(WHY)
      }
    }
  })

  it('sends a message that asks back, in the right tense', () => {
    // Two friends can have the same best day, so the message says what the day is for.
    expect(monthShareText(m, '2026-12-11', 'en')).toBe(
      'Sunday, December 20 is my best day to ask a favor. What’s yours for?'
    )
    // The best day is over: nobody sends a friend a day of last week. The next good one, or the headline.
    expect(monthShareText(m, '2026-12-24', 'en')).toBe(
      'Saturday, December 26 is my next good day. When is yours?'
    )
    // The next good one is the day it is sent: nobody calls today 'my next good day'.
    expect(monthShareText(m, '2026-12-26', 'en')).toBe('Today is a good day for me. When is yours?')
    expect(monthShareText(m, '2026-12-26', 'ko')).toBe('오늘이 나한테 좋은 날이야. 너는 언제야?')
    expect(monthShareText(m, '2026-12-30', 'en')).toBe(monthShareBody(m, 'en').headline)
    const title = '도움을 청하기 가장 좋은 날'
    const ko = {
      ...m,
      days: m.days.map((d) => (d === best ? { ...d, acts: { ...d.acts!, title } } : d)),
    }
    expect(monthShareText(ko, '2026-12-11', 'ko')).toBe(
      '12월 20일 일요일은 나한테 도움을 청하기 가장 좋은 날이야. 너는 뭐 하기 좋은 날이야?'
    )
    expect(monthShareText(m, '2026-12-24', 'ko')).toBe(
      '12월 26일 토요일이 내 다음 좋은 날이야. 너는 언제야?'
    )
    // A day without a line of its own (an older row): only the date.
    expect(monthShareText(makeMonth('2026-12'), '2026-12-11', 'en')).toBe(
      'Sunday, December 20 is my best day. When is yours?'
    )
    expect(dayShareText(best, 'en')).toBe(
      'My calendar for Sun, Dec 20: “Ask for the big favor (day 20).” What does yours say?'
    )
    // No best day: the headline goes along, nothing is made up.
    expect(monthShareText({ ...m, best: null }, '2026-12-01', 'en')).toBe(
      `My December: ${m.counts.good} good days`
    )
  })
})

describe('shareClause', () => {
  it('keeps only the clause after the lead, capitalized', () => {
    expect(shareClause('Your saju brings up money today: spending tends to run high.', 'en')).toBe(
      'Spending tends to run high.'
    )
    expect(shareClause('Astrology brings up love today: plans tend to shift.', 'en')).toBe(
      'Plans tend to shift.'
    )
  })
  it('the quiet line drops the saju theme', () => {
    expect(
      shareClause('A quiet day in both charts. Today\u2019s saju theme: rest and learning.', 'en')
    ).toBe('A quiet day in both charts.')
    expect(shareClause('오늘은 두 차트 모두 조용한 날이에요. 오늘 사주의 주제: 배움.', 'ko')).toBe(
      '두 차트 모두 조용한 날이에요.'
    )
  })
  it('KO lead is cut the same way', () => {
    expect(shareClause('오늘 사주는 일 이야기를 꺼내요. 일이 잘 풀리는 편이에요.', 'ko')).toBe(
      '일이 잘 풀리는 편이에요.'
    )
  })
})
