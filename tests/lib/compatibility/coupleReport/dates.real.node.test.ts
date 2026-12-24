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

import { loadPlainMonth, natalLoader } from '@/app/calendar/plainMonthServer'
import {
  markDays,
  monthsBetween,
  type DayFor,
} from '@/lib/compatibility/coupleReport/dates/dayMarks'
import {
  pickEasyDays,
  pickGoodDays,
  weekdayOf,
  type DaysOf,
} from '@/lib/compatibility/coupleReport/dates/pickDays'
import { pickMonths } from '@/lib/compatibility/coupleReport/dates/pickMonths'
import { readPerson, type PersonFacts } from '@/lib/compatibility/coupleReport/facts/person'
import type { CouplePersonInput } from '@/lib/compatibility/coupleReport/types'
import { todayIn } from '@/lib/compatibility/coupleReport/write/dates'
import { describeRealEphemeris } from '../../../helpers/realEphemeris'
import { DANA, dice, MAYA, NOW, OPTIONS, person, randomPair, SAMPLES } from './people'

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
      const seen = { good: 0, usable: 0, uneasy: 0 }
      for (const [date, { good, usable, uneasy }] of ours) {
        const marks = pages.map((page) => page.get(date)!)
        const all = (...kinds: string[]) => marks.every((mark) => kinds.includes(mark))
        expect({ date, good, usable, uneasy }).toEqual({
          date,
          good: all('good', 'best'),
          usable: all('good', 'best', 'ordinary'),
          uneasy: all('mixed', 'easy'),
        })
        seen.good += Number(good)
        seen.usable += Number(usable)
        seen.uneasy += Number(uneasy)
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

/** Made-up marks for eight weeks. */
function marks(next: () => number): DaysOf {
  const days = new Map<string, DayFor>()
  for (let i = 1; i <= 56; i++) {
    const date = new Date(NOW.getTime() + i * 86_400_000).toISOString().slice(0, 10)
    const kind = Math.floor(next() * 4)
    const mark = { good: kind === 0, usable: kind < 2, uneasy: kind === 3 }
    days.set(date, { ...mark, score: Math.round(next() * 100) })
  }
  return days
}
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
      // An ordinary day is only named when there are not two better ones.
      const best = picked.filter((day) => day.goodForBoth).length
      expect(best === picked.length || best < 2).toBe(true)
    }
  })

  it('to keep light are uneasy for both, two or three in a row', () => {
    const next = dice(2)
    let found = 0
    for (let i = 0; i < 500; i++) {
      const [a, b] = [marks(next), marks(next)]
      const easy = pickEasyDays(a, b)
      const both = [...a.keys()].filter((date) => a.get(date)!.uneasy && b.get(date)!.uneasy)
      const twoInARow = both.some((date, at) => at > 0 && gap(both[at - 1], date) === 1)
      expect(easy !== null).toBe(twoInARow)
      if (!easy) continue
      found += 1
      const length = gap(easy.from, easy.to) + 1
      expect([2, 3]).toContain(length)
      expect(both.filter((date) => date >= easy.from && date <= easy.to)).toHaveLength(length)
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

  it('end on the kind one', () => {
    let slow = 0
    for (let i = 0; i < 200; i++) {
      const [a, b] = randomPair(i).map(read)
      const picked = pickMonths(a, b, { today: '2026-12-23', timeZone: OPTIONS.timeZone })
      if (picked.best) expect(picked.best.luck.map(({ tone }) => tone)).not.toContain('pressing')
      if (!picked.slow) continue
      slow += 1
      expect(picked.slow.to < picked.best!.from).toBe(true)
      expect(picked.slow.luck.map(({ tone }) => tone)).toEqual(['pressing', 'pressing'])
    }
    expect(slow).toBeGreaterThan(20)
  })

  it('never need a clock of their own', () => {
    const twins = [person('A', '1990-02-04'), person('B', '1990-02-04')].map(read)
    const one = pickMonths(twins[0], twins[1], { today: '2026-12-23', timeZone: 'UTC' })
    const again = pickMonths(twins[1], twins[0], { today: '2026-12-23', timeZone: 'UTC' })
    expect(again.best?.from).toBe(one.best?.from)
  })
})
