/**
 * The mark and the reason of one date for two. The marks are our calendar's. A fact about somebody is
 * only told when it points the same way as the mark of that person.
 */
import { CHEONULGWIIN } from '../../sajuSynastryData'
import type { DayFor } from '../dates/dayMarks'
import { weekdayName } from '../dates/labels'
import type { DayLetters } from '../dates/letters'
import {
  ANIMAL_NAME,
  ANIMAL_OF_BRANCH,
  animalTie,
  atOdds,
  elementOfStem,
  ELEMENT_NAME,
  FEEDS,
  holds,
  sameTeamOfThree,
} from '../facts/letters'
import { yearIsSure } from '../facts/person'
import {
  CALENDAR_BOTH,
  CALENDAR_OPEN,
  DAY_HOW,
  CALENDAR_SAYS,
  DAY_FACT,
  DAY_FACT_TOO,
  DAY_IS,
  DAY_MARK,
  DRAINS_DAY,
  FEEDS_DAY,
  HOLDS_DAY,
  NOTHING_FIRST,
  NOTHING_FOR_BOTH,
  NOTHING_THERE,
  WHY_DAY,
  YOU_BOTH,
  type DayFactKind,
  type HardFact,
} from '../text/days'
import { bi, fill, fillPart, joined, withArticle, type Row } from '../text/fill'
import type { Bi, Who, Why } from '../types'
import { hold, otherOf, type Couple } from './couple'
import { reason, wordsIn } from './reason'

const BOTH = [0, 1] as const
const MOST_WORDS = 30

/** What the calendar says about a day, or a few days, for one person. Null: it isn't sure. */
export type Side = 'good' | 'fine' | 'slow' | null

export interface Sides {
  sides: readonly [Side, Side]
  /** Marked "take it easy" and not "uneven", on every one of the days. */
  easy: readonly [boolean, boolean]
}

const sideOf = ({ good, usable, uneasy }: DayFor): Side =>
  good ? 'good' : usable ? 'fine' : uneasy ? 'slow' : null

/** For a few days in a row only what is true of all of them. */
export function sidesOf(days: ReadonlyArray<readonly [DayFor, DayFor]>): Sides {
  const side = (who: Who) => {
    const [first, ...others] = days.map((day) => sideOf(day[who]))
    return others.every((one) => one === first) ? first : null
  }
  const easy = (who: Who) => days.every((day) => day[who].easy)
  return { sides: [side(0), side(1)], easy: [easy(0), easy(1)] }
}

type Standing = { mark: keyof typeof DAY_MARK; A: Who } | null
const RANK: Readonly<Record<NonNullable<Side>, number>> = { good: 2, fine: 1, slow: 0 }

/** Which row of the marks it is, and who has it better. Null when neither of the two is sure. */
function standing({ sides: [a, b] }: Sides): Standing {
  if (a && b) {
    if (a === b) return { mark: `${a}Both`, A: 0 }
    const A: Who = RANK[a] > RANK[b] ? 0 : 1
    return { mark: a === 'slow' || b === 'slow' ? 'better' : 'goodAndFine', A }
  }
  if (a) return { mark: `${a}One`, A: 0 }
  return b && { mark: `${b}One`, A: 1 }
}

/** "Good for both". Null when the calendar isn't sure about either of the two. */
export function markOf(couple: Couple, marks: Sides): Bi | null {
  const found = standing(marks)
  if (!found) return null
  return fill(DAY_MARK[found.mark], hold(couple, { A: found.A, B: otherOf(found.A) }))
}

/* --------------------------------------------------- the letters of a day -- */

const STRENGTH: Readonly<Record<DayFactKind, number>> = {
  partnerDay: 5,
  helper: 5,
  acrossDay: 5,
  oddsDay: 4,
  teamDay: 4,
  partnerYear: 4,
  feeds: 3,
  holds: 3,
  teamYear: 3,
  acrossYear: 2,
  oddsYear: 2,
  sameElement: 2,
  drains: 1,
}
const HARD: readonly DayFactKind[] = [
  'acrossDay',
  'acrossYear',
  'oddsDay',
  'oddsYear',
  'holds',
  'drains',
] satisfies HardFact[]
/** Read from the element of the day. All the others read its animal. */
const BY_ELEMENT: readonly DayFactKind[] = ['feeds', 'sameElement', 'holds', 'drains']

