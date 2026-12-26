/**
 * "What do you need a day for?" for every birth day there is: all 60 birth days, every pair of elements a chart
 * may have no room for, every kind of day. No sky and no engine run is needed: the letters of a day decide.
 *
 * It holds the days to stay away from against the letters: a day whose letters speak for a thing as well is
 * never one of them (dayPurpose.ts, rule 5).
 */
import { describe, expect, it } from 'vitest'
import { dayPillarOf, type DayFacts } from '@/lib/calendar-engine/dayFacts'
import { monthDays, type MonthActsInput } from '@/lib/calendar-engine/plain/dayActs'
import { monthPurposes } from '@/lib/calendar-engine/plain/dayPurpose'
import type { DayPurpose, PurposeId } from '@/lib/calendar-engine/plain/plainTypes'
import { periodRelations } from '@/lib/destiny/periodFacts'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import { staticImports } from '../../../helpers/staticImports'

const daysFrom = (iso: string, count: number) =>
  Array.from({ length: count }, (_, i) =>
    new Date(Date.parse(`${iso}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)
  )
/** The sixty pillars, read off sixty days in a row. */
const SIXTY = daysFrom('2027-03-01', 60).map((d) => {
  const p = dayPillarOf(d)
  return p.stem + p.branch
})
const ELEMENTS = ['목', '화', '토', '금', '수'] as const
const HEAVY = ELEMENTS.flatMap((a, i) => ELEMENTS.slice(i + 1).map((b) => [a, b] as const))
const MONTHS = ['2027-03', '2027-04', '2027-05']

const letters = (p: string) => ({ stem: p[0], branch: p[1] })
interface Born {
  pillars: MonthActsInput['natal']['pillars']
  natal: Parameters<typeof periodRelations>[0]
  birthDate: string
}
function born(day: string, i: number, birthDate = '1990-10-22'): Born {
  // The other pillars turn with the day, so that all of them meet all kinds of days.
  const pillars = {
    year: SIXTY[(i * 7 + 3) % 60],
    month: SIXTY[(i * 11 + 5) % 60],
    day,
    time: SIXTY[(i * 13 + 1) % 60],
  }
  return {
    birthDate,
    pillars,
    natal: {
      dayStem: day[0],
      dayBranch: day[1],
      gender: 'female',
      pillars: {
        year: letters(pillars.year),
        month: letters(pillars.month),
        day: letters(pillars.day),
        time: letters(pillars.time),
      },
      includeHour: true,
      voidBranches: [],
      roles: null,
    },
  }
}

function month(b: Born, ym: string, avoid: readonly string[]): DayPurpose[] {
  const isos = daysFrom(`${ym}-01`, ym === '2027-04' ? 30 : 31)
  const facts = new Map(
    isos.map((iso) => {
      const pillar = dayPillarOf(iso)
      return [
        iso,
        {
          pillar,
          relations: periodRelations(b.natal, pillar.stem, pillar.branch),
          tenGod: sibsinOf(b.pillars.day[0], pillar.stem),
          tenGodPolarity: 0,
          contacts: [],
        } as unknown as DayFacts,
      ]
    })
  )
  const free = ELEMENTS.filter((e) => !avoid.includes(e))
  const input: MonthActsInput = {
    locale: 'en',
    ym,
    days: isos.map((iso) => ({
      iso,
      k: 'ordinary' as const,
      score: 60,
      hours: null,
      // What an old named day counts is set here, so that the reasons built on it come up as well.
      ev: {
        groups: ['marker:겁살', 'marker:양인']
          .filter((_, i) => Number(iso.slice(8)) % 5 === i)
          .map((key) => ({ key, lift: 0, pull: 2 })),
      } as unknown as MonthActsInput['days'][number]['ev'],
    })),
    factsOf: (iso) => facts.get(iso),
    natal: {
      pillars: b.pillars,
      birthDate: b.birthDate,
      yongsin: { primary: free[0], secondary: free[1], avoid: [...avoid] } as never,
      pillarAlts: [],
      zodiacAnimal: null,
    },
    balanceStable: true,
  }
  // No line of a day helps here: only the letters. The table of the kinds is the real one.
  return monthPurposes(input, new Map(), monthDays(input).kinds)
}

interface Not {
  id: PurposeId
  b: Born
  iso: string
  why: string
}
/** Every day the free list tells somebody to stay away from: all births, all charts, three months. */
function staysAway(birthDate?: string): Not[] {
  return SIXTY.flatMap((day, i) => {
    const b = born(day, i, birthDate)
    return HEAVY.flatMap((avoid) =>
      MONTHS.flatMap((ym) =>
        month(b, ym, avoid).flatMap(({ id, not }) =>
          not.map(({ d, why }) => ({ id, b, iso: `${ym}-${String(d).padStart(2, '0')}`, why }))
        )
      )
    )
  })
}
const ADULT = staysAway()
const MINOR = staysAway('2010-10-22')
const of = (list: readonly Not[], id: PurposeId) => list.filter((x) => x.id === id)

/** Short enough to read when it fails: how many, and the first five. */
const few = (list: readonly Not[]) => ({
  days: list.length,
  first: list.slice(0, 5).map(({ b, iso, why }) => `${b.pillars.day} ${iso} ${why}`),
})
const NONE = { days: 0, first: [] }

const relationsOf = ({ b, iso }: Not) => {
  const p = dayPillarOf(iso)
  return periodRelations(b.natal, p.stem, p.branch)
}

describe('the days to stay away from', () => {
  it('a first date: never a day whose animal is a match for the birth day, though it rubs as well', () => {
    const list = [...of(ADULT, 'date'), ...of(MINOR, 'friend')]
    expect(list.length).toBeGreaterThan(2000)
    const wrong = list.filter((x) =>
      relationsOf(x).some(
        (r) => r.natalPillar === 'day' && ['지지육합', '반합', '지지삼합'].includes(r.kind)
      )
    )
    expect(few(wrong)).toEqual(NONE)
  })

  it('a hard talk: never a day with a letter that stands for saying what you think', () => {
    const list = [...of(ADULT, 'talk'), ...of(MINOR, 'talk')]
    expect(list.length).toBeGreaterThan(500)
    const wrong = list.filter(({ b, iso }) => {
      const p = dayPillarOf(iso)
      return [p.stem, BRANCH_MAIN_QI[p.branch]].some((x) =>
        ['식신', '상관'].includes(sibsinOf(b.pillars.day[0], x))
      )
    })
    expect(few(wrong)).toEqual(NONE)
  })

  it('asking somebody, an interview, a big day at school: none at all', () => {
    expect(few(of(ADULT, 'interview'))).toEqual(NONE)
    expect(few(of(ADULT, 'ask'))).toEqual(NONE)
    expect(few(of(MINOR, 'school'))).toEqual(NONE)
    expect(few(of(MINOR, 'ask'))).toEqual(NONE)
  })

  it('family, a new project and exercise have some', () => {
    expect(of(ADULT, 'family').length).toBeGreaterThan(2000)
    expect(of(ADULT, 'start').length).toBeGreaterThan(2000)
    expect(of(ADULT, 'sport').length).toBeGreaterThan(2000)
  })

  it('nothing speaks against a trip, for anybody', () => {
    expect(few([...of(ADULT, 'travel'), ...of(MINOR, 'travel')])).toEqual(NONE)
  })
})

it('the code behind the list knows nothing of the yearly report', () => {
  for (const file of [
    'src/app/calendar/plainMonthServer.ts',
    'src/lib/calendar-engine/plain/dayPurpose.ts',
    'src/components/calendar/fortune/PurposeRow.tsx',
  ]) {
    const files = [...staticImports(file)]
    expect(files.length, file).toBeGreaterThan(5)
    // The table of the parts of life is shared by both. Nothing with a date in it is.
    expect(files.filter((f) => /yearReport\/(?!areas\.ts)/.test(f))).toEqual([])
  }
})
