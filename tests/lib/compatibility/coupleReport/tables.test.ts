/** The tables of the argument, without a sky: is there always something to say, and never twice? */
import { describe, expect, it } from 'vitest'
import { TEMPER } from '@/lib/compatibility/coupleReport/text/argue'
import * as DATES from '@/lib/compatibility/coupleReport/text/dates'
import { PHONES } from '@/lib/compatibility/coupleReport/text/phones'
import * as HABITS from '@/lib/compatibility/coupleReport/text/habits'

const flat = (rows: readonly (readonly string[])[]) => rows.map((row) => row.join(' / '))

describe('how somebody argues', () => {
  it('has two beginnings or more a sign that fit whoever is ahead elsewhere in the report', () => {
    for (const [sign, { beginnings }] of Object.entries(TEMPER)) {
      const neutral = beginnings.filter(({ ahead, careless }) => !ahead && !careless)
      expect(neutral.length, sign).toBeGreaterThanOrEqual(2)
    }
  })

  it('has its own words for every sign: nothing said or heard stands there twice', () => {
    const said = Object.values(TEMPER).flatMap(({ says }) => flat(says))
    const heard = Object.values(TEMPER).flatMap(({ heardBy }) =>
      Object.values(heardBy).flatMap(flat)
    )
    expect(said).toHaveLength(60)
    expect(heard).toHaveLength(144)
    for (const language of [0, 1]) {
      const all = [...said, ...heard].map((row) => row.split(' / ')[language])
      expect(all.filter((line, i) => all.indexOf(line) !== i)).toEqual([])
    }
  })

  it('has its own words for every beginning and every end', () => {
    const rows = Object.values(TEMPER).flatMap(({ beginnings }) =>
      beginnings.flatMap(({ when, ends }) => [when, ...ends.map(({ any }) => any)])
    )
    for (const language of [0, 1]) {
      const all = rows.map((row) => row[language])
      expect(all.filter((line, i) => all.indexOf(line) !== i)).toEqual([])
    }
  })
})

describe('what to do on a date', () => {
  it('never says today: it is read days or weeks before', () => {
    const plans = JSON.stringify([
      DATES.GOOD_FOR,
      DATES.PICKED_UP,
      DATES.SPECIAL_DAYS,
      DATES.EASY_FIRST,
      DATES.EASY_SECOND,
    ])
    expect(plans.length).toBeGreaterThan(5000)
    expect(plans.match(/\b(today|tonight|tomorrow)\b|오늘|내일/gi) ?? []).toEqual([])
  })
  it('has more than one plan for every holiday, so that friends who compare find another', () => {
    for (const [day, { plans }] of Object.entries(DATES.SPECIAL_DAYS)) {
      expect(plans.length, day).toBeGreaterThanOrEqual(2)
      expect(new Set(plans.map(({ any }) => any[0])).size, day).toBe(plans.length)
    }
    expect(DATES.SPECIAL_DAYS['12-31'].plans.length).toBeGreaterThanOrEqual(5)
  })
})

describe('the scenes', () => {
  it('take a side: a line that is right on any day can be ticked by nobody', () => {
    expect(JSON.stringify([HABITS, PHONES, TEMPER])).not.toMatch(
      /[Ss]ome days|[Oo]ther days|어떤 날은/
    )
  })
})
