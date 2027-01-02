// Which value is served on a day. After the Lunar New Year, and while the report is not on sale, nothing leads to 2027.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CARD_NAME } from '@/lib/sales/cards'
import {
  exampleServed,
  goalServed,
  servedOnPages,
  servedValue,
  standsAt,
  triedEverything,
  valuesToOffer,
} from '@/lib/sales/levers'
import {
  FIRST_VALUES,
  PLACES,
  REST_DAYS,
  START_VALUES,
  VALUES_AT,
  YEAR_POSTS_UNTIL,
  type Place,
  type ValueId,
} from '@/lib/sales/types'

const BEFORE = '2027-02-06'
const AFTER = '2027-02-07'
const valuesOf = (place: Place) => VALUES_AT[place] as readonly ValueId[]

describe('the table of values', () => {
  it('every place has a first value, a start value, a rest and names', () => {
    for (const place of PLACES) {
      expect(valuesOf(place)[0], place).toBe(FIRST_VALUES[place])
      expect(valuesOf(place), place).toContain(START_VALUES[place])
      expect(REST_DAYS[place], place).toBeGreaterThanOrEqual(7)
      for (const value of valuesOf(place)) {
        expect(CARD_NAME[value], value).toMatch(/[가-힣]/)
        expect(standsAt(place, value)).toBe(true)
      }
    }
  })

  it('no value stands at two places, so a name alone says where it belongs', () => {
    const all = PLACES.flatMap((place) => [...valuesOf(place)])
    expect(new Set(all).size).toBe(all.length)
  })

  it('the first values are what was live before the sales AI', () => {
    expect(FIRST_VALUES).toEqual({
      calendar: 'calendar_today',
      couple: 'couple_today',
      daily: 'daily_today',
      post_goal: 'goal_own',
      post_example: 'ex_none',
      year_top: 'year_none',
    })
  })

  it('the last day of 2027 posts is the day the comics change their page, too', () => {
    const source = (file: string) =>
      readFileSync(path.resolve(__dirname, '../../../src', file), 'utf8')
    expect(source('lib/social/selfLinkReply.ts')).toContain(`= '${YEAR_POSTS_UNTIL}'`)
    expect(source('lib/social/toon/writer/bible.ts')).toContain(`= '${YEAR_POSTS_UNTIL}'`)
  })
})

describe('what is served', () => {
  it('posts lead to 2027 until 6 February and only while it is on sale', () => {
    expect(goalServed('goal_year', BEFORE, true)).toBe('goal_year')
    expect(goalServed('goal_year', AFTER, true)).toBe('goal_calendar')
    expect(goalServed('goal_year', BEFORE, false)).toBe('goal_calendar')
    expect(goalServed('goal_own', AFTER, false)).toBe('goal_own')
    expect(exampleServed('ex_year', BEFORE, true)).toBe('ex_year')
    expect(exampleServed('ex_year', AFTER, true)).toBe('ex_calendar')
    expect(exampleServed('ex_year', BEFORE, false)).toBe('ex_calendar')
    expect(exampleServed('ex_none', AFTER, false)).toBe('ex_none')
  })

  it('no page shows an offer that is not on sale', () => {
    const all = { ...START_VALUES, couple: 'couple_year', daily: 'daily_ask' } as const
    expect(servedOnPages(all, true)).toEqual({
      calendar: 'calendar_year',
      couple: 'couple_year',
      daily: 'daily_ask',
      year_top: 'year_price',
    })
    expect(servedOnPages(all, false)).toEqual({
      calendar: 'calendar_today',
      couple: 'couple_today',
      daily: 'daily_ask',
      year_top: 'year_none',
    })
  })

  it('whatever was kept, nothing about 2027 is served when it is closed', () => {
    for (const place of PLACES)
      for (const value of valuesOf(place)) {
        const served = servedValue(place, value, BEFORE, false)
        expect(valuesOf(place)).toContain(served)
        expect([
          'goal_year',
          'ex_year',
          'year_price',
          'year_inside',
          'calendar_year',
          'couple_year',
          'daily_year',
        ]).not.toContain(served)
      }
  })
})

describe('what may be offered', () => {
  it('only what is served as itself and differs from what stands there', () => {
    expect(valuesToOffer('post_goal', 'goal_own', BEFORE, true)).toEqual([
      'goal_year',
      'goal_calendar',
    ])
    expect(valuesToOffer('post_goal', 'goal_own', AFTER, true)).toEqual(['goal_calendar'])
    expect(valuesToOffer('post_goal', 'goal_year', AFTER, true)).toEqual(['goal_own'])
    expect(valuesToOffer('year_top', 'year_price', BEFORE, true)).toEqual(['year_none'])
    expect(valuesToOffer('year_top', 'year_none', BEFORE, false)).toEqual([])
  })

  it('a card place is used up when every written card stood there', () => {
    const tried = (place: Place, ...values: ValueId[]) =>
      triedEverything(place, values[0] ?? FIRST_VALUES[place], new Set(values), BEFORE, true)
    expect(tried('calendar')).toBe(false)
    expect(tried('calendar', 'calendar_year')).toBe(false)
    expect(tried('calendar', 'calendar_year', 'calendar_ask')).toBe(true)
    expect(triedEverything('calendar', 'calendar_ask', new Set(), BEFORE, false)).toBe(true)
    // The other places have rules instead of texts.
    expect(tried('year_top', 'year_price')).toBe(false)
  })
})
