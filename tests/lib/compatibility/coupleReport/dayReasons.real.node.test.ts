/**
 * Every date for two has its own mark and its own reason. The animals, the elements and what they do
 * to each other are counted here once more, from tables of this file.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

import type { DayFor } from '@/lib/compatibility/coupleReport/dates/dayMarks'
import { plusDays, type DaysOf } from '@/lib/compatibility/coupleReport/dates/pickDays'
import type { PersonFacts } from '@/lib/compatibility/coupleReport/facts/person'
import type { MarkedDate, SharedDates } from '@/lib/compatibility/coupleReport/types'
import { readCouple, type Couple } from '@/lib/compatibility/coupleReport/write/couple'
import { todayIn, writeDates } from '@/lib/compatibility/coupleReport/write/dates'
import { describeRealEphemeris } from '../../../helpers/realEphemeris'
import { daysFrom, madeUpMarks } from './marks'
import { dice, inputOf, randomPair } from './people'

/* ---------------------------------------------------------- own tables -- */

const ANIMALS = 'Rat Ox Tiger Rabbit Dragon Snake Horse Goat Monkey Rooster Dog Pig'.split(' ')
const KO: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    '쥐 소 호랑이 토끼 용 뱀 말 양 원숭이 닭 개 돼지'.split(' ').map((ko, i) => [ANIMALS[i], ko])
  ),
  Wood: '나무',
  Fire: '불',
  Earth: '흙',
  Metal: '쇠',
  Water: '물',
}
const ELEMENTS = ['Wood', 'Fire', 'Earth', 'Metal', 'Water']
/** The calendar keeps its elements under their Korean names. */
const calendarName = (element: string) => '목화토금수'[ELEMENTS.indexOf(title(element))]
const STEMS = '甲乙丙丁戊己庚辛壬癸'
const HELPERS = ['Ox Goat', 'Rat Monkey', 'Pig Rooster', 'Pig Rooster', 'Ox Goat', 'Rat Monkey']
HELPERS.push('Ox Goat', 'Tiger Horse', 'Rabbit Snake', 'Rabbit Snake')

/** January 1, 1970 was number 17 of the sixty days. */
function dayOf(date: string): { animal: string; element: string } {
  const number = Date.parse(date) / 86_400_000 + 17
  return { animal: ANIMALS[number % 12], element: ELEMENTS[Math.floor((number % 10) / 2)] }
}
const elementOf = ({ day }: PersonFacts) => ELEMENTS[Math.floor(STEMS.indexOf(day.stem) / 2)]
const helpersOf = ({ day }: PersonFacts) => HELPERS[STEMS.indexOf(day.stem)].split(' ')
const monthOf = ({ month }: PersonFacts) =>
  ANIMALS['子丑寅卯辰巳午未申酉戌亥'.indexOf(month.branch)]
const PICTURES = 'Tree Flower Sun Candle Mountain Garden Steel Jewel River Rain'.split(' ')
const pictureOf = ({ day }: PersonFacts) => PICTURES[STEMS.indexOf(day.stem)]
const place = (animal: string) => ANIMALS.indexOf(animal)
const step = (from: string, to: string) => (ELEMENTS.indexOf(to) - ELEMENTS.indexOf(from) + 5) % 5
const title = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/** Rat and Ox add up to 1 of the twelve, Tiger and Pig to 13, and so on. */
const partners = (a: string, b: string) => (place(a) + place(b)) % 12 === 1
const oneTeam = (a: string, b: string) => a !== b && (place(a) - place(b) + 12) % 4 === 0
const opposite = (a: string, b: string) => (place(a) - place(b) + 12) % 12 === 6
/** The pairs of the old books that quarrel. Snake and Monkey are partners as well, so not in a sentence. */
const QUARREL =
  'Rat-Rabbit Tiger-Snake Snake-Monkey Ox-Dog Goat-Dog Rat-Goat Ox-Horse Tiger-Rooster Rabbit-Monkey Dragon-Pig Snake-Dog'.split(
    ' '
  )
const quarrel = (a: string, b: string) =>
  QUARREL.includes(`${a}-${b}`) || QUARREL.includes(`${b}-${a}`)
