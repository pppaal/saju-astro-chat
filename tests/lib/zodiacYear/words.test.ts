/**
 * The hand-written half of the yearly animal pages. Words can't be proven, but what they claim can: every day and every
 * year they name has to stand in the facts, and what they say about the shape of a year has to be what the engine says.
 */
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { ANIMAL_NAMES } from '@/lib/zodiacYear/animals'
import { animalYearFacts, hubFacts, yearBorders } from '@/lib/zodiacYear/facts'
import { animalYearPage, zodiacYearHubPage } from '@/lib/zodiacYear/page'
import { YEAR_ANIMALS, type Localized, type YearAnimal } from '@/lib/zodiacYear/types'
import { WORDS } from '@/lib/zodiacYear/words'

const require = createRequire(import.meta.url)
const { Lunar } = require('lunar-javascript')

const YEAR = 2027
const EACH = YEAR_ANIMALS.map((animal) => [animal] as const)
const borders = yearBorders(YEAR + 1)
const hub = zodiacYearHubPage(YEAR)

/** Every text of an object, with the way to it. */
function textsOf(value: unknown, way = ''): [string, Localized][] {
  if (!value || typeof value !== 'object') return []
  if ('en' in value && 'ko' in value) return [[way, value as Localized]]
  return Object.entries(value).flatMap(([key, inner]) => textsOf(inner, `${way}/${key}`))
}
const textsOn = (animal: YearAnimal) => {
  const { meta, words } = animalYearPage(animal, YEAR)
  return textsOf({ ...words, title: meta.title, h1: meta.h1 })
}
const hubTexts = textsOf(hub.words)
const ALL = [...YEAR_ANIMALS.flatMap(textsOn), ...hubTexts]

const MONTHS =
  'January|February|March|April|May|June|July|August|September|October|November|December'.split('|')

/** What a text names: days as 'MM-DD', months as 'MM', years as 'YYYY'. */
function named({ en, ko }: Localized) {
  const two = (n: number | string) => String(n).padStart(2, '0')
  const inEnglish = new Set<string>()
  const months = MONTHS.join('|')
  for (const [, name, d, d2] of en.matchAll(
    new RegExp(`\\b(${months})\\b(?:\\s(\\d{1,2})\\b(?:\\s(?:or|to)\\s(\\d{1,2})\\b)?)?`, 'g')
  )) {
    const m = two(MONTHS.indexOf(name) + 1)
    if (name === 'May' && !d && /[Yy]ou may|may (start|notice|look|hear)/.test(en)) continue
    inEnglish.add(d ? `${m}-${two(d)}` : m)
    if (d2) inEnglish.add(`${m}-${two(d2)}`)
  }
  for (const [year] of en.matchAll(/\b(19|20)\d\d\b/g)) inEnglish.add(year)

  const inKorean = new Set<string>()
  for (const [, m, d, d2] of ko.matchAll(
    /(\d{1,2})월(?:\s(\d{1,2})일(?:인지\s(\d{1,2})일|이나\s(\d{1,2})일)?)?/g
  )) {
    inKorean.add(d ? `${two(m)}-${two(d)}` : two(m))
    if (d2) inKorean.add(`${two(m)}-${two(d2)}`)
  }
  for (const [, m, , d3] of ko.matchAll(/(\d{1,2})월\s(\d{1,2})일이나\s(\d{1,2})일/g))
    inKorean.add(`${two(m)}-${two(d3)}`)
  for (const [, year] of ko.matchAll(/((?:19|20)\d\d)년/g)) inKorean.add(year)
  return { inEnglish: [...inEnglish].sort(), inKorean: [...inKorean].sort() }
}

