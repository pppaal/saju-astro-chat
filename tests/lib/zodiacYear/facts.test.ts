/**
 * The dates of the yearly animal pages against days that were written down elsewhere:
 * - the lunar new years as every printed calendar lists them,
 * - a Chinese calendar package and an astronomy package (both only for tests),
 * - the picks for 2027 as they were checked by hand before the pages were written.
 */
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { computeZodiacCompat } from '@/lib/compatibility/zodiacCompat'
import { computeZodiacDailyForDate, ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import { checkAnimal } from '@/lib/zodiacYear/checkAnimal'
import {
  addDays,
  animalYearFacts,
  animalYearLinks,
  hubFacts,
  yearBorders,
} from '@/lib/zodiacYear/facts'
import { YEAR_ANIMALS, type YearAnimal } from '@/lib/zodiacYear/types'

const require = createRequire(import.meta.url)
const { Lunar } = require('lunar-javascript')
const { SearchMoonPhase, SearchSunLongitude } = require('astronomy-engine')

const NEW_YEARS = `
1936-01-24 1937-02-11 1938-01-31 1939-02-19 1940-02-08 1941-01-27 1942-02-15 1943-02-05 1944-01-25 1945-02-13
1946-02-02 1947-01-22 1948-02-10 1949-01-29 1950-02-17 1951-02-06 1952-01-27 1953-02-14 1954-02-03 1955-01-24
1956-02-12 1957-01-31 1958-02-18 1959-02-08 1960-01-28 1961-02-15 1962-02-05 1963-01-25 1964-02-13 1965-02-02
1966-01-21 1967-02-09 1968-01-30 1969-02-17 1970-02-06 1971-01-27 1972-02-15 1973-02-03 1974-01-23 1975-02-11
1976-01-31 1977-02-18 1978-02-07 1979-01-28 1980-02-16 1981-02-05 1982-01-25 1983-02-13 1984-02-02 1985-02-20
1986-02-09 1987-01-29 1988-02-17 1989-02-06 1990-01-27 1991-02-15 1992-02-04 1993-01-23 1994-02-10 1995-01-31
1996-02-19 1997-02-07 1998-01-28 1999-02-16 2000-02-05 2001-01-24 2002-02-12 2003-02-01 2004-01-22 2005-02-09
2006-01-29 2007-02-18 2008-02-07 2009-01-26 2010-02-14 2011-02-03 2012-01-23 2013-02-10 2014-01-31 2015-02-19
2016-02-08 2017-01-28 2018-02-16 2019-02-05 2020-01-25 2021-02-12 2022-02-01 2023-01-22 2024-02-10 2025-01-29
2026-02-17 2027-02-06 2028-01-26`
  .trim()
  .split(/\s+/)

/** Relation, grades of the twelve months, three days to use, one to go easy, first samjae year, border birthday. */
const FOR_2027: Record<YearAnimal, string> = {
  rat: 'hai 325312522335 | 2027-04-11 2027-08-14 2028-01-08 | 2027-06-08 | 2034 | 1996-02-10 pig pig rat',
  ox: 'chung 222521352353 | 2027-05-09 2027-09-18 2027-12-11 | 2027-07-15 | 2031 | 1997-02-07 ox rat ox',
  tiger:
    'geuk-out 333253125243 | 2027-06-12 2027-10-10 2028-01-02 | 2027-08-09 | 2028 | 1986-02-08 ox ox tiger',
  rabbit:
    'samhap 332325215523 | 2027-07-18 2027-10-10 2027-11-27 | 2027-09-27 | 2025 | 1999-02-10 tiger tiger rabbit',
  dragon:
    'bihwa 223443551352 | 2027-08-21 2027-09-18 2027-12-11 | 2027-10-10 | 2034 | 1988-02-17 dragon rabbit dragon',
  snake:
    'seng-out 243333253125 | 2027-03-07 2027-09-19 2028-01-29 | 2027-11-16 | 2031 | 1989-02-05 dragon dragon snake',
  horse:
    'yukhap 523335335212 | 2027-02-21 2027-07-10 2027-10-10 | 2027-12-11 | 2028 | 2002-02-08 snake snake horse',
  goat: 'same 253453332521 | 2027-03-13 2027-06-13 2027-11-20 | 2028-01-29 | 2025 | 1991-02-10 horse horse goat',
  monkey:
    'seng-in 135224334254 | 2027-05-01 2027-07-24 2027-12-11 | 2027-02-04 | 2034 | 1992-01-20 goat goat goat',
  rooster:
    'seng-in 315524332325 | 2027-05-01 2027-05-22 2028-01-08 | 2027-03-13 | 2031 | 1993-01-28 rooster rooster monkey',
  dog: 'xing 551452323332 | 2027-02-20 2027-03-13 2027-06-20 | 2027-04-07 | 2028 | 1994-02-06 rooster rooster dog',
  pig: 'samhap 252135242332 | 2027-03-13 2027-07-11 2027-09-25 | 2027-05-14 | 2025 | 1995-02-01 pig pig dog',
}

/** New York start of each month, and the animal it belongs to. */
const MONTHS_2027 = [
  '2027-02-03 20:46 tiger',
  '2027-03-05 14:39 rabbit',
  '2027-04-04 20:17 dragon',
  '2027-05-05 13:25 snake',
  '2027-06-05 17:26 horse',
  '2027-07-07 03:37 goat',
  '2027-08-07 13:27 monkey',
  '2027-09-07 16:28 rooster',
  '2027-10-08 08:17 dog',
  '2027-11-07 10:38 pig',
  '2027-12-07 03:38 rat',
  '2028-01-05 14:55 ox',
]

const iso = (year: number, month: number, day: number) =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

function chinaByPackage(year: number): string {
  const solar = Lunar.fromYmd(year, 1, 1).getSolar()
  return iso(solar.getYear(), solar.getMonth(), solar.getDay())
}

const all = YEAR_ANIMALS.map((animal) => animalYearFacts(animal, 2027))

describe('when the years start', () => {
  const hub = hubFacts(2027)

  it('the Year of the Goat starts on three days, and it is still February 3 in all 50 states', () => {
    const { startsSaju, endsSaju, china, korea } = hub.year
    expect(startsSaju.newYork).toEqual({ day: '2027-02-03', time: '20:46' })
    expect(startsSaju.chicago).toEqual({ day: '2027-02-03', time: '19:46' })
    expect(startsSaju.denver).toEqual({ day: '2027-02-03', time: '18:46' })
    expect(startsSaju.losAngeles).toEqual({ day: '2027-02-03', time: '17:46' })
    expect(startsSaju.honolulu).toEqual({ day: '2027-02-03', time: '15:46' })
    expect(startsSaju.beijing).toEqual({ day: '2027-02-04', time: '09:46' })
    expect(startsSaju.seoul).toEqual({ day: '2027-02-04', time: '10:46' })
    expect(endsSaju.newYork).toEqual({ day: '2028-02-04', time: '02:31' })
    expect(china).toEqual({ first: '2027-02-06', last: '2028-01-25' })
    expect(korea).toEqual({ first: '2027-02-07', last: '2028-01-26' })
  })

  it('one new moon is two calendar days', () => {
    expect(hub.newMoon.beijing).toEqual({ day: '2027-02-06', time: '23:56' })
    expect(hub.newMoon.seoul).toEqual({ day: '2027-02-07', time: '00:56' })
    const real = SearchMoonPhase(0, new Date('2027-01-25T00:00:00Z'), 20).date as Date
    expect(Math.abs(real.getTime() - Date.parse('2027-02-06T15:56:30Z'))).toBeLessThan(60_000)
  })

  it('the first day of every lunar year is the printed one', () => {
    const borders = yearBorders(2028, 1936)
    expect(borders.map(({ year, china }) => `${year}-${china}`)).toEqual(NEW_YEARS)
  })

  it('China’s days agree with a Chinese calendar package for every year the pages can reach', () => {
    for (const { year, china } of yearBorders(2049, 1901))
      expect(`${year}-${china}`).toBe(chinaByPackage(year))
  })

  it('names the eight years in which Korea starts a day later', () => {
    expect(hub.splitYears.map(({ year }) => year)).toEqual([
      1944, 1954, 1958, 1966, 1988, 1997, 2027, 2028,
    ])
    for (const { china, korea } of hub.splitYears) expect(korea).toBe(addDays(china, 1))
  })

  it('Ipchun is the moment the sun reaches 315 degrees', () => {
    for (const { birthYears } of all)
      for (const { year, saju } of birthYears) {
        const real = SearchSunLongitude(315, new Date(Date.UTC(year, 1, 1)), 10).date as Date
        expect(Math.abs(real.getTime() - Date.parse(saju.from.utc)), `${year}`).toBeLessThan(90_000)
      }
  })
})

describe('what 2027 is for each animal', () => {
  it.each(YEAR_ANIMALS)(
    '%s: the relation, the months and the days are the checked ones',
    (animal) => {
      const { meeting, months, daysToUse, dayToGoEasy, samjae, border } = animalYearFacts(
        animal,
        2027
      )
      const summary = [
        `${meeting.relation} ${months.map(({ grade }) => grade).join('')}`,
        daysToUse.map(({ day }) => day).join(' '),
        dayToGoEasy.day,
        samjae.years[0],
        [border.day, border.china, border.korea, border.saju].join(' '),
      ].join(' | ')
      expect(summary).toBe(FOR_2027[animal])
    }
  )

  it('the twelve months start at their minute and follow each other without a gap', () => {
    const { months, year } = all[0]
    expect(
      months.map(({ starts, monthAnimal }) =>
        [starts.newYork.day, starts.newYork.time, monthAnimal].join(' ')
      )
    ).toEqual(MONTHS_2027)
    months.slice(1).forEach(({ starts }, i) => {
      expect(addDays(months[i].through, 1)).toBe(starts.newYork.day)
    })
    expect(addDays(months[11].through, 1)).toBe(year.endsSaju.newYork.day)
  })

  it('every picked day has the same grade on the daily page of the animal, and none is September 11', () => {
    all.forEach(({ daysToUse, dayToGoEasy }, i) => {
      for (const { day, grade } of [...daysToUse, dayToGoEasy]) {
        const [y, m, d] = day.split('-').map(Number)
        expect(computeZodiacDailyForDate(ZODIAC_ANIMALS[i], { y, m, d }).grade).toBe(grade)
        expect(day).not.toMatch(/09-11$/)
      }
      expect(daysToUse.map(({ grade }) => grade)).toEqual([5, 5, 5])
      expect(dayToGoEasy).toMatchObject({ grade: 1, holiday: null })
    })
  })

  it('nobody is told to go easy on a holiday, in the US or in Korea', () => {
    // Chuseok 2027 is Wednesday, September 15, and that is the first Rooster day of the Rabbit’s month to go easy.
    const inKorea = ['2027-02-07', '2027-09-15', '2028-01-27'].flatMap((feast) =>
      [-1, 0, 1].map((shift) => addDays(feast, shift))
    )
    const inTheUs =
      '2027-02-06 2027-02-14 2027-02-15 2027-03-28 2027-05-09 2027-05-31 2027-06-19 2027-06-20 2027-07-04 2027-09-06 ' +
      '2027-10-11 2027-10-31 2027-11-11 2027-11-25 2027-12-24 2027-12-25 2027-12-31 2028-01-01 2028-01-17 2028-01-26'
    const holidays = [...inKorea, ...inTheUs.split(' ')]
    expect(all.filter(({ dayToGoEasy }) => holidays.includes(dayToGoEasy.day))).toEqual([])
  })

  it('that stays so in the years after', () => {
    for (let year = 2028; year <= 2048; year++) {
      const feasts = [
        ...[year, year + 1].map((one) => Lunar.fromYmd(one, 1, 1)),
        Lunar.fromYmd(year, 8, 15),
      ].map((day) => {
        const solar = day.getSolar()
        return iso(solar.getYear(), solar.getMonth(), solar.getDay())
      })
      for (const animal of YEAR_ANIMALS)
        expect(feasts, `${animal} ${year}`).not.toContain(
          animalYearFacts(animal, year).dayToGoEasy.day
        )
    }
  })

  it('names the holidays that fall on a picked day', () => {
    const holidays = all.flatMap(({ animal, daysToUse }) =>
      daysToUse.flatMap(({ day, holiday }) => (holiday ? `${animal} ${day} ${holiday.en}` : []))
    )
    expect(holidays).toEqual(['ox 2027-05-09 Mother’s Day', 'dog 2027-06-20 Father’s Day'])
  })

  it('Rabbit, Goat and Pig are in their last samjae year, nobody else is in one', () => {
    const inIt = all.filter(({ samjae }) => samjae.stage)
    expect(inIt.map(({ animal, samjae }) => `${animal} ${samjae.stage}`)).toEqual([
      'rabbit leaves',
      'goat leaves',
      'pig leaves',
    ])
  })

  it('the trio is completed by the month of its third animal', () => {
    const trios = all.flatMap(({ animal, meeting, months }) =>
      meeting.trio
        ? `${animal} ${meeting.trio.third} ${months[meeting.trio.month].starts.newYork.day}`
        : []
    )
    expect(trios).toEqual(['rabbit pig 2027-11-07', 'pig rabbit 2027-03-05'])
  })
})

describe('birth years', () => {
  it('every year from 1936 to 2027 belongs to one animal', () => {
    const years = all.flatMap(({ birthYears }) => birthYears.map(({ year }) => year))
    expect(years.sort()).toEqual(Array.from({ length: 92 }, (_, i) => 1936 + i))
  })

  it('"same" is only the very same yin fire: 1967, 1997, 2007, never 1966, 1986 or 1996', () => {
    const meeting = (year: number) =>
      all.flatMap(({ birthYears }) => birthYears).find((born) => born.year === year)?.stemMeeting
    for (const year of [1937, 1947, 1957, 1967, 1977, 1987, 1997, 2007, 2017, 2027])
      expect(meeting(year), `${year}`).toBe('same')
    for (const year of [1936, 1946, 1956, 1966, 1976, 1986, 1996, 2006, 2016, 2026])
      expect(meeting(year), `${year}`).toBe('same-element')
    expect([1972, 2012].map(meeting)).toEqual(['pairs', 'pairs'])
    expect([1963, 2003].map(meeting)).toEqual(['across', 'across'])
  })

  it('the hub’s ten digits say the same as the birth years', () => {
    const { digits } = hubFacts(2027)
    for (const { birthYears } of all)
      for (const { year, element, polarity, stemMeeting } of birthYears)
        expect(digits[year % 10]).toEqual({ digit: year % 10, element, polarity, stemMeeting })
  })

  it('days between the two new years are days on which the birthday check gives two answers', () => {
    const borders = yearBorders(2028)
    for (const { birthYears } of all)
      for (const { year, between } of birthYears) {
        if (!between) continue
        for (const day of [between.days.first, between.days.last]) {
          const check = checkAnimal({ year, monthDay: day.slice(5) }, borders)!
          expect(check.china, day).toBe(between.byLunar)
          if (!check.hourDecides) expect(check.saju, day).toBe(between.bySaju)
        }
      }
  })
})

describe('the pair pages a page links to', () => {
  const pairs = YEAR_ANIMALS.flatMap((own) =>
    animalYearLinks(own).pairs.map(({ href, tone }) => ({ own, tone, slug: href.split('/')[3] }))
  )

  it('four per animal; the two stubborn partners are the Tiger and the Pig, the Snake and the Monkey', () => {
    expect(pairs).toHaveLength(48)
    const stubborn = pairs.filter(({ tone }) => tone === 'stubborn-partner')
    expect(stubborn.map(({ own, slug }) => `${own} ${slug}`)).toEqual([
      'tiger tiger-pig',
      'snake snake-monkey',
      'monkey snake-monkey',
      'pig tiger-pig',
    ])
  })

  it.each(pairs)(
    '$own $slug: "$tone" and the score behind the link say the same',
    ({ tone, slug }) => {
      const [a, b] = slug
        .split('-')
        .map((word) => ZODIAC_ANIMALS.find((animal) => animal.slug === word)!)
      const { score } = computeZodiacCompat(a, b)
      if (tone === 'partner' || tone === 'trio') expect(score).toBeGreaterThanOrEqual(88)
      else expect(score).toBeLessThan(50)
    }
  )
})
