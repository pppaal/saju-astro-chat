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
import { pillarsForLocalDate } from '@/lib/calendar-engine/periodPillars'
import { ganjiToKorean, ganjiToRoman } from '@/lib/saju/ganjiKo'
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
      'How does this Byeongo year (career & standing) play out for me, and what should I focus on?'
    )
    expect(out[0].text.ko).toContain('올해 병오년')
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
      'How does this Byeongo year play out for me, and what should I focus on?'
    )
    expect(first.text.ko).toContain('제게 어떻게')
  })

  // 1월 1일~입춘: 달력 연도는 이미 2027 인데 세운(입춘 기준)은 아직 병오(2026). 칩이
  // '2027년 병오년'처럼 다른 해를 한 문장에 묶지 않는다.
  it('never pairs the calendar year with the Saju year pillar (January, before Ipchun)', () => {
    const jan = pillarsForLocalDate(2027, 1, 20, 'America/New_York').year
    expect(`${jan.stem}${jan.branch}`).toBe('丙午')
    const lt = lifetime({
      currentYear: 2027,
      thisYear: {
        gz: `${jan.stem}${jan.branch}`,
        gzKr: ganjiToKorean(`${jan.stem}${jan.branch}`),
        gzEn: ganjiToRoman(jan.stem, jan.branch),
        sibsin: '',
        area: '',
        areaEn: '',
      },
    })
    const first = lifetimeCounselorSuggestions(lt)[0]
    expect(first.id).toBe('this-year')
    expect(first.text.en).not.toContain('2027')
    expect(first.text.ko).not.toContain('2027')
    expect(first.text.en).toContain('this Byeongo year')
    expect(first.text.ko).toContain('올해 병오년')
  })
})

describe('monthCounselorSuggestions', () => {
  it('best day, then a both-systems key day that is not the best day, then a caution day', () => {
    const out = monthCounselorSuggestions(month(), 10)
    expect(out.map((s) => s.id)).toEqual(['best-day', 'key-day', 'caution-day'])
    expect(out[0].text.en).toContain('Dec 14')
    expect(out[0].text.ko).toContain('12월 14일')
    // 12-14 는 이미 best-day — key-day 는 다음 날짜(12-18)로.
    expect(out[1].text.en).toContain('Dec 18')
    // 12-09 는 이미 지났다(오늘 10일) — 남은 조심일 12-21.
    expect(out[2].text.en).toBe('What should I keep in mind around Dec 21?')
  })

  // 월 총평(pickMonthActionDates, 감사 ai-text-04)과 같은 규칙 — 지난 날을 권하지 않는다.
  it('never suggests a day that has already passed', () => {
    const m = month({
      bestDay: { date: '12-03', score: 91 },
      goodDays: ['12-03', '12-05', '12-16', '12-12'],
      cautionDays: ['12-04', '12-09'],
      avoidDays: ['12-08', '12-24'],
      keyDays: [
        { date: '12-02', astro: [], saju: [], bothSystems: true },
        { date: '12-20', astro: [], saju: [], bothSystems: true },
      ],
    })
    const out = monthCounselorSuggestions(m, 10)
    // 최고일(3일)이 지났으면 남은 첫 좋은 날(12일), 큰 날은 20일, 조심은 남은 첫 날(24일).
    expect(out.map((s) => s.id)).toEqual(['good-day', 'key-day', 'caution-day'])
    expect(out[0].text.en).toBe(
      'My calendar marks Dec 12 as a good day this month. What is it good for?'
    )
    expect(out[0].text.ko).toContain('12월 12일')
    expect(out[0].text.en).not.toContain('best day')
    expect(out[1].text.en).toContain('Dec 20')
    expect(out[2].text.en).toBe('What should I keep in mind around Dec 24?')
    for (const s of out) expect(s.text.en).not.toMatch(/Dec (2|3|4|5|8|9)\b/)

    // 오늘 이후에 남은 날이 없으면 칩도 없다(지어내지 않음).
    expect(monthCounselorSuggestions(m, 25)).toEqual([])
    // 오늘이 최고일이면 그대로(포함 경계).
    expect(monthCounselorSuggestions(m, 3)[0].id).toBe('best-day')
  })

  it('skips malformed dates and a zero-score best day', () => {
    const out = monthCounselorSuggestions(
      month({
        bestDay: { date: '12-14', score: 0 },
        goodDays: [],
        keyDays: [{ date: 'Dec 18', astro: [], saju: [], bothSystems: true }],
        cautionDays: ['13-40'],
      }),
      1
    )
    expect(out).toEqual([])
  })

  it('never returns more than the cap', () => {
    expect(monthCounselorSuggestions(month(), 1).length).toBeLessThanOrEqual(
      MAX_COUNSELOR_SUGGESTIONS
    )
    expect(lifetimeCounselorSuggestions(lifetime()).length).toBeLessThanOrEqual(
      MAX_COUNSELOR_SUGGESTIONS
    )
  })

  it('suggestions are questions, not predictions', () => {
    for (const s of [
      ...monthCounselorSuggestions(month(), 1),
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
    // LifeView.test.tsx draws the page and taps the questions; this is only the wiring.
    expect(read('src/app/destiny/page.tsx')).toMatch(/birth=\{counselorBirth\}/)
    const src = read('src/app/destiny/LifeView.tsx')
    expect(src).toMatch(/questions = lifetimeCounselorSuggestions\(lifetime\)/)
    expect(src).toMatch(/suggestions=\{questions\}/)
    expect(src).toMatch(/suggestionEvent="destiny\.counselor_question"/)
  })

  it('/calendar passes month suggestions from today on', () => {
    const src = read('src/app/calendar/page.tsx')
    expect(src).toMatch(/suggestions=\{monthCounselorSuggestions\(month, month\.focusDay\)\}/)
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