/** Every day and year that the facts of one animal know. */
function knownTo(animal: YearAnimal): Set<string> {
  const known = new Set<string>()
  const add = (...days: (string | null | undefined)[]) => {
    for (const day of days) {
      if (!day) continue
      const [y, m, d] = day.split('-')
      known.add(y).add(m).add(`${m}-${d}`)
    }
  }
  const facts = animalYearFacts(animal, YEAR)
  const { year, months, birthYears, daysToUse, dayToGoEasy, border, samjae, meeting } = facts
  add(year.startsSaju.newYork.day, year.endsSaju.newYork.day, year.china.first, year.korea.first)
  for (const { starts, through } of months) add(starts.newYork.day, through)
  for (const { day } of [...daysToUse, dayToGoEasy, border]) add(day)
  const that = borders.find((one) => one.year === Number(border.day.slice(0, 4)))!
  add(...[that.ipchun, that.china, that.korea].map((day) => `${that.year}-${day}`))
  for (const { year: born } of birthYears) known.add(String(born))
  for (const one of samjae.years) known.add(String(one))
  known.add(String(meeting.lastTime))
  return known
}

describe('days and years in the words', () => {
  /** What a story may name besides: each is proven in "stories" below. */
  const STORIES: Partial<Record<YearAnimal, string[]>> = {
    snake: ['2026'],
    horse: ['12-31', '02-05', '02-06', '2038'],
    goat: ['02-09', '01-29', '1968'],
    rooster: ['09-15'],
  }

  it.each(EACH)('%s names none that its facts don’t know', (animal) => {
    const known = knownTo(animal)
    const extra = STORIES[animal] ?? []
    const unknown = textsOn(animal).flatMap(([way, text]) =>
      named(text)
        .inEnglish.filter((one) => !known.has(one) && !extra.includes(one))
        .map((one) => `${way}: ${one}`)
    )
    expect(unknown).toEqual([])
  })

  it('are the same in both languages', () => {
    const different = ALL.filter(([way]) => !way.endsWith('/line'))
      .map(([way, text]) => ({ way, ...named(text) }))
      .filter(({ inEnglish, inKorean }) => inEnglish.join() !== inKorean.join())
    expect(different).toEqual([])
  })
})

