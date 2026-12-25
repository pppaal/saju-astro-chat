/**
 * '한 해 한눈에'(yearGlance) — 한 해나 달들을 묻는 질문에 달마다 한 줄. 빠지는 달이 없고, 표시는 '계산이 고른
 * 때'와 같은 셈이며, 가장 좋은 때와 가장 조심할 때는 문턱을 넘은 달에만 붙는다. 어느 쪽도 아닌 달에는 등급 말을
 * 붙이지 않는다. 점성만이면 토성은 닿아 있는 달마다 세고, 닿아 있는 것이 있는 달은 '조용함'이 아니다.
 */
import { describe, expect, it } from 'vitest'
import { buildLifeMap } from '@/lib/destiny/lifeMap'
import { countPeriod, GOOD_FROM, HARD_FROM } from '@/lib/destiny/pickedTimes'
import type { ExactHit, HardRun } from '@/lib/destiny/skyScan'
import {
  calendarGlanceMonths,
  formatSkyGlance,
  formatYearGlance,
  GLANCE_TOP_MAX,
  GLANCE_USE,
  glanceMonths,
} from '@/lib/destiny/yearGlance'
import { poeticHit } from '../../helpers/poeticWords'

const TZ = 'Asia/Seoul'
const TODAY = '2026-12-26'
const NOW = new Date('2026-12-26T12:00:00Z')
const natalOf = async (birthDate: string, birthTime = '20:10') =>
  (
    await buildLifeMap(
      {
        birthDate,
        birthTime,
        gender: 'female',
        latitude: 37.5665,
        longitude: 126.978,
        timeZone: TZ,
      },
      { now: NOW, sources: { saju: true, astro: false } }
    )
  ).period!
const PEOPLE = ['1987-02-26', '1992-10-30', '1956-06-11', '2001-03-19', '1975-12-02']
const glance = async (birthDate: string, view: number | 'ahead', locale: 'ko' | 'en') =>
  formatYearGlance(
    {
      view,
      today: TODAY,
      timeZone: TZ,
      birthDate,
      natal: await natalOf(birthDate),
      hits: null,
    },
    locale
  ).split('\n')

/** 접촉 하나 — 이 표가 읽는 것만. */
const hit = (body: string, aspect: string, ymd: string) =>
  ({
    body,
    aspect,
    ymd,
    target: 'Venus',
    varies: false,
    instantMs: Date.parse(`${ymd}T00:00:00Z`),
  }) as unknown as ExactHit

describe('which months', () => {
  it('a year: its twelve saju months, back to back; months already over are left out', () => {
    const months = glanceMonths(2027, TODAY, TZ)
    expect(months).toHaveLength(12)
    expect(months[0].from).toBe('2027-01-05')
    for (const [i, m] of months.slice(1).entries())
      expect(Date.parse(m.from) - Date.parse(months[i].through)).toBe(86_400_000)
    expect(glanceMonths(2027, '2027-07-20', TZ)[0].through >= '2027-07-20').toBe(true)
  })
  it('the next twelve months start with the month that still has two weeks left', () => {
    expect(glanceMonths('ahead', TODAY, TZ)).toHaveLength(12)
    expect(glanceMonths('ahead', TODAY, TZ)[0].from).toBe('2027-01-05')
    expect(glanceMonths('ahead', '2026-12-10', TZ)[0].from).toBe('2026-12-07')
  })
  it('astrology alone: twelve calendar months', () => {
    const months = calendarGlanceMonths('ahead', TODAY)
    expect([months[0], months[11]]).toEqual([
      { from: '2027-01-01', through: '2027-01-31' },
      { from: '2027-12-01', through: '2027-12-31' },
    ])
    expect(calendarGlanceMonths(2028, TODAY)[1]).toEqual({
      from: '2028-02-01',
      through: '2028-02-29',
    })
  })
})