/** Two more lists of the old books, and an animal that is hard on its own kind. */
const HARM_AND_BREAK =
  'Rat-Goat Ox-Horse Rabbit-Dragon Monkey-Pig Rooster-Dog Rat-Rooster Ox-Dragon Rabbit-Horse Dog-Goat'
const HARD_ON_ITSELF = ['Dragon', 'Horse', 'Rooster', 'Pig']
const isHardOn = (a: string, b: string) =>
  !partners(a, b) &&
  !oneTeam(a, b) &&
  (opposite(a, b) ||
    quarrel(a, b) ||
    HARM_AND_BREAK.split(' ').some((pair) => pair === `${a}-${b}` || pair === `${b}-${a}`) ||
    (a === b && HARD_ON_ITSELF.includes(a)))

/* ------------------------------------------------- what a sentence says -- */

type Side = 'good' | 'fine' | 'slow' | null
const sideOf = ({ good, usable, easy }: DayFor): Side =>
  good ? 'good' : usable ? 'fine' : easy ? 'slow' : null

/** What a pair of words claims about the animals, and the way it points. */
const CLAIMS: ReadonlyArray<[RegExp, (day: string, birth: string) => boolean, 'kind' | 'hard']> = [
  [/are old partners|the old partner of|’s old partner/, partners, 'kind'],
  [/on the same team|on the team of|’s team/, oneTeam, 'kind'],
  [/the opposite of|’s opposite/, opposite, 'hard'],
  [
    /get along|no friend of/,
    (day, birth) => quarrel(day, birth) && !partners(day, birth) && !oneTeam(day, birth),
    'hard',
  ],
]
const FEEDS = /feeds|warms|comes out of|beads on|which helps/
const HOLDS = /push through|melts|soaks up|cuts|puts out|hard on (?!.*birthday)/
const DRAINS =
  /use up|burns up|smothers|dug out of|makes metal rust|takes a lot out of|is tiring for/

const NEEDS = /birthdays? needs? \w+/
const WEIGHS = /is hard on .*birthday/

/** What an animal does for or against one birthday, in this file's own words. */
function waysOf(animal: string, person: PersonFacts): Array<'kind' | 'hard'> {
  const births = [title(person.animal), title(person.yearAnimal)]
  const kind =
    helpersOf(person).includes(animal) ||
    [...births, monthOf(person)].some((birth) => partners(animal, birth) || oneTeam(animal, birth))
  const hard = births.some((birth) => opposite(animal, birth) || quarrel(animal, birth))
  return [...(kind ? (['kind'] as const) : []), ...(hard ? (['hard'] as const) : [])]
}

/** "It helps Ben again": then this animal or this element is on his side, as his facts say. */
const AGAIN: ReadonlyArray<[RegExp, 'kind' | 'hard']> = [
  [/[Ii]t helps \S+ again|and that helps \S+ again/, 'kind'],
  [/[Ii]t’s hard on \S+ again|and that’s hard on \S+ again/, 'hard'],
]
function sidesWith(name: string, person: PersonFacts, way: 'kind' | 'hard'): boolean {
  if (ANIMALS.includes(name)) return waysOf(name, person).includes(way)
  const weighed: readonly string[] = way === 'kind' ? person.helps : person.presses
  const steps = way === 'kind' ? [0, 1] : [2, 4]
  return weighed.includes(calendarName(name)) || steps.includes(step(name, elementOf(person)))
}

interface Case {
  couple: Couple
  marks: readonly [DaysOf, DaysOf]
  dates: SharedDates
}