export interface DayFact {
  kind: DayFactKind
  day: DayLetters
  who: Who | 'both'
  /** The animal or the element of the birthday it is about. */
  Y: Bi
  strength: number
}

/** "Rat and Rabbit don't get along" is not for a pair where one is the Rat and one the Rabbit. */
const hasAnimal = (person: Couple['people'][number], { branch }: DayLetters) =>
  person.day.branch === branch || (yearIsSure(person) && person.year.branch === branch)

/** Everything the letters of a day do for or against one person. */
function factsFor({ people }: Couple, who: Who, day: DayLetters): DayFact[] {
  const person = people[who]
  const element = elementOfStem(person.day.stem)
  const animal = ANIMAL_NAME[person.animal]
  const found: DayFact[] = []
  const add = (kind: DayFactKind, Y: Bi) =>
    found.push({ kind, day, who, Y, strength: STRENGTH[kind] })

  const tie = animalTie(day.branch, person.day.branch)
  if (tie === 'partner') add('partnerDay', animal)
  if (tie === 'team') add('teamDay', animal)
  if (tie === 'across') add('acrossDay', animal)
  const odds = !hasAnimal(people[otherOf(who)], day)
  if (odds && !tie && atOdds(day.branch, person.day.branch)) add('oddsDay', animal)
  if ((CHEONULGWIIN[person.day.stem] ?? []).includes(day.branch)) add('helper', animal)
  if (yearIsSure(person)) {
    const yearTie = animalTie(day.branch, person.year.branch)
    const yearAnimal = ANIMAL_NAME[ANIMAL_OF_BRANCH[person.year.branch]]
    if (yearTie === 'partner') add('partnerYear', yearAnimal)
    if (yearTie === 'team') add('teamYear', yearAnimal)
    if (yearTie === 'across') add('acrossYear', yearAnimal)
    if (odds && !yearTie && atOdds(day.branch, person.year.branch)) add('oddsYear', yearAnimal)
  }
  if (FEEDS[day.element] === element) add('feeds', ELEMENT_NAME[element])
  if (day.element === element) add('sameElement', ELEMENT_NAME[element])
  if (holds(day.element, element)) add('holds', ELEMENT_NAME[element])
  if (FEEDS[element] === day.element) add('drains', ELEMENT_NAME[element])
  return found
}

/** Only facts that agree with the mark of the person. What is true of both is told once. */
export function agreeingFacts(couple: Couple, day: DayLetters, { sides }: Sides): DayFact[] {
  const own = BOTH.map((who) =>
    factsFor(couple, who, day).filter(({ kind }) => {
      const side = sides[who]
      return side !== null && HARD.includes(kind) === (side === 'slow')
    })
  )
  const same = (fact: DayFact) =>
    own[1].find(({ kind, Y }) => kind === fact.kind && (kind === 'helper' || Y.en === fact.Y.en))
  const shared = own[0].filter(same)
  return [
    ...shared.map((fact): DayFact => ({ ...fact, who: 'both', strength: fact.strength + 4 })),
    ...own[0].filter((fact) => !shared.includes(fact)),
    ...own[1].filter((fact) => !shared.some((one) => same(one) === fact)),
  ]
}

/* ------------------------------------------------------------- the reason -- */

/** What this report has told already, so that five dates don't give one reason five times. */
export class Told {
  private readonly times = new Map<string, number>()
  private readonly people = new Set<Who>()
  /** Whether a date has said already that every day has an animal and an element. */
  explained = false

  private static key = ({ kind, day, who }: DayFact) =>
    `${kind}.${BY_ELEMENT.includes(kind) ? day.element : day.animal}.${who}`

  timesOf = (fact: DayFact) => this.times.get(Told.key(fact)) ?? 0
  /** How often the report spoke of a Horse day already, whatever it said about it. */
  daysNamed = (fact: DayFact) => this.times.get(nameOf(fact).en) ?? 0
  isNewPerson = ({ who }: DayFact) => who !== 'both' && !this.people.has(who)

  add(fact: DayFact) {
    this.times.set(Told.key(fact), this.timesOf(fact) + 1)
    this.times.set(nameOf(fact).en, this.daysNamed(fact) + 1)
    for (const who of BOTH) if (fact.who === 'both' || fact.who === who) this.people.add(who)
  }

