/**
 * The mark and the reason of one date for two. The marks are our calendar's. A fact about somebody is
 * only told when it points the same way as the mark of that person.
 */
import { BRANCH_HAE, BRANCH_PA, CHEONULGWIIN } from '../../sajuSynastryData'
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
  DAY_FACT,
  DAY_FACT_TOO,
  DAY_IS,
  DAY_MARK,
  DRAINS_DAY,
  FEEDS_DAY,
  HOLDS_DAY,
  NOTHING_FIRST,
  NOTHING_FOR_BOTH,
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

/** What the calendar says about a day, or a few days, for one person. Null: it isn't sure. */
export type Side = 'good' | 'fine' | 'slow' | null

export interface Sides {
  sides: readonly [Side, Side]
}

const sideOf = ({ good, usable, uneasy }: DayFor): Side =>
  good ? 'good' : usable ? 'fine' : uneasy ? 'slow' : null

/** For a few days in a row only what is true of all of them. */
export function sidesOf(days: ReadonlyArray<readonly [DayFor, DayFor]>): Sides {
  const side = (who: Who) => {
    const [first, ...others] = days.map((day) => sideOf(day[who]))
    return others.every((one) => one === first) ? first : null
  }
  return { sides: [side(0), side(1)] }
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

/** Two animals that rub each other in any of the ways our calendar counts. */
export const rubs = (a: string, b: string) =>
  animalTie(a, b) === 'across' || atOdds(a, b) || BRANCH_HAE[a] === b || BRANCH_PA[a] === b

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
  /** A helper that rubs the birthday itself is no reason: another date would say the opposite. */
  const mixed = rubs(day.branch, person.day.branch) || rubs(day.branch, person.year.branch)
  if (!mixed && (CHEONULGWIIN[person.day.stem] ?? []).includes(day.branch)) add('helper', animal)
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

/** `span`: one or both of two days in a row, so the weekdays say which. */
function sayFact(
  couple: Couple,
  fact: DayFact,
  told: Told,
  span: readonly DayLetters[] | null,
  first: boolean
): Bi {
  const { kind, who } = fact
  const again = told.timesOf(fact) > 0
  const another = told.daysNamed(fact) > 0
  const holes = holesOf(couple, fact, nameOf(fact))
  const is =
    span?.length === 2
      ? DAY_IS.bothOf
      : DAY_IS[`${another ? 'again' : 'first'}${span ? 'Of' : ''}` as const]
  const [D, E] = (span ?? []).map(({ date }) => weekdayName(date))
  const i = fillPart(is, { ...holes, ...(D && { D }), ...(E && { E }) })
  const row = DAY_FACT[kind][again ? 'again' : who === 'both' ? 'both' : 'one']
  return (first ? fillPart : fill)(row, { ...holes, i })
}

/** "Rabbit and Rat don't get along" stands for the day and for the year somebody was born. */
const tieOf = ({ kind }: DayFact) => kind.replace(/Day$|Year$/, '')

/** The other one's own fact about the day that `before` just spoke of. */
function sayFactToo(couple: Couple, fact: DayFact, before: DayFact): Bi {
  const Z = nameOf(fact)
  if (tieOf(fact) !== fact.kind && tieOf(fact) === tieOf(before) && fact.Y.en === before.Y.en) {
    const row = SAME_ANIMAL_TOO[fact.kind.endsWith('Day') ? 'day' : 'year']
    return fill(row, holesOf(couple, fact, Z))
  }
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
 * Which kind of fact is missing for one person that day: nothing hard on a good or a fine day,
 * nothing kind on a slow one. Null when there is some, or when the birth year isn't sure.
 */
function lacks(couple: Couple, who: Who, day: DayLetters, side: Side): 'hard' | 'kind' | null {
  if (!side || !yearIsSure(couple.people[who])) return null
  const what = side === 'slow' ? 'kind' : 'hard'
  const { day: ofDay, year: ofYear } = couple.people[who]
  const births = [ofDay.branch, ofYear.branch]
  if (what === 'kind' && births.some((branch) => sameTeamOfThree(day.branch, branch))) return null
  if (what === 'hard' && births.some((branch) => rubs(day.branch, branch))) return null
  const facts = factsFor(couple, who, day)
  return facts.some(({ kind }) => HARD.includes(kind) === (what === 'hard')) ? null : what
}

const spoken = (parts: Array<Bi | null>) => ({
  s: joined(...parts.filter((part) => part !== null)),
})

/**
 * Without a fact that agrees with the marks: nothing in the letters is against the day, or for it.
 * Where even that isn't true, only what the calendar marks is left to say.
 */
function whyMarks(couple: Couple, day: DayLetters, marks: Sides, told: Told): Why {
  const { mark, A } = standing(marks)!
  const missing = BOTH.map((who) => lacks(couple, who, day, marks.sides[who]))
  const Z = ANIMAL_NAME[day.animal]
  const holes = { z: withArticle(Z), Z }
  const how = told.explained ? undefined : DAY_HOW
  /** A mark for both isn't explained by one of them, and "good for Ana" not by Ben. */
  const N = mark.endsWith('Both')
    ? missing[0] && missing[0] === missing[1]
      ? 0
      : undefined
    : BOTH.find((who) => missing[who] && (mark !== 'goodAndFine' || who === A))
  const nothing =
    N === undefined
      ? null
      : missing[0] && missing[0] === missing[1]
        ? told.next(`both.${missing[0]}`, NOTHING_FOR_BOTH[missing[0]])
        : told.next(`first.${missing[N]}`, [NOTHING_FIRST[missing[N]!]])
  if (nothing) {
    told.explained = true
    const said = fillPart(nothing, { ...holes, ...hold(couple, { N: N! }) })
    return reason(WHY_DAY, spoken([said]), 'saju', { how })
  }
  const rows: readonly Row[] = CALENDAR_BOTH[mark]
  const plain = told.next(`${mark}.${A}`, rows) ?? rows[0]
  return reason(WHY_DAY, spoken([fillPart(plain, hold(couple, { A, B: otherOf(A) }))]), 'both')
}

/**
 * "Good for Ana, fine for Ben" is explained by what the day does for Ana. Ben's own fact may follow,
 * alone it would say the opposite.
 */
function mustSpeakOf(marks: Sides): Who | null {
  const found = standing(marks)
  return found?.mark === 'goodAndFine' ? found.A : null
}
const speaksOf = (who: Who | null) => (fact: DayFact) =>
  who === null || fact.who === who || fact.who === 'both'

/** How many of the two get a reason for a day out of its letters. */
export function explained(couple: Couple, day: DayLetters, marks: Sides): 0 | 1 | 2 {
  const facts = agreeingFacts(couple, day, marks)
  if (!facts.some(speaksOf(mustSpeakOf(marks)))) return 0
  const who = new Set(facts.map((fact) => fact.who))
  return who.has('both') || who.size === 2 ? 2 : 1
}

const sameFact = (p: DayFact, q: DayFact) =>
  p.kind === q.kind && p.who === q.who && nameOf(p).en === nameOf(q).en

/** One reason for one day. */
export function whyDay(couple: Couple, day: DayLetters, marks: Sides, told: Told): Why {
  /** A third Horse day is one too many. */
  const facts = agreeingFacts(couple, day, marks).filter((fact) => told.daysNamed(fact) < 2)
  const found = standing(marks)
  const ahead = found && /better|goodAndFine/.test(found.mark) ? found.A : null
  const worth = (fact: DayFact) =>
    fact.strength +
    (told.isNewPerson(fact) ? 3 : 0) +
    (fact.who === ahead ? 2 : 0) -
    20 * told.timesOf(fact) -
    3 * told.daysNamed(fact)
  const byWorth = (p: DayFact, q: DayFact) => worth(q) - worth(p)
  const [fact] = facts.filter(speaksOf(mustSpeakOf(marks))).sort(byWorth)
  if (!fact) return whyMarks(couple, day, marks, told)
  const how = told.explained ? undefined : DAY_HOW
  told.explained = true
  const why = (...parts: Array<Bi | null>) => reason(WHY_DAY, spoken(parts), 'saju', { how })

  const first = sayFact(couple, fact, told, null, true)
  told.add(fact)
  if (fact.who === 'both') return why(first)

  /** The other one has a reason, too, or the line ends here. */
  const other = otherOf(fact.who)
  for (const more of facts.filter((one) => one.who === other).sort(byWorth)) {
    if (told.timesOf(more)) continue
    const second = sayFactToo(couple, more, fact)
    if (!told.isNewSentence(second)) continue
    if (wordsIn(`${first.en} ${second.en}`) >= MOST_WORDS) continue
    told.add(more)
    told.addSentence(second)
    return why(first, second)
  }
  return why(first, marks.sides[other] ? null : sayOpen(couple, other, told))
}

/**
 * One reason for two days in a row, and it speaks of both days. Null when the letters of one of them
 * say nothing.
 */
export function whyTwoDays(
  couple: Couple,
  days: readonly [DayLetters, DayLetters],
  marks: Sides,
  told: Told
): Why | null {
  const [one, two] = days.map((day) => agreeingFacts(couple, day, marks))
  const worth = (...facts: DayFact[]) =>
    facts.reduce((sum, fact) => sum + fact.strength - 20 * told.timesOf(fact), 0) +
    (new Set(facts.flatMap(({ who }) => (who === 'both' ? [0, 1] : [who]))).size === 2 ? 6 : 0) -
    (facts.length === 2 && facts[0].kind === facts[1].kind ? 4 : 0)
  const shared = one
    .filter((fact) => two.some((same) => sameFact(fact, same)))
    .map((fact) => ({ facts: [fact], worth: 6 + worth(fact) }))
  const each = one.flatMap((p) =>
    two.filter((q) => !sameFact(p, q)).map((q) => ({ facts: [p, q], worth: worth(p, q) }))
  )
  const how = told.explained ? undefined : DAY_HOW
  for (const { facts } of [...shared, ...each].sort((p, q) => q.worth - p.worth)) {
    const said = facts.map((fact, at) =>
      sayFact(couple, fact, told, facts.length === 1 ? days : [fact.day], at === 0)
    )
    if (wordsIn(said.map(({ en }) => en).join(' ')) >= MOST_WORDS) continue
    for (const fact of facts) told.add(fact)
    told.explained = true
    return reason(WHY_DAY, spoken(said), 'saju', { how })
  }
  return null
}
