/**
 * The mark and the reason of one date for two. The marks are our calendar's. The reason speaks of both
 * people, and a fact about somebody is only told when it points the same way as the mark of that
 * person.
 */
import { CHEONULGWIIN } from '../../sajuSynastryData'
import type { DayFor } from '../dates/dayMarks'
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
  rubs,
  sameTeamOfThree,
} from '../facts/letters'
import { rubsBirthday, yearIsSure, type PersonFacts } from '../facts/person'
import {
  AGAIN_TOO,
  CALENDAR_BOTH,
  CALENDAR_ONE,
  CALENDAR_OPEN,
  DAY_HOW,
  DAY_FACT,
  DAY_FACT_TOO,
  DAY_IS,
  DAY_MARK,
  DRAINS_DAY,
  FEEDS_DAY,
  HOLDS_DAY,
  NOTHING_FIRST,
  NOTHING_FOR_BOTH,
  NOTHING_TOO,
  OPPOSITE_TOO,
  SAME_ANIMAL_TOO,
  WHY_DAY,
  YOU_BOTH,
  type DayFactKind,
  type HardFact,
} from '../text/days'
import { bi, fill, fillPart, joined, withArticle, type Row } from '../text/fill'
import type { Bi, IsoDate, Who, Why } from '../types'
import { hold, otherOf, type Couple } from './couple'
import { reason, wordsIn } from './reason'

const BOTH = [0, 1] as const
const MOST_WORDS = 30
/** A third Horse day in one report is one too many. */
const MOST_OF_ONE_ANIMAL = 2

/** What the calendar says about a day for one person. Null: no mark there, some for and some against. */
export type Side = 'good' | 'fine' | 'slow' | null
export type Sides = readonly [Side, Side]

const sideOf = ({ good, usable, easy }: DayFor): Side =>
  good ? 'good' : usable ? 'fine' : easy ? 'slow' : null
export const sidesOf = ([a, b]: readonly [DayFor, DayFor]): Sides => [sideOf(a), sideOf(b)]

type Standing = { mark: keyof typeof DAY_MARK; A: Who } | null
const RANK: Readonly<Record<NonNullable<Side>, number>> = { good: 2, fine: 1, slow: 0 }

/** Which row of the marks it is, and who has it better. Null when neither of the two is sure. */
function standing([a, b]: Sides): Standing {
  if (a && b) {
    if (a === b) return { mark: `${a}Both`, A: 0 }
    const A: Who = RANK[a] > RANK[b] ? 0 : 1
    return { mark: a === 'slow' || b === 'slow' ? 'better' : 'goodAndFine', A }
  }
  if (a) return { mark: `${a}One`, A: 0 }
  return b && { mark: `${b}One`, A: 1 }
}

/** "Good for both". Null when the calendar isn't sure about either of the two. */
export function markOf(couple: Couple, sides: Sides): Bi | null {
  const found = standing(sides)
  if (!found) return null
  return fill(DAY_MARK[found.mark], hold(couple, { A: found.A, B: otherOf(found.A) }))
}

/* --------------------------------------------------- the letters of a day -- */

export const STRENGTH: Readonly<Record<DayFactKind, number>> = {
  partnerDay: 5,
  helper: 5,
  acrossDay: 5,
  oddsDay: 4,
  teamDay: 4,
  partnerYear: 4,
  feeds: 4,
  holds: 4,
  favors: 3,
  weighs: 3,
  teamYear: 3,
  acrossYear: 3,
  oddsYear: 2,
  drains: 2,
}
const HARD: readonly DayFactKind[] = [
  'acrossDay',
  'acrossYear',
  'oddsDay',
  'oddsYear',
  'holds',
  'drains',
  'weighs',
] satisfies HardFact[]
export const isHard = (kind: DayFactKind): kind is HardFact => HARD.includes(kind)
/** Read from the element of the day. All the others read its animal. */
const BY_ELEMENT: readonly DayFactKind[] = ['feeds', 'favors', 'holds', 'drains', 'weighs']

export interface DayFact {
  kind: DayFactKind
  day: DayLetters
  who: Who | 'both'
  /** The animal or the element of the birthday it is about. */
  Y: Bi
  strength: number
}

/** "Rat and Rabbit don't get along" is not for a pair where one is the Rat and one the Rabbit. */
const hasAnimal = (person: PersonFacts, branch: string) =>
  person.day.branch === branch || (yearIsSure(person) && person.year.branch === branch)

/**
 * What an animal does for or against one birthday, by its day and its year. A kind tie is left out
 * where the same animal rubs the other half of that birthday.
 */