describe('what the words say about the shape of the year', () => {
  const gradesOf = (animal: YearAnimal) =>
    animalYearFacts(animal, YEAR).months.map(({ grade }) => grade)
  /** Places in the list of months: February is 0, December 10, January 2028 is 11. */
  const [FEB, MAR, APR, MAY, JUN, JUL, AUG, SEP, OCT, NOV, DEC, JAN] = Array(12).keys()
  const best = (animal: YearAnimal) =>
    animalYearFacts(animal, YEAR).daysToUse.map(({ month }) => month)

  it.each(EACH)('%s has a sentence for its three best months and the one to go easy', (animal) => {
    const { months, daysToUse, dayToGoEasy } = animalYearFacts(animal, YEAR)
    const wanted = [...daysToUse, dayToGoEasy].map(({ month }) => months[month].monthAnimal)
    expect(Object.keys(WORDS[YEAR].animals[animal].monthNotes).sort()).toEqual(wanted.sort())
  })

  it('Rat: three doors, most months between them slower, June the slowest', () => {
    const grades = gradesOf('rat')
    expect(best('rat')).toEqual([APR, AUG, JAN])
    const between = [...grades.slice(APR + 1, AUG), ...grades.slice(AUG + 1, JAN)]
    expect(between.filter((grade) => grade < 3).length).toBeGreaterThan(between.length / 2)
    expect(grades[JUN]).toBe(1)
  })

  it('Ox: nothing pushes before May, and no other animal meets the year head-on', () => {
    expect(best('ox')).toEqual([MAY, SEP, DEC])
    expect(Math.max(...gradesOf('ox').slice(FEB, MAY))).toBeLessThan(3)
    const headOn = YEAR_ANIMALS.filter(
      (animal) => animalYearFacts(animal, YEAR).meeting.relation === 'chung'
    )
    expect(headOn).toEqual(['ox'])
  })

  it('Tiger: June and October, a dip in August, December feeds it', () => {
    const grades = gradesOf('tiger')
    expect([grades[JUN], grades[AUG], grades[OCT], grades[DEC]]).toEqual([5, 1, 5, 4])
    expect(animalYearFacts('tiger', YEAR).months[FEB].monthAnimal).toBe('tiger')
  })

  it('Rabbit: nothing above steady before July, then October and November in a row', () => {
    const grades = gradesOf('rabbit')
    expect(Math.max(...grades.slice(FEB, JUL))).toBe(3)
    expect([grades[SEP], grades[OCT], grades[NOV]]).toEqual([1, 5, 5])
    expect(animalYearFacts('rabbit', YEAR).meeting.trio).toEqual({ third: 'pig', month: NOV })
  })

  it('Dragon: two months that feed it, two that go with it, a missing step, December', () => {
    const grades = gradesOf('dragon')
    expect([grades[MAY], grades[JUN]]).toEqual([4, 4])
    expect([grades[AUG], grades[SEP], grades[OCT], grades[DEC]]).toEqual([5, 5, 1, 5])
  })

  it('Snake: level from April to July, the changes at the end', () => {
    const grades = gradesOf('snake')
    expect(grades.slice(APR, AUG)).toEqual([3, 3, 3, 3])
    expect([grades[SEP], grades[NOV], grades[JAN]]).toEqual([5, 1, 5])
  })

  it('Horse: good from the first evening, slow from November to the end', () => {
    const grades = gradesOf('horse')
    expect(best('horse')).toEqual([FEB, JUL, OCT])
    expect(Math.max(...grades.slice(NOV))).toBeLessThan(3)
  })

  it('Goat: one good month per season, May feeds it, the last two are slower', () => {
    const grades = gradesOf('goat')
    expect(best('goat')).toEqual([MAR, JUN, NOV])
    expect(grades[MAY]).toBe(4)
    expect(grades.slice(DEC)).toEqual([2, 1])
  })

  it('Monkey: lowest in February, five good months, the best run at the end', () => {
    const grades = gradesOf('monkey')
    expect(grades[FEB]).toBe(1)
    expect(grades.filter((grade) => grade > 3)).toHaveLength(5)
    expect(Math.min(grades[DEC], grades[JAN])).toBeGreaterThan(3)
  })

  it('Rooster: the hardest month next to the best, and all four days on a Saturday', () => {
    const grades = gradesOf('rooster')
    expect([grades[MAR], grades[APR], grades[MAY], grades[JAN]]).toEqual([1, 5, 5, 5])
    const { daysToUse, dayToGoEasy } = animalYearFacts('rooster', YEAR)
    expect([...daysToUse, dayToGoEasy].map(({ weekday }) => weekday)).toEqual([6, 6, 6, 6])
  })

  it('Dog: all four good months before July 7, nothing above steady after', () => {
    const grades = gradesOf('dog')
    expect(grades.map((grade, i) => (grade > 3 ? i : -1)).filter((i) => i >= 0)).toEqual([
      FEB,
      MAR,
      MAY,
      JUN,
    ])
    expect(grades[APR]).toBe(1)
    expect(animalYearFacts('dog', YEAR).months[JUL].starts.newYork.day).toBe('2027-07-07')
  })

  it('Pig: up in March, July and September, down in between', () => {
    const grades = gradesOf('pig')
    expect(Math.min(grades[MAR], grades[JUL], grades[SEP])).toBeGreaterThan(3)
    expect(Math.max(grades[APR], grades[MAY], grades[AUG], grades[OCT])).toBeLessThan(3)
    expect(animalYearFacts('pig', YEAR).meeting.trio).toEqual({ third: 'rabbit', month: MAR })
  })
})