function faultsOf({ couple, marks }: Case, item: MarkedDate): string[] {
  const faults: string[] = []
  const bad = (what: string) => faults.push(`${what} | ${item.label.en} | ${item.why.text.en}`)
  const days = daysFrom(item)
  const sides = marks.map((mark): Side => {
    const all = days.map((date) => sideOf(mark.get(date)!))
    return all.every((side) => side === all[0]) ? all[0] : null
  })
  const names = couple.names.map(String)
  const pattern = names.join('|')
  if (!item.why.text.en.startsWith('Why: ')) bad('no why')
  if (!item.why.text.ko.startsWith('근거: ')) bad('no why in Korean')

  if (days.length > 2) bad('longer than two days')
  let day = days.length === 1 ? dayOf(days[0]) : null
  /** What the sentence before said of two animals: "Rat and Rabbit don't get along". */
  let before: { about: string[]; way: 'kind' | 'hard' } | null = null
  /** The animal or the element that the last "it’s a … day" named. */
  let dayName = ''
  for (const sentence of item.why.text.en.slice(5).split(/(?<=\.) /)) {
    /** "Friday and Saturday are both Metal days": the two named, and both have it. */
    const two = /(\w+day) and (\w+day) are both (\w+) days/.exec(sentence)
    if (two) {
      const [, first, last, name] = two
      if (days.map(weekdayName).join() !== [first, last].join()) bad('not these weekdays')
      if (!days.every((date) => Object.values(dayOf(date)).includes(name))) bad(`not ${name} days`)
      if (!item.why.text.ko.includes(`둘 다 ${KO[name]}의 날`)) bad('other days in Korean')
      day = dayOf(days[0])
    }
    const opening = /(?:[Ii]t’s|(\w+day) is) (?:also )?(?:an?|another) (\w+) day/.exec(sentence)
    if (opening) {
      const [, weekday, name] = opening
      dayName = name
      if (weekday) {
        const date = days.find((one) => weekdayName(one) === weekday)
        if (!date) bad('no such weekday')
        else day = dayOf(date)
      }
      if (!['fine', 'good', 'harder'].includes(name)) {
        if (!day || ![day.animal, day.element].includes(name)) bad(`not a ${name} day`)
        if (!item.why.text.ko.includes(`${KO[name]}의 날`)) bad('another day in Korean')
      }
    }
    const again = AGAIN.find(([words]) => words.test(sentence))
    if (again && !/both of you again/.test(sentence)) {
      const [, way] = again
      const i = names.findIndex((name) => sentence.includes(name))
      if (i < 0 || !sidesWith(dayName, couple.people[i], way)) bad(`${dayName} is not ${way}`)
      else if (!sides[i] || (sides[i] === 'slow') !== (way === 'hard')) bad('against the mark')
      continue
    }
    const named = [...sentence.matchAll(new RegExp(`(${pattern})`, 'g'))].map(([name]) =>
      names.indexOf(name)
    )
    const shared = /you were both|you’re both|both of you|both your|either birthday/i.test(sentence)
    const who = shared ? [0, 1] : [...new Set(named)]
    let known = Boolean(opening ?? two)
    const side = (way: 'kind' | 'hard') => {
      known = true
      const wrong = (i: number) => sides[i] === null || (sides[i] === 'slow') !== (way === 'hard')
      if (who.length ? who.some(wrong) : [0, 1].every(wrong)) bad(`${way}, against the mark`)
    }

    /* The birthday it names is theirs. */
    const birth =
      /born (?:on|in) (?:an?|the) (\w+) (day|year)|born in the (month) of the (\w+)|’s (\w+) (day|month|year)\b/.exec(
        sentence
      )
    if (birth && who.length) {
      const [name, of] = [birth[1] ?? birth[4] ?? birth[5], birth[2] ?? birth[3] ?? birth[6]]
      for (const i of who) {
        const person = couple.people[i]
        const own = {
          year: [title(person.yearAnimal)],
          month: [monthOf(person)],
          day: [title(person.animal), elementOf(person)],
        }[of as 'day' | 'month' | 'year']
        if (!own.includes(name)) bad(`not born in ${name}`)
      }
    }
    for (const [words, holds, way] of CLAIMS) {
      if (!words.test(sentence)) continue
      const said = ANIMALS.filter((animal) => sentence.includes(animal))
      const about = day && /^It doesn’t get along/.test(sentence) ? [day.animal, ...said] : said
      if (about.length !== 2 || !holds(about[0], about[1])) bad('no such pair')
      if (!day || !about.includes(day.animal)) bad('not the animal of the day')
      if (/get along|no friend/.test(sentence) && who.length === 1) {
        const other = couple.people[1 - who[0]]
        if (day && [title(other.animal), title(other.yearAnimal)].includes(day.animal)) {
          bad('says the two of them don’t get along')
        }
      }
      side(way)
      before = { about, way }
    }
    /** "…Ana was born in a Rat year. Ben was born on a Rat day.": the same is true of him. */
    const too = /^\S.* was born (?:on|in) (?:an?|the month of the) (\w+)(?: day| year)?\.$/.exec(
      sentence
    )
    if (too && !known && before?.about.includes(too[1]) && too[1] !== day?.animal) side(before.way)
    /** Every birth day has two of them, so none is ever "the helper". */
    if (/\bthe helper\b/.test(item.why.text.en)) bad('as if there were one helper')
    const helped =
      /(?:is|both) the (\w+), and the \w+ is one of its two helpers|two helpers of (?:\w+, )?the (\w+)/.exec(
        sentence
      )
    if (helped) {
      if (who.some((i) => !day || !helpersOf(couple.people[i]).includes(day.animal))) {
        bad('no helper')
      }
      const picture = helped[1] ?? helped[2]
      if (who.some((i) => pictureOf(couple.people[i]) !== picture)) bad('another picture')
      side('kind')
    }
    /** From the element of the day to the one of the birthday: 1 feeds it, 2 holds it, 4 drains it. */
    for (const [words, steps, way] of [
      [FEEDS, [1], 'kind'],
      [HOLDS, [2], 'hard'],
      [DRAINS, [4], 'hard'],
      [/born on one|like this one/, [0], 'kind'],
      [/and that helps/, [0, 1], 'kind'],
    ] as const) {
      if (!words.test(sentence)) continue
      const met = who.length ? who : [0, 1]
      const fits = (i: number) =>
        day &&
        (steps.some((many) => step(day!.element, elementOf(couple.people[i])) === many) ||
          (/ both of you again/.test(sentence) && sidesWith(dayName, couple.people[i], way)))
      if (who.length ? !met.every(fits) : !met.some(fits)) bad('wrong element')
      side(way)
    }
    /** Our calendar weighs an element for the whole birthday, the hour included. */
    for (const [words, key, way] of [
      [NEEDS, 'helps', 'kind'],
      [WEIGHS, 'presses', 'hard'],
    ] as const) {
      if (!words.test(sentence)) continue
      const counts = (i: number) =>
        day !== null &&
        (couple.people[i][key] as readonly string[]).includes(calendarName(day.element))
      if (!who.every(counts)) bad(`${day?.element} is not among ${key}`)
      side(way)
    }
    if (!known) bad('a sentence this test does not know')
  }
  return faults
}