export function animalFacts(
  { people }: Couple,
  who: Who,
  branch: string
): Array<{ kind: DayFactKind; Y: Bi }> {
  const person = people[who]
  const animal = ANIMAL_NAME[person.animal]
  const odds = !hasAnimal(people[otherOf(who)], branch)
  const kindly = !rubsBirthday(person, branch)
  const found: Array<{ kind: DayFactKind; Y: Bi }> = []

  const tie = animalTie(branch, person.day.branch)
  if (kindly && tie === 'partner') found.push({ kind: 'partnerDay', Y: animal })
  if (kindly && tie === 'team') found.push({ kind: 'teamDay', Y: animal })
  if (tie === 'across') found.push({ kind: 'acrossDay', Y: animal })
  if (odds && !tie && atOdds(branch, person.day.branch)) found.push({ kind: 'oddsDay', Y: animal })
  if (kindly && (CHEONULGWIIN[person.day.stem] ?? []).includes(branch)) {
    found.push({ kind: 'helper', Y: animal })
  }
  if (yearIsSure(person)) {
    const yearTie = animalTie(branch, person.year.branch)
    const Y = ANIMAL_NAME[ANIMAL_OF_BRANCH[person.year.branch]]
    if (kindly && yearTie === 'partner') found.push({ kind: 'partnerYear', Y })
    if (kindly && yearTie === 'team') found.push({ kind: 'teamYear', Y })
    if (yearTie === 'across') found.push({ kind: 'acrossYear', Y })
    if (odds && !yearTie && atOdds(branch, person.year.branch)) found.push({ kind: 'oddsYear', Y })
  }
  return found
}

/**
 * Everything the letters of a day do for or against one person. An element only counts the way our
 * calendar counts it for this chart, and that takes a birth time.
 */
function factsFor(couple: Couple, who: Who, day: DayLetters): DayFact[] {
  const person = couple.people[who]
  const element = elementOfStem(person.day.stem)
  const found = animalFacts(couple, who, day.branch)
  const add = (kind: DayFactKind) => found.push({ kind, Y: ELEMENT_NAME[element] })
  if (person.helps.includes(day.element)) add(FEEDS[day.element] === element ? 'feeds' : 'favors')
  if (person.presses.includes(day.element)) {
    if (holds(day.element, element)) add('holds')
    else add(FEEDS[element] === day.element ? 'drains' : 'weighs')
  }
  return found.map(({ kind, Y }) => ({ kind, Y, day, who, strength: STRENGTH[kind] }))
}

/** Their sentence doesn't name what the birthday is, so it is the same for a Fire and a Wood day. */
const WITHOUT_BIRTHDAY: readonly DayFactKind[] = ['helper', 'favors', 'weighs']
const isSame = (p: DayFact, q: DayFact) =>
  p.kind === q.kind && (WITHOUT_BIRTHDAY.includes(p.kind) || p.Y.en === q.Y.en)
/** "Good for Ana, fine for Ben": nothing kind is told that is true of Ben. Why isn't it good for him? */
const kindToTheOther = (couple: Couple, sides: Sides, day: DayLetters): DayFact[] => {
  const found = standing(sides)
  if (found?.mark !== 'goodAndFine') return []
  return factsFor(couple, otherOf(found.A), day).filter(({ kind }) => !isHard(kind))
}

/** Only facts that agree with the mark of the person. What is true of both is told once. */
export function agreeingFacts(couple: Couple, day: DayLetters, sides: Sides): DayFact[] {
  const not = kindToTheOther(couple, sides, day)
  const own = BOTH.map((who) =>
    factsFor(couple, who, day).filter(
      (fact) =>
        sides[who] !== null &&
        isHard(fact.kind) === (sides[who] === 'slow') &&
        !not.some((other) => isSame(other, fact))
    )
  )
  const same = (fact: DayFact) => own[1].find((other) => isSame(fact, other))
  const shared = own[0].filter(same)
  return [
    ...shared.map((fact): DayFact => ({ ...fact, who: 'both', strength: fact.strength + 4 })),
    ...own[0].filter((fact) => !shared.includes(fact)),
    ...own[1].filter((fact) => !shared.some((one) => same(one) === fact)),
  ]
}

/**
 * True when the animal of the day has nothing against a birthday, for a good or a fine day, or is no
 * help to it, for a slow one, and the element of the day doesn't say the opposite.
 */
function isClear(couple: Couple, who: Who, day: DayLetters, side: Side): boolean {
  const person = couple.people[who]
  if (!side || !yearIsSure(person) || day.branch === person.day.branch) return false
  const element = elementOfStem(person.day.stem)
  if (side === 'slow') {
    const kindly =
      (CHEONULGWIIN[person.day.stem] ?? []).includes(day.branch) ||
      [person.day.branch, person.year.branch].some(
        (own) => sameTeamOfThree(day.branch, own) || animalTie(day.branch, own) === 'partner'
      )
    return !kindly && !factsFor(couple, who, day).some(({ kind }) => !isHard(kind))
  }
  const pressed = person.timeKnown
    ? person.presses.includes(day.element)
    : holds(day.element, element)
  return !pressed && !rubsBirthday(person, day.branch)
}