describe('stories', () => {
  const birth = (animal: YearAnimal, year: number) =>
    animalYearFacts(animal, YEAR).birthYears.find((born) => born.year === year)!

  it('Rat: 2027 is number 44 of the sixty that began in 1984', () => {
    expect(Lunar.fromYmd(1984, 6, 1).getYearInGanZhi()).toBe('甲子')
    expect(YEAR - 1984 + 1).toBe(44)
  })

  it('Ox: 1997 and 2027 share the split and the element, and no year between them has the split', () => {
    const splits = hubFacts(YEAR).splitYears.map(({ year }) => year)
    expect(splits.filter((year) => year >= 1997 && year <= 2027)).toEqual([1997, 2027])
    expect(birth('ox', 1997)).toMatchObject({ stemMeeting: 'same', turns: 30 })
  })

  it('Dragon and Pig: the ages of the children of 2012 and 2007', () => {
    expect(birth('dragon', 2012).turns).toBe(15)
    expect(birth('pig', 2007)).toMatchObject({ element: 'fire', stemMeeting: 'same', turns: 20 })
  })

  it('Horse: the last days of the Horse year, and the next one', () => {
    const { lunar, lunarKorea, saju } = birth('horse', 2026)
    expect(lunar.last).toBe('2027-02-05')
    expect(lunarKorea?.last).toBe('2027-02-06')
    expect(saju.until.newYork.day).toBe('2027-02-03')
    expect(Lunar.fromYmd(2038, 6, 1).getYearShengXiao()).toBe('马')
  })

  it('Goat: the first and last lunar day of the Fire Goat year 1967', () => {
    expect(birth('goat', 1967)).toMatchObject({
      lunar: { first: '1967-02-09', last: '1968-01-29' },
      element: 'fire',
      stemMeeting: 'same',
      turns: 60,
    })
  })

  it('Monkey: 1992 starts on one day by both calendars and is the only one that pairs with 2027', () => {
    expect(birth('monkey', 1992)).toMatchObject({ between: null, element: 'water' })
    const { birthYears } = animalYearFacts('monkey', YEAR)
    expect(birthYears).toHaveLength(7)
    expect(birthYears.filter(({ stemMeeting }) => stemMeeting === 'pairs')).toHaveLength(1)
  })

  it('Rooster: Chuseok 2027', () => {
    expect(Lunar.fromYmd(YEAR, 8, 15).getSolar().toYmd()).toBe('2027-09-15')
  })

  it('Dog: two months have the same relation as the year, and no third one', () => {
    const { months, meeting } = animalYearFacts('dog', YEAR)
    expect(
      months
        .filter(({ relation }) => relation === meeting.relation)
        .map(({ monthAnimal, starts, through }) => [monthAnimal, starts.newYork.day, through])
    ).toEqual([
      ['goat', '2027-07-07', '2027-08-06'],
      ['ox', '2028-01-05', '2028-02-03'],
    ])
  })
})

describe('the hub', () => {
  it('names its days and cities as the facts do', () => {
    const { year, newMoon, splitYears } = hub.facts
    expect(year.startsSaju.newYork).toEqual({ day: '2027-02-03', time: '20:46' })
    expect(year.endsSaju.newYork).toEqual({ day: '2028-02-04', time: '02:31' })
    expect([year.china.first, year.korea.first]).toEqual(['2027-02-06', '2027-02-07'])
    expect([newMoon.beijing.time, newMoon.seoul.time]).toEqual(['23:56', '00:56'])
    expect(splitYears.map((split) => split.year).slice(-3)).toEqual([1997, 2027, 2028])
  })

  it('is right that the saju year starts on February 3 in all 50 states', () => {
    for (const timeZone of ['America/New_York', 'America/Anchorage', 'Pacific/Honolulu'])
      expect(
        new Date(hub.facts.year.startsSaju.utc).toLocaleDateString('en-US', { timeZone })
      ).toBe('2/3/2027')
  })

  it('is right that about one birthday in ten falls before the lunar new year', () => {
    const days = borders
      .filter(({ year }) => year >= 1940 && year <= 2015)
      .map(
        ({ year, china }) => (Date.parse(`${year}-${china}`) - Date.parse(`${year}-01-01`)) / 864e5
      )
    const share = days.reduce((sum, count) => sum + count, 0) / (days.length * 365.25)
    expect(share).toBeGreaterThan(0.09)
    expect(share).toBeLessThan(0.105)
  })

  it('gives each last digit its own element', () => {
    const { digits } = hub.facts
    expect(hub.words.digits.lines).toHaveLength(10)
    digits.forEach(({ digit, element }) => {
      expect(hub.words.digits.lines[digit].en.toLowerCase().split(',')[0]).toBe(element)
    })
  })
})

