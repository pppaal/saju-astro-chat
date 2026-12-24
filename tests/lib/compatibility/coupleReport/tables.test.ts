/** The tables of the argument, without a sky: is there always something to say, and never twice? */
import { describe, expect, it } from 'vitest'
import { ARGUE_REPLIES, ARGUE_SCENES } from '@/lib/compatibility/coupleReport/text/argue'
import * as DATES from '@/lib/compatibility/coupleReport/text/dates'
import { HURT } from '@/lib/compatibility/coupleReport/text/hurt'
import { PHONES } from '@/lib/compatibility/coupleReport/text/phones'
import * as HABITS from '@/lib/compatibility/coupleReport/text/habits'

const scenes = Object.values(ARGUE_SCENES).flat()
const replies = Object.values(ARGUE_REPLIES).flat()
const twice = (lines: string[]) => lines.filter((line, i) => lines.indexOf(line) !== i)

describe('how two people argue', () => {
  it('has two scenes or more a sign that fit whoever is ahead elsewhere in the report', () => {
    for (const [sign, rows] of Object.entries(ARGUE_SCENES)) {
      const neutral = rows.filter(({ ahead, careless }) => !ahead && !careless)
      expect(neutral.length, sign).toBeGreaterThanOrEqual(2)
    }
  })

  it('has a scene in character for every sign of the other one', () => {
    const signs = Object.keys(ARGUE_SCENES) as Array<keyof typeof ARGUE_SCENES>
    for (const sign of signs) {
      const plain = ARGUE_SCENES[sign].filter(({ ahead, careless }) => !ahead && !careless)
      for (const other of signs) {
        const fitting = plain.filter(({ unlike }) => !unlike?.includes(other))
        expect(fitting.length, `${sign} and ${other}`).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it('has its own words for every sign: nothing said, heard or done stands there twice', () => {
    const said = [...scenes, ...replies].map(({ says }) => says)
    const heard = [...scenes, ...replies].flatMap(({ hears }) => [hears.quick, hears.slow])
    expect(scenes.length).toBeGreaterThanOrEqual(48)
    expect(replies).toHaveLength(24)
    for (const language of [0, 1] as const) {
      expect(twice([...said, ...heard].map((row) => row[language]))).toEqual([])
      expect(twice(scenes.map(({ when }) => when[language]))).toEqual([])
      expect(twice(scenes.map(({ end }) => end[language]))).toEqual([])
    }
  })

  it('has a first sentence for the picture in most scenes', () => {
    expect(scenes.filter(({ alone }) => alone).length / scenes.length).toBeGreaterThan(0.6)
  })
})

describe('where it can hurt', () => {
  const rows = Object.values(HURT).flatMap(({ even, mixed }) => [...even, ...mixed])
  it('has three wordings for every case, so that friends who compare find another', () => {
    for (const [element, cases] of Object.entries(HURT)) {
      for (const list of Object.values(cases))
        expect(list.length, element).toBeGreaterThanOrEqual(3)
      // {O} may have noticed elsewhere in the report. Then the other row stands here.
      for (const list of Object.values(cases)) {
        expect(list.filter(({ careless }) => !careless).length, element).toBeGreaterThanOrEqual(2)
      }
    }
    for (const language of [0, 1] as const) {
      expect(twice(rows.flatMap(({ text, say }) => [text[language], say[language]]))).toEqual([])
    }
  })
  it('gives a sentence to say about oneself, never a reproach', () => {
    for (const { say } of rows) expect(say[0]).not.toMatch(/\byou (always|never|don’t|didn’t)\b/i)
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
    expect(JSON.stringify([HABITS, PHONES, HURT, ARGUE_SCENES])).not.toMatch(
      /[Ss]ome days|[Oo]ther days|어떤 날은/
    )
  })
})