/* ------------------------------------------------------------- the reason -- */

/** What this report has told already, so that five dates don't give one reason five times. */
export class Told {
  private readonly times = new Map<string, number>()
  private readonly dates = new Map<string, Set<IsoDate>>()
  private readonly people = new Set<Who>()
  private readonly sentences = new Set<string>()
  /** Whether a date has said already that every day has an animal and an element. */
  explained = false

  private static key = ({ kind, day, who }: DayFact) =>
    `${kind}.${BY_ELEMENT.includes(kind) ? day.element : day.animal}.${who}`

  timesOf = (fact: DayFact) => this.times.get(Told.key(fact)) ?? 0
  /** On how many dates the report spoke of a Horse day already, whatever it said about it. */
  daysNamed = (fact: DayFact) => this.dates.get(nameOf(fact).en)?.size ?? 0
  isNewPerson = ({ who }: DayFact) => who !== 'both' && !this.people.has(who)

  add(fact: DayFact) {
    this.times.set(Told.key(fact), this.timesOf(fact) + 1)
    const { en } = nameOf(fact)
    this.dates.set(en, (this.dates.get(en) ?? new Set()).add(fact.day.date))
    for (const who of BOTH) if (fact.who === 'both' || fact.who === who) this.people.add(who)
  }

  /** "Ana was born in a Rat year." is true of two dates, and one of them says it. */
  isNewSentence = ({ en }: Bi) => !this.sentences.has(en)
  addSentence = ({ en }: Bi) => this.sentences.add(en)

  /** The rows of a list one after the other, and then from the first one again. */
  next(name: string, rows: readonly Row[]): Row {
    const used = this.times.get(name) ?? 0
    this.times.set(name, used + 1)
    return rows[used % rows.length]
  }
}

const capital = ({ en, ko }: Bi): Bi => ({ en: en.charAt(0).toUpperCase() + en.slice(1), ko })
const nameOf = ({ kind, day }: DayFact): Bi =>
  BY_ELEMENT.includes(kind) ? capital(ELEMENT_NAME[day.element]) : ANIMAL_NAME[day.animal]