  /** The first row of a list that wasn't used yet. */
  next(name: string, rows: readonly Row[]): Row | null {
    const used = this.times.get(name) ?? 0
    this.times.set(name, used + 1)
    return rows[used] ?? null
  }
}

const capital = ({ en, ko }: Bi): Bi => ({ en: en.charAt(0).toUpperCase() + en.slice(1), ko })
const nameOf = ({ kind, day }: DayFact): Bi =>
  BY_ELEMENT.includes(kind) ? capital(ELEMENT_NAME[day.element]) : ANIMAL_NAME[day.animal]

function holesOf(couple: Couple, { kind, day, who, Y }: DayFact, Z: Bi) {
  return {
    ...(who === 'both' ? { N: bi(YOU_BOTH) } : hold(couple, { N: who })),
    z: withArticle(Z),
    Z,
    X: Z,
    Y,
    y: withArticle(Y),
    W: capital(Y),
    w: withArticle(capital(Y)),
    ...(kind === 'feeds' && { F: bi(FEEDS_DAY[day.element]) }),
    ...(kind === 'holds' && { F: bi(HOLDS_DAY[day.element]) }),
    ...(kind === 'drains' && { F: bi(DRAINS_DAY[day.element]) }),
  }
}

/** `span`: one of a few days in a row, so the weekday says which one. */
function sayFact(couple: Couple, fact: DayFact, told: Told, span: boolean, first: boolean): Bi {
  const { kind, day, who } = fact
  const again = told.timesOf(fact) > 0
  const another = told.daysNamed(fact) > 0
  const holes = holesOf(couple, fact, nameOf(fact))
  const is = DAY_IS[`${another ? 'again' : 'first'}${span ? 'Of' : ''}` as const]
  const i = fillPart(is, { ...holes, D: weekdayName(day.date) })
  const row = DAY_FACT[kind][again ? 'again' : who === 'both' ? 'both' : 'one']
  return (first ? fillPart : fill)(row, { ...holes, i })
}

/** The other one's own fact about the day that `before` just spoke of. */
function sayFactToo(couple: Couple, fact: DayFact, before: DayFact): Bi {
  const Z = nameOf(fact)
  return fill(
    DAY_FACT_TOO[fact.kind][Z.en === nameOf(before).en ? 'same' : 'also'],
    holesOf(couple, fact, Z)
  )
}

function sayOpen(couple: Couple, who: Who, told: Told): Bi | null {
  const row = told.next(`open.${who}`, CALENDAR_OPEN)
  return row && fill(row, hold(couple, { N: who }))
}

/**
 * Which kind of fact is missing for one person on all of these days: nothing hard on a good or a fine
 * day, nothing kind on a slow one. Null when there is some, or when the birth year isn't sure.
 */
function lacks(couple: Couple, who: Who, days: DayLetters[], side: Side): 'hard' | 'kind' | null {
  if (!side || !yearIsSure(couple.people[who])) return null
  const what = side === 'slow' ? 'kind' : 'hard'
  const { day: ofDay, year: ofYear } = couple.people[who]
  const near = ({ branch }: DayLetters) =>
    sameTeamOfThree(branch, ofDay.branch) || sameTeamOfThree(branch, ofYear.branch)
  if (what === 'kind' && days.some(near)) return null
  const rubs = ({ branch }: DayLetters) =>
    atOdds(branch, ofDay.branch) || atOdds(branch, ofYear.branch)
  if (what === 'hard' && days.some(rubs)) return null
  const facts = days.flatMap((day) => factsFor(couple, who, day))
  return facts.some(({ kind }) => HARD.includes(kind) === (what === 'hard')) ? null : what
}

/** Why it is marked like that for one person. Null when every wording was used. */
function sayMark(
  couple: Couple,
  who: Who,
  days: DayLetters[],
  { sides, easy }: Sides,
  told: Told,
  too: boolean
) {
  const side = sides[who]
  if (!side) return sayOpen(couple, who, told)
  /** The mark stands above already, so a reason comes first and the calendar only after it. */
  const missing = days.length === 1 && lacks(couple, who, days, side)
  const nothing = missing && told.next(`nothing.${missing}`, NOTHING_THERE[missing])
  if (nothing) return fill(nothing, hold(couple, { N: who }))
  const kind = side === 'slow' ? (easy[who] ? 'easy' : 'open') : side
  const way = too ? 'too' : 'but'
  const row = told.next(`${kind}.${way}.${who}`, CALENDAR_SAYS[kind][way])
  return row && fill(row, hold(couple, { N: who }))
}

