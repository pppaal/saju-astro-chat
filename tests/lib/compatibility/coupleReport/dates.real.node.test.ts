/**
 * Days and months for two. The marks must be the ones each of the two finds on /calendar, so they are
 * compared with the months that page really loads.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
/** Nothing saved, nothing kept: the calendar page works every month out again. */
vi.mock('@/lib/db/prisma', () => {
  const empty = { findUnique: async () => null, upsert: async () => null }
  return { prisma: { natalContextCache: empty, calendarBuildCache: empty }, Prisma: {} }
})

import { monthWindows } from '@/lib/calendar-engine/periodPillars'
import { loadPlainMonth, natalLoader } from '@/app/calendar/plainMonthServer'
import { markDays, monthsBetween } from '@/lib/compatibility/coupleReport/dates/dayMarks'
import { daysLabel } from '@/lib/compatibility/coupleReport/dates/labels'
import {
  pickEasyDay,
  pickGoodDays,
  weekdayOf,
  type DaysOf,
} from '@/lib/compatibility/coupleReport/dates/pickDays'
import { luckOf } from '@/lib/compatibility/coupleReport/dates/luck'
import { pickMonths } from '@/lib/compatibility/coupleReport/dates/pickMonths'
import {
  readPerson,
  rubsBirthday,
  type PersonFacts,
} from '@/lib/compatibility/coupleReport/facts/person'
import type { CouplePersonInput } from '@/lib/compatibility/coupleReport/types'
import { readCouple } from '@/lib/compatibility/coupleReport/write/couple'
import { markForBoth, todayIn, writeDates } from '@/lib/compatibility/coupleReport/write/dates'
import { describeRealEphemeris } from '../../../helpers/realEphemeris'
import { madeUpMarks } from './marks'
import { DANA, dice, inputOf, MAYA, NOW, OPTIONS, person, randomPair, SAMPLES } from './people'

const read = (input: CouplePersonInput) => readPerson(input, OPTIONS)

/** The marks of one month on /calendar, for a visitor in New York. */
async function onTheCalendar(who: PersonFacts, ym: string, gender: 'female' | 'male') {
  const birth = {
    birthDate: who.birthDate,
    birthTime: who.birthTime ?? '12:00',
    gender,
    latitude: who.latitude,
    longitude: who.longitude,
    timeZone: who.zone,
    ...(!who.timeKnown && { birthTimeUnknown: true }),
    ...(!who.placeKnown && { birthCityUnknown: true }),
  }
  const { days } = await loadPlainMonth({
    birth,
    natal: natalLoader(birth, NOW),
    ym,
    locale: 'en',
    timeUnknown: !who.timeKnown,
    now: NOW,
    cacheTag: null,
    dayZone: OPTIONS.timeZone,
  })
  return new Map(days.map(({ iso, k }) => [iso, k]))
}

describeRealEphemeris('the marks of a day', () => {
  it.each([
    ['with a birth time', MAYA, '2027-01'],
    ['without a birth time', DANA, '2027-02'],
  ])(
    'are what the calendar page shows %s, for a woman and for a man',
    async (_what, input, ym) => {
      const who = read(input)
      const [from, to] = [`${ym}-01`, `${ym}-28`]
      const ours = await markDays(who, { from, to, ...OPTIONS })
      const pages = [await onTheCalendar(who, ym, 'female'), await onTheCalendar(who, ym, 'male')]
      expect(ours.size).toBe(28)
      const seen = { good: 0, usable: 0, slow: 0 }
      for (const [date, { good, usable, easy }] of ours) {
        const marks = pages.map((page) => page.get(date)!)
        const all = (...kinds: string[]) => marks.every((mark) => kinds.includes(mark))
        expect({ date, good, usable, easy }).toEqual({
          date,
          good: all('good', 'best'),
          usable: all('good', 'best', 'ordinary'),
          easy: all('easy'),
        })
        seen.good += Number(good)
        seen.usable += Number(usable)
        seen.slow += Number(easy)
      }
      expect(Math.min(...Object.values(seen))).toBeGreaterThan(0)
    },
    180_000
  )
})

describeRealEphemeris('working out the marks', () => {
  it('lets everybody else on the server through again and again', async () => {
    let turns = 0
    const others = setInterval(() => (turns += 1), 1)
    await markDays(read(MAYA), { from: '2027-03-05', to: '2027-05-05', ...OPTIONS })
    clearInterval(others)
    // Two breaths a month. In one piece this would stay at nought until the end.
    expect(turns).toBeGreaterThanOrEqual(4)
  }, 180_000)
})

const marks = (next: () => number): DaysOf => madeUpMarks(next, '2026-12-24', '2027-02-17')
const gap = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000

