/**
 * 무료 결과 → 상담사 '추천 첫 질문' — 화면이 그린 엔진 결과에서만 뽑고(없는 값은 안 지어냄),
 * 최대 3개, '첫 질문 무료' 한 줄은 가입 보너스와 상담 1턴 비용이 맞을 때만.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  firstQuestionsFreeLine,
  lifetimeCounselorSuggestions,
  monthCounselorSuggestions,
  parseMonthDay,
  MAX_COUNSELOR_SUGGESTIONS,
} from '@/lib/funnel/counselorSuggestions'
import { SIGNUP_BONUS_CREDITS } from '@/lib/config/signupBonus'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import type { DestinyLifetime } from '@/types/calendar/lifetime'
import type { DestinyMonth } from '@/types/calendar/month'

function lifetime(over: Partial<DestinyLifetime> = {}): DestinyLifetime {
  return {
    birthYear: 1990,
    currentYear: 2026,
    daewoon: [
      {
        gz: { hanja: '己卯', kr: '기묘', en: 'gimyo' },
        start: 2013,
        end: 2023,
        startAge: 23,
        endAge: 33,
        sibsin: '정재',
        known: true,
      },
      {
        gz: { hanja: '庚辰', kr: '경진', en: 'gyeongjin' },
        start: 2023,
        end: 2033,
        startAge: 33,
        endAge: 43,
        sibsin: '편관',
        known: true,
        now: true,
      },
    ],
    lifeStages: [],
    milestones: [],
    zrSpiritChapters: [],
    zrFortuneChapters: [],
    thisYear: {
      gz: '丙午',
      gzKr: '병오',
      gzEn: 'byeongo',
      sibsin: '정관',
      area: '일·명예',
      areaEn: 'career & standing',
    },
    lifeCurve: {
      points: [],
      peaks: [],
      troughs: [],
      nowAge: 36,
      now: { slope: 'rising', nextPeak: { age: 41, year: 2031, kind: 'peak' } },
    },
    ...over,
  }
}

function month(over: Partial<DestinyMonth> = {}): DestinyMonth {
  return {
    label: '2026년 12월',
    ym: '2026-12',
    woolun: { hanja: '庚子', kr: '경자', en: 'gyeongja' },
    cautionDays: ['12-09', '12-21'],
    goodDays: ['12-14'],
    bestDay: { date: '12-14', score: 88 },
    avoidDays: [],
    narrative: [],
    converge: {} as DestinyMonth['converge'],
    keyDays: [
      { date: '12-14', astro: [], saju: [], bothSystems: true },
      { date: '12-18', astro: ['Venus trine'], saju: ['정재'], bothSystems: true },
    ],
    focusDay: 10,
    calendar: [],
    ...over,
  }
}

describe('lifetimeCounselorSuggestions', () => {
  it('builds this-year, current decade and next curve mark from the rendered result', () => {
    const out = lifetimeCounselorSuggestions(lifetime())
    expect(out.map((s) => s.id)).toEqual(['this-year', 'this-decade', 'next-peak'])
    expect(out[0].text.en).toBe(
      'How does 2026, a Byeongo year (career & standing), play out for me, and what should I focus on?'
    )
    expect(out[0].text.ko).toContain('2026년 병오년')
    expect(out[0].text.ko).toContain('일·명예')
    expect(out[1].text.en).toContain('entered in 2023')
    expect(out[1].text.ko).toContain('(경진)')
    expect(out[2].text.en).toContain('2031 (age 41)')
  })

  it('falls back to the next trough when there is no next peak', () => {
    const lt = lifetime({
      lifeCurve: {
        points: [],
        peaks: [],
        troughs: [],
        nowAge: 36,
        now: { slope: 'falling', nextTrough: { age: 38, year: 2028, kind: 'trough' } },
      },
    })
    const ids = lifetimeCounselorSuggestions(lt).map((s) => s.id)
    expect(ids).toContain('next-trough')
    expect(ids).not.toContain('next-peak')
  })

  it('invents nothing when the engine result lacks a field', () => {
    const lt = lifetime({ thisYear: undefined, lifeCurve: undefined, daewoon: [] })
    expect(lifetimeCounselorSuggestions(lt)).toEqual([])
  })

  it('omits the area clause when the year has no area', () => {
    const lt = lifetime({
      thisYear: { gz: '丙午', gzKr: '병오', gzEn: 'byeongo', sibsin: '', area: '', areaEn: '' },
    })
    const first = lifetimeCounselorSuggestions(lt)[0]
    expect(first.text.en).toBe(
      'How does 2026, a Byeongo year, play out for me, and what should I focus on?'
    )
    expect(first.text.ko).toContain('제게 어떻게')
  })
})

describe('monthCounselorSuggestions', () => {
  it('best day, then a both-systems key day that is not the best day, then a caution day', () => {
    const out = monthCounselorSuggestions(month())
    expect(out.map((s) => s.id)).toEqual(['best-day', 'key-day', 'caution-day'])
    expect(out[0].text.en).toContain('Dec 14')
    expect(out[0].text.ko).toContain('12월 14일')
    // 12-14 는 이미 best-day — key-day 는 다음 날짜(12-18)로.
    expect(out[1].text.en).toContain('Dec 18')
    expect(out[2].text.en).toBe('What should I keep in mind around Dec 9?')
  })

  it('skips malformed dates and a zero-score best day', () => {
    const out = monthCounselorSuggestions(
      month({
        bestDay: { date: '12-14', score: 0 },
        keyDays: [{ date: 'Dec 18', astro: [], saju: [], bothSystems: true }],
        cautionDays: ['13-40'],
      })
    )
    expect(out).toEqual([])
  })

  it('never returns more than the cap', () => {
    expect(monthCounselorSuggestions(month()).length).toBeLessThanOrEqual(MAX_COUNSELOR_SUGGESTIONS)
    expect(lifetimeCounselorSuggestions(lifetime()).length).toBeLessThanOrEqual(
      MAX_COUNSELOR_SUGGESTIONS
    )
  })

  it('suggestions are questions, not predictions', () => {
    for (const s of [
      ...monthCounselorSuggestions(month()),
      ...lifetimeCounselorSuggestions(lifetime()),
    ]) {
      expect(s.text.en.trim().endsWith('?')).toBe(true)
      expect(s.text.ko.trim().endsWith('?')).toBe(true)
    }
  })
})

describe('parseMonthDay', () => {
  it('accepts MM-DD only', () => {
    expect(parseMonthDay('02-29')).toEqual({ m: 2, d: 29 })
    expect(parseMonthDay('2-9')).toBeNull()
    expect(parseMonthDay('00-10')).toBeNull()
    expect(parseMonthDay(undefined)).toBeNull()
  })
})

describe('firstQuestionsFreeLine', () => {
  it('states exactly the signup bonus when one counselor question costs one credit', () => {
    expect(CREDIT_COSTS.counselorTurn).toBe(1)
    expect(firstQuestionsFreeLine('en')).toBe(
      `Your first ${SIGNUP_BONUS_CREDITS} questions are free when you sign up.`
    )
    expect(firstQuestionsFreeLine('ko')).toBe(
      `가입하면 첫 질문 ${SIGNUP_BONUS_CREDITS}개는 무료예요.`
    )
  })
})

describe('free-result pages wire the suggestions and the click beacon', () => {
  const read = (p: string) => readFileSync(path.join(process.cwd(), p), 'utf8')

  it('/destiny passes lifetime suggestions + the rendered person', () => {
    const src = read('src/app/destiny/page.tsx')
    expect(src).toMatch(/suggestions=\{lifetimeCounselorSuggestions\(lifetime\)\}/)
    expect(src).toMatch(/suggestionEvent="destiny\.counselor_question"/)
    expect(src).toMatch(/birth=\{counselorBirth\}/)
  })

  it('/calendar passes month suggestions', () => {
    const src = read('src/app/calendar/page.tsx')
    expect(src).toMatch(/suggestions=\{monthCounselorSuggestions\(month\)\}/)
    expect(src).toMatch(/suggestionEvent="calendar\.counselor_question"/)
  })

  it('every client FunnelEvent is on the server allowlist (and vice versa)', () => {
    const client = read('src/lib/metrics/trackFunnel.ts')
    const union = client.slice(
      client.indexOf('export type FunnelEvent'),
      client.indexOf('export function')
    )
    const clientEvents = [...union.matchAll(/\|\s*'([a-z0-9_.]+)'/g)].map((m) => m[1]).sort()
    const route = read('src/app/api/track/funnel/route.ts')
    const list = route.slice(route.indexOf('const FUNNEL_EVENTS'), route.indexOf('] as const'))
    const serverEvents = [...list.matchAll(/'([a-z0-9_.]+)'/g)].map((m) => m[1]).sort()
    expect(clientEvents).toEqual(serverEvents)
    expect(serverEvents).toEqual(
      expect.arrayContaining([
        'destiny.counselor_cta',
        'destiny.counselor_question',
        'calendar.counselor_cta',
        'calendar.counselor_question',
      ])
    )
  })
})