describe('the way it is written', () => {
  it('says nothing about health, death or money, promises nothing and scares nobody', () => {
    const banned =
      /\b(health|heal|cure|sick|ill|illness|disease|doctor|death|die|dies|died|dead|kill|grave|wealth|rich|invest|salary|income|profit|debt|fortune|luck|lucky|unlucky|cursed?|doom|danger|warning|guarantee|will definitely|destined)\b/i
    expect(ALL.filter(([, { en }]) => banned.test(en)).map(([way]) => way)).toEqual([])
  })

  it('has no Korean or Chinese letters, straight quotes, emoji or shouting in English', () => {
    const wrong = ALL.filter(([, { en }]) =>
      /[\u1100-\u11ff\u3040-\u30ff\u3130-\u318f\u4e00-\u9fff\uac00-\ud7af'"!]|\p{Extended_Pictographic}|--|→/u.test(
        en
      )
    )
    expect(wrong.map(([way]) => way)).toEqual([])
  })

  it('has Korean for every English text', () => {
    expect(ALL.filter(([, { ko }]) => !/[가-힣]/.test(ko)).map(([way]) => way)).toEqual([])
  })

  it('never says "sheep": the older pages do, these say goat', () => {
    expect(ALL.filter(([, { en }]) => /sheep/i.test(en)).map(([way]) => way)).toEqual([])
  })

  it('never sets one animal against another person’s animal', () => {
    // "The Goat and the Rat misread each other" is a verdict on two people at one table.
    // "A Goat year crosses the Rat's wires" is not.
    const names = YEAR_ANIMALS.map((animal) => ANIMAL_NAMES[animal].en).join('|')
    const verdict = new RegExp(
      `\\b(${names})s?\\b[^.]*\\b(each other|clash|fight|rival|enem|against|versus|vs)`,
      'i'
    )
    expect(ALL.filter(([, { en }]) => verdict.test(en)).map(([way]) => way)).toEqual([])
  })

  it('fits where it is shown', () => {
    for (const animal of YEAR_ANIMALS) {
      const { meta, words } = animalYearPage(animal, YEAR)
      expect(`${meta.title.en} | DestinyPal`.length, animal).toBeLessThanOrEqual(60)
      expect(meta.description.en.length, animal).toBeLessThanOrEqual(155)
      expect(meta.description.en.length, animal).toBeGreaterThan(110)
      expect(words.line.en.length, animal).toBeLessThanOrEqual(130)
      expect(words.answer.en.length, animal).toBeLessThanOrEqual(230)
    }
    expect(`${hub.meta.title.en} | DestinyPal`.length).toBeLessThanOrEqual(60)
    expect(hub.meta.description.en.length).toBeLessThanOrEqual(155)
  })

  it('has no sentence twice, not even with other names and numbers in it', () => {
    const names = YEAR_ANIMALS.map((animal) => ANIMAL_NAMES[animal].en).join('|')
    const bare = (text: string) =>
      text
        .replace(new RegExp(`\\b(${names})(es|s)?\\b|\\bOxen\\b`, 'g'), 'ANIMAL')
        .replace(new RegExp(`\\b(${MONTHS.join('|')})\\b`, 'g'), 'MONTH')
        .replace(/\b(Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day\b/g, 'DAY')
        .replace(/\d+/g, '#')
        .replace(/\b(an|a) ANIMAL/g, 'a ANIMAL')
    const seen = new Map<string, string>()
    const twice: string[] = []
    for (const animal of YEAR_ANIMALS) {
      for (const [way, { en }] of textsOf(WORDS[YEAR].animals[animal])) {
        if (way.startsWith('/description') || way.startsWith('/line')) continue
        for (const sentence of bare(en).split(/(?<=[.?])\s+/)) {
          const other = seen.get(sentence)
          if (other && other !== animal) twice.push(`${other} and ${animal}: ${sentence}`)
          seen.set(sentence, animal)
        }
      }
    }
    expect(twice).toEqual([])
  })
})