const weekdayName = (date: string) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(date))

/** What the mark of a date must be, by the marks of both. Null: such a day is no help to two people. */
function markFor([a, b]: Side[], names: string[]): string | null {
  if (a === 'good' && b === 'good') return 'Good for both'
  if (a === 'slow' && b === 'slow') return 'Take it easy, both of you'
  if (a === 'good' && b === 'fine') return `Good for ${names[0]}, fine for ${names[1]}`
  return a === 'fine' && b === 'good' ? `Good for ${names[1]}, fine for ${names[0]}` : null
}

/** Everything the letters of a day have against the two of them, in this file's own words. */
function hardOnThem({ couple }: Case, date: string): string[] {
  const day = dayOf(date)
  return couple.people.flatMap((person, i) => {
    const births = [
      ['day', title(person.animal)],
      ...(person.timeKnown ? [['month', monthOf(person)]] : []),
      ['year', title(person.yearAnimal)],
    ]
    const presses: readonly string[] = person.presses
    return [
      ...births
        .filter(([, animal]) => isHardOn(day.animal, animal))
        .map(([half, animal]) => `${couple.names[i]} ${animal} ${half}`),
      ...(presses.includes(calendarName(day.element)) ? [`${couple.names[i]} ${day.element}`] : []),
    ]
  })
}

/** The same, read from what stands one tap away. */
function saidAgainst({ couple }: Case, item: MarkedDate): string[] {
  const said = /^Not everything speaks for it\. (.+) Our calendar counts all of that/.exec(
    item.why.how?.en ?? ''
  )
  if (!said) return []
  const names = couple.names.map(String)
  const found: string[] = []
  let who = ''
  for (const [, name, animal, half, element, of] of said[1].matchAll(
    new RegExp(
      `(${names.join('|')})’s (?=\\w+ (?:day|month|year))|(${ANIMALS.join('|')}) (day|month|year)|(\\w+) is hard on (${names.map((name) => `${name}’s birthday`).join('|')}|both your birthdays)`,
      'g'
    )
  )) {
    if (name) who = name
    if (animal) found.push(`${who} ${animal} ${half}`)
    if (!element) continue
    const about = of.startsWith('both') ? names : [of.split('’')[0]]
    found.push(...about.map((one) => `${one} ${element}`))
  }
  return found
}