function holesOf(couple: Couple, fact: DayFact) {
  const { kind, day, who, Y } = fact
  const Z = nameOf(fact)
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

function sayFact(couple: Couple, fact: DayFact, told: Told): Bi {
  const holes = holesOf(couple, fact)
  const i = fillPart(DAY_IS[told.daysNamed(fact) > 0 ? 'again' : 'first'], holes)
  const which = told.timesOf(fact) > 0 ? 'again' : fact.who === 'both' ? 'both' : 'one'
  return fillPart(DAY_FACT[fact.kind][which], { ...holes, i })
}

/** "Rabbit and Rat don't get along" stands for the day and for the year somebody was born. */
const tieOf = ({ kind }: DayFact) => kind.replace(/Day$|Year$/, '')

/** The other one's own fact about the day that `before` just spoke of. */
function sayFactToo(couple: Couple, fact: DayFact, before: DayFact, told: Told): Bi {
  const which = nameOf(fact).en === nameOf(before).en ? 'same' : 'also'
  if (told.timesOf(fact) > 0) {
    return fill(AGAIN_TOO[isHard(fact.kind) ? 'hard' : 'kind'][which], holesOf(couple, fact))
  }
  if (tieOf(fact) !== fact.kind && tieOf(fact) === tieOf(before) && fact.Y.en === before.Y.en) {
    const row = SAME_ANIMAL_TOO[fact.kind.endsWith('Day') ? 'day' : 'year']
    return fill(row, holesOf(couple, fact))
  }
  if (fact.kind === 'favors' && before.kind === 'weighs') {
    return fill(OPPOSITE_TOO.favors, holesOf(couple, fact))
  }
  if (fact.kind === 'weighs' && before.kind === 'favors') {
    return fill(OPPOSITE_TOO.weighs, holesOf(couple, fact))
  }
  const J: Bi = { en: '', ko: tieOf(fact) === tieOf(before) ? '도' : '는' }
  return fill(DAY_FACT_TOO[fact.kind][which], { ...holesOf(couple, fact), J })
}

/** "Good for Ana, fine for Ben" is explained by what the day does for Ana alone. */
const mustSpeakOf = (sides: Sides): Who | null => {
  const found = standing(sides)
  return found?.mark === 'goodAndFine' ? found.A : null
}

/**
 * How well the letters of a day explain its marks: 4 with a fact for each of the two, 3 with a fact
 * for one and nothing against it for the other, 2 with nothing against it for both. Below that
 * somebody is left without a reason.
 */
export function explained(couple: Couple, day: DayLetters, sides: Sides): number {
  const facts = agreeingFacts(couple, day, sides)
  const must = mustSpeakOf(sides)
  if (must !== null && !facts.some(({ who }) => who === must)) return 0
  if (kindToTheOther(couple, sides, day).length > 0) return 1
  const points = BOTH.filter((who) => sides[who]).map((who) =>
    facts.some((fact) => fact.who === who || fact.who === 'both')
      ? 2
      : isClear(couple, who, day, sides[who])
        ? 1
        : 0
  )
  if (points.length < 2) return Math.min(1, ...points)
  return points.includes(0) ? Math.min(1, Math.max(...points)) : points[0] + points[1]
}

/** One reason for one day, a half sentence for each of the two. */
export function whyDay(couple: Couple, day: DayLetters, sides: Sides, told: Told): Why {
  const { mark, A } = standing(sides)!
  const must = mustSpeakOf(sides)
  const facts = agreeingFacts(couple, day, sides).filter(
    (fact) => told.daysNamed(fact) < MOST_OF_ONE_ANIMAL
  )
  const worth = (fact: DayFact) =>
    fact.strength +
    (told.isNewPerson(fact) ? 3 : 0) +
    (mark === 'better' && fact.who === A ? 2 : 0) -
    20 * told.timesOf(fact) -
    3 * told.daysNamed(fact)
  const byWorth = (p: DayFact, q: DayFact) => worth(q) - worth(p)
  const how = told.explained ? undefined : DAY_HOW
  const why = (...parts: Bi[]) => {
    told.explained = true
    return reason(WHY_DAY, { s: joined(...parts) }, 'saju', { how })
  }
  const not = kindToTheOther(couple, sides, day)
  const clear = (who: Who) => !(not.length && who !== must) && isClear(couple, who, day, sides[who])
  const which = (who: Who) => (sides[who] === 'slow' ? 'kind' : 'hard')
  const X = ANIMAL_NAME[day.animal]
  const animal = { x: withArticle(X), X }
  const birthAnimal = (who: Who) => ANIMAL_NAME[couple.people[who].animal]

  /** The one without a fact of their own, behind what was said about the other one. */
  const theOther = (who: Who, before: DayFact | null): Bi => {
    const N = hold(couple, { N: who })
    const side = sides[who]
    if (side === null) return fill(told.next('open', CALENDAR_OPEN), N)
    /** "Nothing against" would be too little for an animal that is on somebody's side. */
    if (clear(who) && !facts.some((one) => one.who === who)) {
      const row = before && BY_ELEMENT.includes(before.kind) ? 'also' : 'same'
      const nothing = fill(NOTHING_TOO[which(who)][row], { ...animal, ...N, Y: birthAnimal(who) })
      if (told.isNewSentence(nothing)) {
        told.addSentence(nothing)
        return nothing
      }
    }
    return fill(told.next(`one.${side}`, CALENDAR_ONE[side]), N)
  }

  const tell = (one: DayFact): Why => {
    const sentence = sayFact(couple, one, told)
    told.add(one)
    return why(sentence)
  }

  const [fact] = facts.filter(({ who }) => must === null || who === must).sort(byWorth)
  if (fact) {
    if (fact.who === 'both') return tell(fact)
    const first = sayFact(couple, fact, told)
    const other = otherOf(fact.who)
    /** The new ones come first: `byWorth` puts what was told already behind them. */
    for (const more of facts.filter(({ who }) => who === other).sort(byWorth)) {
      const second = sayFactToo(couple, more, fact, told)
      if (!told.isNewSentence(second)) continue
      if (wordsIn(`${first.en} ${second.en}`) >= MOST_WORDS) continue
      told.add(fact)
      told.add(more)
      told.addSentence(second)
      return why(first, second)
    }
    /** True of both and told before: better once more than a weaker word for one of the two. */
    const shared = facts.find(({ who }) => who === 'both')
    if (shared) return tell(shared)
    told.add(fact)
    return why(first, theOther(other, fact))
  }

  if (must === null) {
    if (clear(0) && clear(1) && which(0) === which(1)) {
      const [Y, Z] = BOTH.map(birthAnimal)
      const row = NOTHING_FOR_BOTH[which(0)][Y === Z ? 'same' : 'two']
      return why(fillPart(row, { ...animal, ...hold(couple, { A: 0, B: 1 }), Y, Z }))
    }
    const who = BOTH.find(clear)
    if (who !== undefined) {
      const holes = { ...animal, ...hold(couple, { N: who }), Y: birthAnimal(who) }
      return why(fillPart(NOTHING_FIRST[which(who)], holes), theOther(otherOf(who), null))
    }
  }
  const plain = told.next(`${mark}.${A}`, CALENDAR_BOTH[mark])
  const s = fillPart(plain, hold(couple, { A, B: otherOf(A) }))
  return reason(WHY_DAY, { s }, 'both')
}
