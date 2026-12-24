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
const HOLDS = /push through|melts|soaks up|cuts|puts out|hard on/
const DRAINS =
  /use up|burns up|smothers|dug out of|makes metal rust|takes a lot out of|is tiring for/

const FAVORS = /counts in (?:.+’s favor|favor of)/
const WEIGHS = /counts against/

const CALENDAR: ReadonlyArray<[RegExp, Side[]]> = [
  [/doesn’t mark it good/, ['slow']],
  [/take it easy/, ['slow']],
  [/nothing against it|simply says fine|a fine day on/, ['fine']],
  [/marks it good|simply says good|a good day on/, ['good']],
  [/either way|leaves it open/, [null]],
]
const ONLY_MARKS =
  /for you both|on both your|two calendars|for one,|either of your calendars|for either of you|neither of|harder|’s calendar says good, and|one of .*’s good days|^good on|good for \S+ and has nothing/

/** What an animal does for or against one birthday, in this file's own words. */
function waysOf(animal: string, person: PersonFacts): Array<'kind' | 'hard'> {
  const births = [title(person.animal), title(person.yearAnimal)]
  const kind =
    helpersOf(person).includes(animal) ||
    births.some((birth) => partners(animal, birth) || oneTeam(animal, birth))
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

/** "The Goat has nothing against Alma's Snake day": then there must be nothing. */
const NOTHING: ReadonlyArray<[RegExp, 'kind' | 'hard']> = [
  [/[Tt]he \w+ has nothing against|which is fine with/, 'hard'],
  [/is no help to/, 'kind'],
]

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
    const nothing = NOTHING.find(([words]) => words.test(sentence))
    if (nothing && day) {
      const [, way] = nothing
      const births = [...sentence.matchAll(new RegExp(`(${pattern})’s (\\w+) day`, 'g'))]
      const about = /you were both born on/.test(sentence)
        ? [0, 1]
        : births.map(([, name, animal]) => {
            const i = names.indexOf(name)
            if (title(couple.people[i].animal) !== animal) bad(`not born on a ${animal} day`)
            return i
          })
      for (const i of about) {
        const { helps, presses } = couple.people[i]
        const elements: readonly string[] = way === 'hard' ? presses : helps
        if (waysOf(day.animal, couple.people[i]).includes(way)) bad(`something ${way}`)
        if (elements.includes(calendarName(day.element))) bad(`an element that is ${way}`)
        if (!sides[i] || (sides[i] === 'slow') !== (way === 'kind')) bad('against the mark')
      }
      if (!about.length) bad('nobody')
      continue
    }
    const named = [...sentence.matchAll(new RegExp(`(${pattern})`, 'g'))].map(([name]) =>
      names.indexOf(name)
    )
    const shared = /you were both|both of you/.test(sentence)
    const who = shared ? [0, 1] : [...new Set(named)]
    let known = Boolean(opening ?? two) || ONLY_MARKS.test(sentence)
    const side = (way: 'kind' | 'hard') => {
      known = true
      const wrong = (i: number) => sides[i] === null || (sides[i] === 'slow') !== (way === 'hard')
      if (who.length ? who.some(wrong) : [0, 1].every(wrong)) bad(`${way}, against the mark`)
    }

    /* The birthday it names is theirs. */
    const birth =
      /(?:on|in) (?:an?|the) (\w+) (day|year)(?:, [^.]+| like this one)?\.|(?:the|’s) (\w+) (day|year)[ .]/.exec(
        sentence.replace(/(?:[Ii]t’s|\w+day is) (?:also )?(?:an?|another) \w+ day/, '')
      )
    if (birth && who.length) {
      const [name, of] = [birth[1] ?? birth[3], birth[2] ?? birth[4]]
      for (const i of who) {
        const person = couple.people[i]
        const own =
          of === 'year' ? [title(person.yearAnimal)] : [title(person.animal), elementOf(person)]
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
    const too = /^\S.* was born (?:on|in) an? (\w+) (?:day|year)\.$/.exec(sentence)
    if (too && !known && before?.about.includes(too[1]) && too[1] !== day?.animal) side(before.way)
    if (/helper animal/.test(sentence)) {
      if (who.some((i) => !day || !helpersOf(couple.people[i]).includes(day.animal))) {
        bad('no helper')
      }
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
        day && steps.some((many) => step(day!.element, elementOf(couple.people[i])) === many)
      if (who.length ? !met.every(fits) : !met.some(fits)) bad('wrong element')
      side(way)
    }
    /** Our calendar weighs an element for the whole birthday, the hour included. */
    for (const [words, key, way] of [
      [FAVORS, 'helps', 'kind'],
      [WEIGHS, 'presses', 'hard'],
    ] as const) {
      if (!words.test(sentence)) continue
      const counts = (i: number) =>
        day !== null &&
        (couple.people[i][key] as readonly string[]).includes(calendarName(day.element))
      if (!who.every(counts)) bad(`${day?.element} is not among ${key}`)
      side(way)
    }
    if (known) continue
    const says = CALENDAR.find(([words]) => words.test(sentence))
    if (!says) bad('a sentence this test does not know')
    else if (who.length !== 1 || !says[1].includes(sides[who[0]])) {
      bad('the calendar says otherwise')
    }
  }
  return faults
}

const weekdayName = (date: string) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(date))

