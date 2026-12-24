/** The tables of the argument, without a sky: is there always something to say, and never twice? */
import { describe, expect, it } from 'vitest'
import { TEMPER } from '@/lib/compatibility/coupleReport/text/argue'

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
    expect(said).toHaveLength(36)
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