describe('with saju', () => {
  it('every month has one row whose words are the ones its own count gives', async () => {
    for (const person of PEOPLE) {
      const natal = await natalOf(person)
      const months = glanceMonths(2027, TODAY, TZ)
      const [head, use, ...rows] = await glance(person, 2027, 'en')
      expect(head).toMatch(/^## PICKED BY THE CALCULATION: THE YEAR AT A GLANCE \(2027, one row/)
      expect(use).toBe(GLANCE_USE.en)
      expect(rows).toHaveLength(12)
      const counts = months.map((m) => countPeriod(natal, m.stem!, m.branch!))
      rows.forEach((row, i) => {
        const { all } = counts[i]
        const start = `- ${months[i].from}~${months[i].through}: `
        expect(row.startsWith(start) && row.length > start.length, row).toBe(true)
        const said = /overall (good|take care)\b/.exec(row)?.[1] ?? null
        expect(said).toBe(all >= GOOD_FROM ? 'good' : all <= HARD_FROM ? 'take care' : null)
        expect(row).not.toMatch(/in between|, ,|: ,|: \./)
      })
      // 으뜸 표시는 점수가 가장 높은 달에만 — 문턱을 넘은 달이 없으면 '그중 수월한'으로만 말한다.
      const marked = rows.flatMap((r, i) =>
        /overall good \(the best\)/.test(r) ? [counts[i].all] : []
      )
      expect(marked.length).toBeLessThanOrEqual(GLANCE_TOP_MAX)
      for (const all of marked) expect(all).toBe(Math.max(...counts.map((c) => c.all)))
      if (!counts.some((c) => c.all >= GOOD_FROM))
        expect(rows.join('\n')).not.toMatch(/overall [a-z ]+ \(the best\)/)
    }
  })
  it('Korean: the same rows, plain words, and nobody is told that a time acts like a person', async () => {
    for (const person of PEOPLE)
      for (const locale of ['ko', 'en'] as const) {
        const text = (await glance(person, 'ahead', locale)).join('\n')
        expect(poeticHit(text, locale), person).toBeNull()
        expect(text.split('\n')).toHaveLength(14)
        if (locale === 'ko')
          expect(text).toMatch(/^## 계산이 고른 때: 한 해 한눈에 \(다가올 열두 달, 달마다 한 줄/)
      }
  })
  it('under 18: neither love nor money', async () => {
    const rows = await glance('2010-04-03', 2027, 'en')
    expect(rows).toHaveLength(14)
    expect(rows.join('\n')).not.toMatch(/love|money|partner|dating/i)
  })
})

describe('astrology alone', () => {
  it('good, take care, mixed and quiet by the aspects exact in that month', () => {
    const hits = [
      hit('Jupiter', 'trine', '2027-03-04'),
      hit('Saturn', 'square', '2027-05-06'),
      hit('Saturn', 'opposition', '2027-05-20'),
      hit('Jupiter', 'conjunction', '2027-08-01'),
      hit('Uranus', 'square', '2027-08-09'),
    ]
    const rows = formatSkyGlance(2027, TODAY, [{ who: '', hits }], 'en')
      .split('\n')
      .slice(2)
    expect(rows).toHaveLength(12)
    expect(rows[2]).toMatch(/^- 2027-03: good \(the best\)\. Jupiter .*2027-03-04$/)
    expect(rows[4]).toMatch(/^- 2027-05: take care \(the one to take most care with\)\. Saturn /)
    expect(rows[7]).toMatch(/^- 2027-08: mixed\. /)
    expect(rows.filter((r) => r.endsWith(': quiet'))).toHaveLength(9)
    expect(formatSkyGlance(2027, TODAY, [{ who: '', hits: [] }], 'en')).toBe('')
  })
  it('Saturn counts in every month it stays in contact; a month with a contact running is not quiet', () => {
    // 정확한 날만 보던 때: 3월과 5월 사이의 4월이 '조용함'이라, 답이 조심하라던 4월을 '아무 일 없다'고 적었다.
    const run = (body: string, target: string, from: string, through: string) =>
      ({ body, target, aspect: 'square', varies: false, from, through }) as HardRun
    const hits = [
      hit('Saturn', 'square', '2027-03-27'),
      hit('Jupiter', 'sextile', '2027-06-18'),
      hit('Jupiter', 'sextile', '2027-10-10'),
    ]
    const runs = [
      run('Saturn', 'Venus', '2027-03-02', '2027-04-20'),
      run('Saturn', 'Moon', '2027-04-13', '2027-06-05'),
      run('Saturn', 'Moon', '2027-10-17', '2027-12-31'),
      run('Neptune', 'Mercury', '2027-02-10', '2027-09-30'),
    ]
    const rows = formatSkyGlance(2027, TODAY, [{ who: '', hits, runs }], 'en')
      .split('\n')
      .slice(2)
    expect(rows[0]).toBe('- 2027-01: quiet')
    // 해왕성은 세지 않는다 — 다른 것이 없는 달에만 적는다.
    expect(rows[1]).toBe('- 2027-02: nothing exact. Neptune [square] Mercury from 2027-02-10')
    expect(rows[2]).toBe('- 2027-03: take care. Saturn [square] Venus 2027-03-27')
    expect(rows[3]).toBe(
      '- 2027-04: take care (the one to take most care with). Saturn [square] Venus until 2027-04-20, Saturn [square] Moon from 2027-04-13'
    )
    expect(rows[4]).toBe('- 2027-05: take care. Saturn [square] Moon all month')
    // 열흘이 안 되면 등급에는 안 들어가지만 날짜는 적는다.
    expect(rows[5]).toBe(
      '- 2027-06: good (the best). Jupiter [sextile] Venus 2027-06-18, Saturn [square] Moon until 2027-06-05'
    )
    expect(rows[6]).toBe('- 2027-07: nothing exact. Neptune [square] Mercury all month')
    expect(rows[9]).toMatch(/^- 2027-10: mixed\. .*Saturn \[square\] Moon from 2027-10-17$/)
    const ko = formatSkyGlance(2027, TODAY, [{ who: '', hits, runs }], 'ko')
    expect(ko).toMatch(/^- 2027-04: 조심 \(가장 조심할 때\)\. .*2027-04-20까지, .*2027-04-13부터$/m)
    expect(poeticHit(ko, 'ko')).toBeNull()
  })
  it('two people: each contact says whose chart it is', () => {
    const text = formatSkyGlance(
      2027,
      TODAY,
      [
        { who: '{A}', hits: [hit('Jupiter', 'trine', '2027-03-04')] },
        { who: '{B}', hits: [hit('Saturn', 'square', '2027-03-20')] },
      ],
      'ko'
    )
    expect(text).toMatch(/^- 2027-03: 엇갈림\. \{A\}: .* · \{B\}: /m)
  })
})