const spoken = (parts: Array<Bi | null>) => ({
  s: joined(...parts.filter((part) => part !== null)),
})

/** Without a fact that agrees with the marks, the marks themselves are the reason. */
function whyMarks(couple: Couple, days: DayLetters[], marks: Sides, told: Told): Why {
  const { mark, A } = standing(marks)!
  const missing = BOTH.map((who) => lacks(couple, who, days, marks.sides[who]))
  const single = days.length === 1
  const Z = ANIMAL_NAME[days[0].animal]
  const holes = { z: withArticle(Z), Z }
  const how = single && !told.explained ? DAY_HOW : undefined
  if (missing[0] && missing[0] === missing[1] && (single || missing[0] === 'kind')) {
    const nothing = told.next(
      `both.${missing[0]}`,
      NOTHING_FOR_BOTH[single ? missing[0] : 'kindOf']
    )
    if (nothing) {
      if (single) told.explained = true
      return reason(WHY_DAY, spoken([fillPart(nothing, holes)]), 'saju', { how })
    }
  }
  const N = BOTH.find((who) => missing[who]) ?? 0
  const without = single && missing[N]
  const row = without && told.next(`first.${without}`, [NOTHING_FIRST[without]])
  if (row) {
    told.explained = true
    const [own, others] = [marks.sides[N], marks.sides[otherOf(N)]]
    const too = own === others || (own === 'good' && others === 'fine')
    const first = fillPart(row, { ...holes, ...hold(couple, { N }) })
    const second = sayMark(couple, otherOf(N), days, marks, told, too)
    return reason(WHY_DAY, spoken([first, second]), 'saju', { how })
  }
  const B = otherOf(A)
  const rows: readonly Row[] = CALENDAR_BOTH[mark]
  const plain = told.next(`${mark}.${A}`, rows) ?? rows[0]
  const said = fillPart(plain, hold(couple, { A, B }))
  const open = marks.sides[B] ? null : sayOpen(couple, B, told)
  return reason(WHY_DAY, spoken([said, open]), 'both')
}

/** One reason for one day, or for a few days in a row. */
export function whyDay(couple: Couple, days: DayLetters[], marks: Sides, told: Told): Why {
  /** A third Horse day is one too many. */
  const facts = days
    .flatMap((day) => agreeingFacts(couple, day, marks))
    .filter((fact) => told.daysNamed(fact) < 2)
  const found = standing(marks)
  const ahead = found && /better|goodAndFine/.test(found.mark) ? found.A : null
  const worth = (fact: DayFact) =>
    fact.strength +
    (told.isNewPerson(fact) ? 3 : 0) +
    (fact.who === ahead ? 2 : 0) -
    20 * told.timesOf(fact) -
    3 * told.daysNamed(fact)
  const [fact] = [...facts].sort((p, q) => worth(q) - worth(p))
  if (!fact) return whyMarks(couple, days, marks, told)
  const how = told.explained ? undefined : DAY_HOW
  told.explained = true
  const why = (...parts: Array<Bi | null>) => reason(WHY_DAY, spoken(parts), 'saju', { how })

  const span = days.length > 1
  const first = sayFact(couple, fact, told, span, true)
  told.add(fact)
  if (fact.who === 'both') return why(first)

  /** The other one has a reason, too. Only without one it is what the calendar marks. */
  const other = otherOf(fact.who)
  const theirs = facts
    .filter((one) => one.who === other && !told.timesOf(one))
    .sort((p, q) => worth(q) - worth(p))
  for (const more of theirs) {
    const sameDay = more.day.date === fact.day.date
    const second = sameDay
      ? sayFactToo(couple, more, fact)
      : sayFact(couple, more, told, span, false)
    if (wordsIn(`${first.en} ${second.en}`) >= MOST_WORDS) continue
    told.add(more)
    return why(first, second)
  }
  const [own, others] = [marks.sides[fact.who], marks.sides[other]]
  const too = own === others || (own === 'good' && others === 'fine')
  return why(first, sayMark(couple, other, days, marks, told, too))
}