/* ------------------------------------------------------------ the dates -- */

const DAYS_WITH_A_NAME = {
  '2026-12-23': ['2026-12-31', 'New Year’s Eve, December 31'],
  '2027-01-03': ['2027-02-14', 'Valentine’s Day, February 14'],
  '2027-04-20': ['2027-05-31', 'Memorial Day, May 31'],
  '2026-06-20': ['2026-07-04', 'Independence Day, July 4'],
  '2026-08-01': ['2026-09-07', 'Labor Day, September 7'],
  '2026-10-10': ['2026-10-31', 'Halloween, October 31'],
  '2026-11-05': ['2026-11-26', 'Thanksgiving, November 26'],
} as const
const KINDS = ['dating', 'married', 'friends', 'crush'] as const

function casesOn(today: string, count: number, from = 0): Case[] {
  const options = { now: new Date(`${today}T18:00:00Z`), timeZone: 'America/New_York' }
  expect(todayIn(options)).toBe(today)
  return Array.from({ length: count }, (_, i) => {
    const couple = readCouple(inputOf(KINDS[i % 3], randomPair(from + i)), options)
    const next = dice(from + i)
    const [first, last] = [plusDays(today, 1), plusDays(today, 56)]
    const marks = [madeUpMarks(next, first, last), madeUpMarks(next, first, last)] as const
    const { timeZone } = options
    const range = { today, from: first, to: last, timeZone, marks }
    const dates = writeDates(couple, { ...range, easyInMonth: [] })
    return { couple, marks, dates }
  })
}

