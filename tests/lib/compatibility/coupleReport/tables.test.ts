/** The tables of the argument, without a sky: is there always something to say, and never twice? */
import { describe, expect, it } from 'vitest'
import { ARGUE_SCENES } from '@/lib/compatibility/coupleReport/text/argue'
import * as DATES from '@/lib/compatibility/coupleReport/text/dates'
import { MISREAD } from '@/lib/compatibility/coupleReport/text/misread'
import { PHONES } from '@/lib/compatibility/coupleReport/text/phones'
import * as HABITS from '@/lib/compatibility/coupleReport/text/habits'
import { GETS, KEEPS } from '@/lib/compatibility/coupleReport/text/pull'

const scenes = Object.values(ARGUE_SCENES).flat()
const exchanges = scenes.flatMap(({ quick, slow }) => [quick, slow])
const twice = (lines: string[]) => lines.filter((line, i) => lines.indexOf(line) !== i)

describe('how two people argue', () => {
  it('has two scenes or more a sign that fit whoever is ahead elsewhere in the report', () => {
    for (const [sign, rows] of Object.entries(ARGUE_SCENES)) {
      const neutral = rows.filter(({ ahead, careless }) => !ahead && !careless)
      expect(neutral.length, sign).toBeGreaterThanOrEqual(2)
    }
  })

  it('has something at home for every sign, for two who live together', () => {
    for (const [sign, rows] of Object.entries(ARGUE_SCENES)) {
      expect(rows.filter(({ home }) => home).length, sign).toBeGreaterThanOrEqual(1)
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
    const said = [...scenes.map(({ says }) => says), ...exchanges.map(({ back }) => back)]
    const heard = exchanges.flatMap(({ hears, heard }) => [hears, heard])
    const ends = scenes.flatMap(({ end }) => end)
    expect(scenes.length).toBeGreaterThanOrEqual(48)
    for (const language of [0, 1] as const) {
      expect(twice([...said, ...heard].map((row) => row[language]))).toEqual([])
      expect(twice(scenes.map(({ when }) => when[language]))).toEqual([])
      expect(twice(ends.map((row) => row[language]))).toEqual([])
    }
  })

  it('lets the one it hurt say what it was about, and never take the blame for it', () => {
    for (const { end } of scenes) {
      const [[en, ko]] = end
      expect(en).not.toMatch(/sorry|my fault|touchy|overreact|maybe I got it wrong|it can wait/i)
      expect(ko).not.toMatch(/미안|내 잘못|예민|내가 잘못/)
    }
  })

  it('ends with one sentence from each, about oneself and never a reproach', () => {
    for (const [en] of scenes.flatMap(({ end }) => end)) {
      expect(en).not.toMatch(/\byou (always|never)\b/i)
    }
  })
})

describe('what wins somebody over and what keeps somebody', () => {
  const lines = [
    ...Object.values(GETS).flat(),
    ...Object.values(KEEPS).flatMap(({ scenes: rows }) => [...rows]),
  ].map(({ line }) => line)

  /** "Company that asks nothing." is a riddle. "Sit down next to Eli" says what to do. */
  it('says in one plain sentence what to do', () => {
    const DO =
      /^(Ask|Be|Book|Brag|Bring|Call|Change|Check|Cook|Count|Cry|Don’t|Drive|Finish|Fix|Get|Give|Go|Have|Keep|Laugh|Make|Never say|Notice|Offer|Order|Pause|Put|Read|Save|Say|See|Send|Sit|Spend|Split|Stay|Stop|Take|Tell|Text|Try|Turn|Walk|Watch)\b/
    for (const [en, ko] of lines) {
      expect(en).toMatch(DO)
      expect(en).toMatch(/[.”]$/)
      expect(ko).toMatch(/때\.$/)
    }
  })

  it('never says it twice', () => {
    for (const language of [0, 1] as const) {
      expect(twice(lines.map((row) => row[language]))).toEqual([])
    }
  })
})

describe('what a crush can hear wrong', () => {
  it('has two sentences a sign, each with its own words', () => {
    const rows = Object.values(MISREAD).flat()
    expect(rows).toHaveLength(24)
    for (const language of [0, 1] as const) {
      expect(
        twice(
          rows.flatMap(({ says, quick, slow }) => [says[language], quick[language], slow[language]])
        )
      ).toEqual([])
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
    expect(JSON.stringify([HABITS, PHONES, ARGUE_SCENES])).not.toMatch(
      /[Ss]ome days|[Oo]ther days|어떤 날은/
    )
  })
})