/** What the mark of a date must be, by the marks of both. */
function markFor(sides: Side[], names: string[]): string {
  const [a, b] = sides
  if (a && a === b) {
    return { good: 'Good for both', fine: 'Fine for both', slow: 'Take it easy, both of you' }[a]
  }
  if (!a || !b) {
    const [side, name] = a ? [a, names[0]] : [b!, names[1]]
    return { good: 'Good for ', fine: 'Fine for ', slow: 'A slow day for ' }[side] + name
  }
  const order = ['slow', 'fine', 'good']
  const [up, down] = order.indexOf(a) > order.indexOf(b) ? names : [...names].reverse()
  return a === 'slow' || b === 'slow'
    ? `Better for ${up} than for ${down}`
    : `Good for ${up}, fine for ${down}`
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
    const dates = writeDates(couple, { today, from: first, to: last, timeZone, marks })
    return { couple, marks, dates }
  })
}

describeRealEphemeris('the dates for two', () => {
  const cases = Object.keys(DAYS_WITH_A_NAME).flatMap((today, i) => casesOn(today, 60, i * 60))
  const everyDay = cases.flatMap((one) =>
    (one.dates.days ?? []).map((item): [Case, MarkedDate] => [one, item])
  )

  it('each have their own reason, and it is true and agrees with the marks', () => {
    expect(everyDay.length).toBeGreaterThan(cases.length * 2.5)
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
      return found && why.from !== 'both' ? [{ ahead: found[1], why: why.text.en }] : []
    })
    expect(uneven.length).toBeGreaterThan(25)
    /** "Another Rat day" comes back to a date that has said whose animal it is. */
    const tells = ({ ahead, why }: { ahead: string; why: string }) =>
      why.includes(ahead) || /you were both|both of you|it’s another/.test(why)
    expect(uneven.filter((one) => !tells(one))).toEqual([])
  })

  it('never give the same reason twice, and mostly name an animal or an element', () => {
    for (const { dates } of cases) {
      const reasons = (dates.days ?? []).map(({ why }) => why.text.en)
      expect(new Set(reasons).size).toBe(reasons.length)
    }
    const bare = everyDay.filter(([, { why }]) => !/ day/.test(why.text.en) || why.from === 'both')
    expect(bare.length / everyDay.length).toBeLessThan(0.1)
    const quarrels = everyDay.filter(([, { why }]) => /get along|no friend of/.test(why.text.en))
    expect(quarrels.length).toBeGreaterThan(60)
  })

  it.each(Object.entries(DAYS_WITH_A_NAME))(
    'asked for on %s have the next holiday in them, if there is a reason for both',
    (today, [date, label]) => {
      let [due, there] = [0, 0]
      for (const { couple, marks, dates } of cases.filter(
        ({ dates: d }) => d.from === plusDays(today, 1)
      )) {
        const sure = marks.some((mark) => sideOf(mark.get(date)!) !== null)
        const [found] = (dates.days ?? []).filter(({ from }) => from === date)
        due += Number(sure)
        there += Number(sure && Boolean(found))
        /** Without a reason it stays out, but only next to two others. */
        if (sure && !found) expect(dates.days!.length).toBeGreaterThanOrEqual(2)
        if (!found) continue
        const forFriends = date === '2027-02-14' && couple.voice === 'friends'
        expect(found.label.en).toBe(forFriends ? 'The big game, February 14' : label)
      }
      // A day that can be explained to only one of the two is not "for you two".
      expect(there / due).toBeGreaterThan(0.08)
    }
  )

  it('say nothing of Valentine’s Day to friends and family', () => {
    for (const { couple, dates } of cases.filter(({ couple: { voice } }) => voice === 'friends')) {
      expect(couple.kind).toBe('friends')
      expect(JSON.stringify(dates)).not.toMatch(/Valentine|밸런타인|Date night|둘만의/)
    }
  })

  it('name for a month only an animal that really is what the sentence says', () => {
    const count = { kind: 0, hard: 0 }
    for (const { couple, dates } of cases) {
      const text = dates.months?.why.text.en ?? ''
      for (const [, month, said] of text.matchAll(/month of the (\w+), (.+?)(?=\.(?: |$))/g)) {
        const births = [...said.matchAll(/(?:(\w+)’s|the) (\w+) (day|year)( you were both)?/g)].map(
          ([, name, animal, half, shared]) => {
            const who = shared ? [0, 1] : [couple.names.map(String).indexOf(name)]
            for (const i of who) {
              const { animal: day, yearAnimal: year } = couple.people[i]
              expect(title(half === 'day' ? day : year), text).toBe(animal)
            }
            return animal
          }
        )
        const hard = /opposite of|get along with/.test(said)
        count[hard ? 'hard' : 'kind'] += births.length
        for (const [i, half] of said.split(/ and | or /).entries()) {
          const birth = births[i] ?? ''
          if (/old partner of/.test(half)) expect(partners(month, birth), text).toBe(true)
          else if (/on the team of/.test(half)) expect(oneTeam(month, birth), text).toBe(true)
          else if (/helper animals/.test(half)) {
            const who = couple.people.filter((_, at) => half.includes(String(couple.names[at])))
            expect(
              who.some((person) => helpersOf(person).includes(month)),
              text
            ).toBe(true)
          } else if (birth) {
            expect(opposite(month, birth) || quarrel(month, birth), text).toBe(true)
          }
        }
      }
    }
    expect(count.kind).toBeGreaterThan(cases.length / 3)
    expect(count.hard).toBeGreaterThan(cases.length / 3)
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
    })
    expect(dates.days).toBeNull()
    expect(dates.good?.items.length).toBeGreaterThan(0)
    expect(cases.every(({ dates: { good } }) => good === null)).toBe(true)
  })
})