describeRealEphemeris('the days we name', () => {
  it('are good or ordinary for both, apart from each other, in order, three at most', () => {
    const next = dice(1)
    for (let i = 0; i < 500; i++) {
      const [a, b] = [marks(next), marks(next)]
      const picked = pickGoodDays(a, b)
      expect(picked.length).toBeLessThanOrEqual(3)
      picked.forEach(({ date, goodForBoth }, at) => {
        expect(a.get(date)!.usable && b.get(date)!.usable).toBe(true)
        expect(goodForBoth).toBe(a.get(date)!.good && b.get(date)!.good)
        if (at) expect(gap(picked[at - 1].date, date)).toBeGreaterThanOrEqual(3)
      })
      if (picked.length === 3) {
        expect(new Set(picked.map(({ date }) => weekdayOf(date))).size).toBeGreaterThan(1)
      }
      // An ordinary day is only named when there are not two better ones, and then two are enough.
      const best = picked.filter((day) => day.goodForBoth).length
      expect(best === picked.length || (best < 2 && picked.length === 2)).toBe(true)
    }
  })

  it('to keep light is one that both calendars mark so, on a weekend if there is one', () => {
    const next = dice(2)
    let found = 0
    for (let i = 0; i < 500; i++) {
      const [a, b] = [marks(next), marks(next)]
      const both = [...a.keys()].filter((date) => a.get(date)!.easy && b.get(date)!.easy)
      const easy = pickEasyDay(a, b)
      expect(easy !== null).toBe(both.length > 0)
      if (!easy) continue
      found += 1
      expect(both).toContain(easy)
      const free = (date: string) => [5, 6, 0].includes(weekdayOf(date))
      expect(free(easy)).toBe(both.some(free))
      // Without a reason for both of the two there is no such day in the list.
      expect(pickEasyDay(a, b, { allowed: () => false })).toBeNull()
    }
    expect(found).toBeGreaterThan(50)
  })

  it('start with the visitor’s own tomorrow', () => {
    const late = new Date('2026-12-24T03:30:00Z')
    expect(todayIn({ now: late, timeZone: 'America/New_York' })).toBe('2026-12-23')
    expect(todayIn({ now: late, timeZone: 'Asia/Seoul' })).toBe('2026-12-24')
    expect(monthsBetween('2026-12-24', '2027-02-17')).toEqual(['2026-12', '2027-01', '2027-02'])
  })
})

describeRealEphemeris('the months we name', () => {
  const [maya, ethan] = SAMPLES.dating.people.map(read)
  const pick = (today: string, timeZone = OPTIONS.timeZone) =>
    pickMonths(maya, ethan, { today, timeZone })

  it('belong to next year from October on, before that to the rest of this year', () => {
    expect(pick('2026-12-23')).toMatchObject({ year: 2027, rest: false })
    expect(pick('2026-10-01')).toMatchObject({ year: 2027, rest: false })
    expect(pick('2027-03-10')).toMatchObject({ year: 2027, rest: true })
    expect(pick('2027-03-10').best!.from > '2027-03-10').toBe(true)
  })

  it('begin on the day the season turns where the visitor is', () => {
    expect(pick('2026-12-23').best).toMatchObject({ from: '2027-06-05', to: '2027-07-06' })
    expect(pick('2026-12-23', 'Asia/Seoul').best).toMatchObject({ from: '2027-06-06' })
  })

  it('are the highest sum among those that rub neither birthday, and say when two are equal', () => {
    let [easy, equal] = [0, 0]
    for (let i = 0; i < 200; i++) {
      const people = randomPair(i).map(read)
      const options = { today: '2026-12-23', timeZone: OPTIONS.timeZone }
      const { best, only, tied } = pickMonths(people[0], people[1], options)
      /** The page says we add up, so it is added up here once more. */
      const all = monthWindows({ start: '2027-01-01', end: '2027-12-31' }, options.timeZone)
        .filter(({ startDate }) => startDate.startsWith('2027-'))
        .map((month) => {
          const luck = people.map((person) => luckOf(person, month))
          return {
            from: month.startDate,
            sum: luck[0].points + luck[1].points,
            kind:
              luck.every(({ tone }) => tone !== 'pressing') &&
              people.every((person) => !rubsBirthday(person, month.branch)),
          }
        })
      const sumOf = (from: string) => all.find((month) => month.from === from)!.sum
      const kind = all.filter((month) => month.kind).map(({ sum }) => sum)
      expect(best === null).toBe(kind.length === 0)
      expect(only).toBe(kind.length === 1)
      if (best) expect(sumOf(best.from)).toBe(Math.max(...kind))
      if (tied) expect(kind.filter((sum) => sum === Math.max(...kind)).length).toBeGreaterThan(1)
      easy += Number(best !== null)
      equal += Number(tied)
    }
    expect(easy).toBeGreaterThan(100)
    expect(equal).toBeGreaterThan(0)
    expect(equal).toBeLessThan(easy / 2)
  })

  it('say which of their days both calendars mark "take it easy"', async () => {
    const grace = person('Grace', '1986-11-19', '11:30')
    const tom = person('Tom', '1985-02-26', '03:10')
    /** One month in the next eight weeks, and one that lies months away. */
    const pairs = [[grace, tom] as const, SAMPLES.dating.people]
    let far = 0
    for (const people of pairs) {
      const couple = readCouple(inputOf('married', people), OPTIONS)
      const marked = await markForBoth(couple, OPTIONS)
      const { months } = writeDates(couple, marked)
      const { from, to, text } = months!.items[0]
      far += from > marked.to ? 1 : 0
      const [a, b] = await Promise.all(
        couple.people.map((one) => markDays(one, { from, to, ...OPTIONS }))
      )
      const easy = [...a.keys()].filter((date) => a.get(date)!.easy && b.get(date)!.easy)
      expect(marked.easyInMonth).toEqual(easy)
      const said = /But take it easy on (.+)\.$/.exec(text.en)?.[1] ?? ''
      expect(said.match(/\d+/g)?.map(Number) ?? []).toEqual(
        easy.map((date) => Number(date.slice(8)))
      )
    }
    expect(far).toBe(1)
    expect(daysLabel(['2027-01-13', '2027-01-14', '2027-01-31', '2027-02-02'])).toEqual({
      en: 'January 13, 14 and 31 and February 2',
      ko: '1월 13일, 14일, 31일, 2월 2일',
    })
  }, 180_000)

  it('never need a clock of their own', () => {
    const twins = [person('A', '1990-02-04'), person('B', '1990-02-04')].map(read)
    const one = pickMonths(twins[0], twins[1], { today: '2026-12-23', timeZone: 'UTC' })
    const again = pickMonths(twins[1], twins[0], { today: '2026-12-23', timeZone: 'UTC' })
    expect(again.best?.from).toBe(one.best?.from)
  })
})