describeRealEphemeris('the dates for two', () => {
  const cases = Object.keys(DAYS_WITH_A_NAME).flatMap((today, i) => casesOn(today, 150, i * 150))
  const everyDay = cases.flatMap((one) =>
    (one.dates.days ?? []).map((item): [Case, MarkedDate] => [one, item])
  )

  it('each have their own reason, and it is true and agrees with the marks', () => {
    expect(everyDay.length).toBeGreaterThan(cases.length)
    expect(everyDay.flatMap(([one, item]) => faultsOf(one, item))).toEqual([])
  })

  it('carry the mark that both calendars give that day', () => {
    for (const [{ couple, marks }, item] of everyDay) {
      const days = daysFrom(item)
      const sides = marks.map((mark) => {
        const all = days.map((date) => sideOf(mark.get(date)!))
        return all.every((side) => side === all[0]) ? all[0] : null
      })
      expect(item.mark.en, item.label.en).toBe(markFor(sides, couple.names.map(String)))
    }
  })

  it('explain "good for Ana, fine for Ben" by what the day does for Ana', () => {
    const uneven = everyDay.flatMap(([, { mark, why }]) => {
      const found = /^Good for (.+), fine for/.exec(mark.en)
      return found ? [{ ahead: found[1], why: why.text.en }] : []
    })
    expect(uneven.length).toBeGreaterThan(25)
    /** "Another Rat day" comes back to a date that has said whose animal it is. */
    const tells = ({ ahead, why }: { ahead: string; why: string }) =>
      why.includes(ahead) || /it’s another/.test(why)
    expect(uneven.filter((one) => !tells(one))).toEqual([])
  })

  it('never give a reason twice, and never "because our calendar says so"', () => {
    for (const { dates } of cases) {
      const reasons = (dates.days ?? []).map(({ why }) => why.text.en)
      expect(new Set(reasons).size).toBe(reasons.length)
    }
    for (const [, { why }] of everyDay) {
      expect(why.text.en).toMatch(/^Why: it’s an(?:other)? \w+ day[.,]|^Why: it’s a \w+ day[.,]/)
      expect(why.text.en).not.toMatch(/calendar|nothing against|either way|simply/i)
      expect(why.text.ko).not.toMatch(/달력|부딪히지 않/)
    }
  })

  it('speak of both people under "good for both" and "take it easy"', () => {
    for (const [{ couple }, { mark, why, label }] of everyDay) {
      if (/^Good for .+, fine for/.test(mark.en)) continue
      const isShared = /you were both|you’re both|both of you|both your|either birthday/i.test(
        why.text.en
      )
      const isEach = couple.names.every((name) => why.text.en.includes(String(name)))
      expect(isShared || isEach || /it’s another/.test(why.text.en), label.en + why.text.en).toBe(
        true
      )
    }
  })

  it('name one tap away everything that speaks against a good day, and nothing else', () => {
    const good = everyDay.filter(([, { mark }]) => mark.en.startsWith('Good for'))
    const named = good.filter(([one, { from }]) => hardOnThem(one, from).length > 0)
    expect(named.length).toBeGreaterThan(50)
    for (const [one, item] of good) {
      const said = saidAgainst(one, item).sort()
      expect(said, item.why.how?.en).toEqual(hardOnThem(one, item.from).sort())
    }
    expect(everyDay.some(([, { why }]) => /undefined|\{/.test(why.how?.ko ?? ''))).toBe(false)
  })

  it('tell a crush, too, what speaks against the days to ask for', () => {
    const options = { now: new Date('2026-12-23T18:00:00Z'), timeZone: 'America/New_York' }
    const [from, to] = ['2026-12-24', '2027-02-17']
    let seen = 0
    for (let i = 0; i < 60; i++) {
      const couple = readCouple(inputOf('crush', randomPair(i)), options)
      const next = dice(i)
      const marks = [madeUpMarks(next, from, to), madeUpMarks(next, from, to)] as const
      const { timeZone } = options
      const range = { today: '2026-12-23', from, to, timeZone, marks, easyInMonth: [] }
      const { good } = writeDates(couple, range)
      if (!good) continue
      const how = good.why.how?.en ?? ''
      for (const { from: date, label } of good.items) {
        const [, day] = label.en.split(', ')
        const against = hardOnThem({ couple, marks, dates: writeDates(couple, range) }, date)
        expect(how.includes(`Not everything speaks for ${day}. `), how).toBe(against.length > 0)
        seen += against.length > 0 ? 1 : 0
      }
    }
    expect(seen).toBeGreaterThan(20)
  })

  it('never say of a day that is hard on them that not everything speaks for it', () => {
    const slow = everyDay.filter(([, { mark }]) => !mark.en.startsWith('Good for'))
    expect(slow.some(([, { why }]) => why.how?.en.startsWith('Not everything'))).toBe(false)
  })

  it('never call a day only fine for somebody whom another date said it helps', () => {
    const faults = everyDay.flatMap(([{ couple, dates }, item]) => {
      const fine = /, fine for (\w+)$/.exec(item.mark.en)?.[1]
      if (!fine || !couple.names.includes(fine)) return []
      const named = Object.values(dayOf(item.from)).filter((name) =>
        item.why.text.en.includes(name)
      )
      return (dates.days ?? [])
        .filter(({ mark }) => /^Good/.test(mark.en))
        .filter(({ from }) => Object.values(dayOf(from)).some((name) => named.includes(name)))
        .flatMap(({ why }) => why.text.en.split(/(?<=\.) /))
        .filter((sentence) => sentence.includes(fine))
        .map((sentence) => sentence.replace(/born (on|in) .+$|’s \w+ (day|year|month)\b/g, ''))
        .filter((sentence) => named.some((name) => sentence.includes(name)))
        .map((sentence) => `${item.from} | ${item.why.text.en} | ${sentence}`)
    })
    expect(faults).toEqual([])
  })

  it('give each of the two a better day, where there is one', () => {
    const onlyFor = (sides: Side[], who: number) =>
      sides[who] === 'good' && sides[1 - who] === 'fine'
    const days = cases.filter(({ dates }) => (dates.days ?? []).length > 1)
    const lopsided = days.filter(({ dates, marks }) => {
      const sides = dates.days!.map(({ from }) => marks.map((one) => sideOf(one.get(from)!)))
      return [0, 1].some((who) => sides.filter((one) => onlyFor(one, who)).length > 1)
    })
    // Some have no such day for the other one at all.
    expect(lopsided.length / days.length).toBeLessThan(0.18)
  })

  it('begin with the days that are good for both and end with the one to keep small', () => {
    const rank = ({ mark }: MarkedDate) =>
      mark.en === 'Good for both' ? 0 : mark.en.startsWith('Good for ') ? 1 : 2
    for (const { dates } of cases) {
      const ranks = (dates.days ?? []).map(rank)
      expect(ranks).toEqual([...ranks].sort((p, q) => p - q))
      expect(ranks.filter((one) => one === 2).length).toBeLessThanOrEqual(1)
      expect(ranks.length).toBeLessThanOrEqual(4)
    }
  })

  it.each(Object.entries(DAYS_WITH_A_NAME))(
    'asked for on %s have the next holiday in them, under its own name',
    (today, [date, label]) => {
      const found = cases
        .filter(({ dates: { from } }) => from === plusDays(today, 1))
        .flatMap(({ couple, dates }) =>
          (dates.days ?? [])
            .filter(({ from }) => from === date)
            .map((item) => ({ label: item.label.en, voice: couple.voice }))
        )
      expect(found.length).toBeGreaterThan(0)
      for (const { label: said, voice } of found) {
        const forFriends = date === '2027-02-14' && voice === 'friends'
        expect(said).toBe(forFriends ? 'The big game, February 14' : label)
      }
    }
  )

  it('offer a couple Valentine’s dinner a night early when that night is good for both', () => {
    const early = everyDay.filter(([, { from }]) => from === '2027-02-13')
    expect(early.length).toBeGreaterThan(3)
    for (const [{ couple }, { mark, text }] of early) {
      const isIt = couple.voice !== 'friends' && mark.en === 'Good for both'
      expect(/Valentine’s dinner, one night early/.test(text.en), couple.voice).toBe(isIt)
      expect(/밸런타인 저녁을 하루 먼저/.test(text.ko)).toBe(isIt)
    }
  })

  it('say nothing of Valentine’s Day to friends and family', () => {
    for (const { couple, dates } of cases.filter(({ couple: { voice } }) => voice === 'friends')) {
      expect(couple.kind).toBe('friends')
      expect(JSON.stringify(dates)).not.toMatch(/Valentine|밸런타인|Date night|둘만의/)
    }
  })

  it('name for a month only an animal that really is what the sentence says', () => {
    let ties = 0
    for (const { couple, dates } of cases) {
      const text = dates.months?.why.text.en
      if (!text) continue
      const [, month, said] = /^Why: it’s the month of the (\w+), (.+)\.$/.exec(text)!
      if (said === 'the only one that’s hard on neither of you') continue
      for (const half of said
        .replace(/ and of /, ' and one of the two helpers of ')
        .split(/ and (?=the |on |one )/)) {
        const [, name, birth, of, shared] =
          /(?:(\w+)’s|of the(?! two)) (\w+)(?: (day|month|year))?( you were both)?/.exec(half)!
        const about = shared
          ? couple.people
          : [couple.people[couple.names.map(String).indexOf(name)]]
        for (const person of about) {
          if (half.startsWith('one of the two helpers of')) {
            expect(helpersOf(person), text).toContain(month)
            expect(pictureOf(person), text).toBe(birth)
            continue
          }
          const own = { day: title(person.animal), month: monthOf(person) }
          expect({ ...own, year: title(person.yearAnimal) }[of as 'day'], text).toBe(birth)
          const isTrue = half.startsWith('the old partner of') ? partners : oneTeam
          expect(isTrue(month, birth), text).toBe(true)
        }
        ties += 1
      }
    }
    expect(ties).toBeGreaterThan(cases.length / 3)
  })

  it('stay one list for couples and friends, and days to ask for a crush', () => {
    const options = { now: new Date('2026-12-23T18:00:00Z'), timeZone: 'America/New_York' }
    const couple = readCouple(inputOf('crush', randomPair(3)), options)
    const next = dice(3)
    const [from, to] = ['2026-12-24', '2027-02-17']
    const marks = [madeUpMarks(next, from, to), madeUpMarks(next, from, to)] as const
    const dates = writeDates(couple, {
      today: '2026-12-23',
      from,
      to,
      timeZone: options.timeZone,
      marks,
      easyInMonth: [],
    })
    expect(dates.days).toBeNull()
    expect(dates.good?.items.length).toBeGreaterThan(0)
    expect(cases.every(({ dates: { good } }) => good === null)).toBe(true)
  })
})
