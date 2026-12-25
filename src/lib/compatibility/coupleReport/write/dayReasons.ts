/**
 * The mark and the reason of one date for two. The marks are our calendar's. The reason is what the
 * letters of the day do for the people the mark is about, and it always points the same way. A day
 * without such a reason for each of them is not in the list at all.
 */
import { halfHarmonyOf } from '@/lib/saju/relationTables'
import { BRANCH_EL, BRANCH_HAP, CHEONULGWIIN } from '../../sajuSynastryData'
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
  type SajuElement,
} from '../facts/letters'
import { yearIsSure, type PersonFacts } from '../facts/person'
import {
  AGAIN_TOO,
  AGAINST,
  AGAINST_AND,
  AGAINST_BIRTHDAY,
  DAY_AGAINST,
  DAY_FACT,
  DAY_FACT_TOO,
  DAY_HOW,
  DAY_IS,
  DAY_MARK,
  DRAINS_DAY,
  FEEDS_DAY,
  HOLDS_DAY,
  SAME_ANIMAL_TOO,
  WHY_DAY,
  YOU_BOTH,
  type DayFactKind,
  type HardFact,
} from '../text/days'
import { BIRTH_ANIMAL } from '../text/dates'
import { bi, fill, fillPart, joined, withArticle } from '../text/fill'
import { PICTURE_DAY } from '../text/why'
import type { Bi, IsoDate, Who, Why } from '../types'
import { hold, otherOf, type Couple } from './couple'
import { reason, wordsIn } from './reason'

const BOTH = [0, 1] as const
const MOST_WORDS = 30

/** What the calendar says about a day for one person. Null: no mark there, some for and some against. */
export type Side = 'good' | 'fine' | 'slow' | null
export type Sides = readonly [Side, Side]

const sideOf = ({ good, usable, easy }: DayFor): Side =>
  good ? 'good' : usable ? 'fine' : easy ? 'slow' : null
export const sidesOf = ([a, b]: readonly [DayFor, DayFor]): Sides => [sideOf(a), sideOf(b)]

interface Standing {
  mark: keyof typeof DAY_MARK
  /** Who has it better. */
  A: Who
  /** Whom the reason must speak of. "Good for Ana, fine for Ben" is explained by Ana alone. */
  about: readonly Who[]
}

/** Null for a day that says nothing clear about two people. It has no place in a list of dates. */
function standing([a, b]: Sides): Standing | null {
  if (a === 'good' && b === 'good') return { mark: 'goodBoth', A: 0, about: BOTH }
  if (a === 'slow' && b === 'slow') return { mark: 'slowBoth', A: 0, about: BOTH }
  if (a === 'good' && b === 'fine') return { mark: 'goodAndFine', A: 0, about: [0] }
  if (a === 'fine' && b === 'good') return { mark: 'goodAndFine', A: 1, about: [1] }
  return null
}

/* --------------------------------------------------- the letters of a day -- */

export const STRENGTH: Readonly<Record<DayFactKind, number>> = {
  partnerDay: 5,
  helper: 5,
  acrossDay: 5,
  oddsDay: 4,
  teamDay: 4,
  partnerYear: 4,
  partnerMonth: 3,
  feeds: 4,
  holds: 4,
  favors: 3,
  weighs: 3,
  teamYear: 3,
  teamMonth: 2,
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

/** The element two animals make together when they are partners or on one team. */
const madeWith = (branch: string, own: string) =>
  (BRANCH_HAP[branch]?.other === own
    ? BRANCH_HAP[branch].element
    : halfHarmonyOf(branch, own)?.element) as SajuElement | undefined

/**
 * What an animal does for or against one birthday, by its day, its month and its year. A kind tie is
 * left out where it brings the very element our calendar counts against that birthday, or against the
 * other one with the same animal: "Ana was born on a Dragon day" would leave out that Ben was, too.
 */
export function animalFacts(
  { people }: Couple,
  who: Who,
  branch: string
): Array<{ kind: DayFactKind; Y: Bi }> {
  const person = people[who]
  const other = people[otherOf(who)]
  const animal = ANIMAL_NAME[person.animal]
  const odds = !hasAnimal(other, branch)
  const isKind = ({ presses }: PersonFacts, own?: string) => {
    const made = own && madeWith(branch, own)
    return !presses.includes(BRANCH_EL[branch] as SajuElement) && !(made && presses.includes(made))
  }
  const kindly = isKind(person)
  const kindTo = (own: string) =>
    isKind(person, own) && (!hasAnimal(other, own) || isKind(other, own))
  const found: Array<{ kind: DayFactKind; Y: Bi }> = []

  const tie = animalTie(branch, person.day.branch)
  if (kindTo(person.day.branch)) {
    if (tie === 'partner') found.push({ kind: 'partnerDay', Y: animal })
    if (tie === 'team') found.push({ kind: 'teamDay', Y: animal })
  }
  if (tie === 'across') found.push({ kind: 'acrossDay', Y: animal })
  if (odds && !tie && atOdds(branch, person.day.branch)) found.push({ kind: 'oddsDay', Y: animal })
  if (kindly && (CHEONULGWIIN[person.day.stem] ?? []).includes(branch)) {
    found.push({ kind: 'helper', Y: capital(bi(PICTURE_DAY[person.picture])) })
  }
  if (person.timeKnown && kindTo(person.month.branch)) {
    const monthTie = animalTie(branch, person.month.branch)
    const Y = ANIMAL_NAME[ANIMAL_OF_BRANCH[person.month.branch]]
    if (monthTie === 'partner') found.push({ kind: 'partnerMonth', Y })
    if (monthTie === 'team') found.push({ kind: 'teamMonth', Y })
  }
  if (yearIsSure(person)) {
    const yearTie = animalTie(branch, person.year.branch)
    const Y = ANIMAL_NAME[ANIMAL_OF_BRANCH[person.year.branch]]
    if (kindTo(person.year.branch)) {
      if (yearTie === 'partner') found.push({ kind: 'partnerYear', Y })
      if (yearTie === 'team') found.push({ kind: 'teamYear', Y })
    }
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
const WITHOUT_BIRTHDAY: readonly DayFactKind[] = ['favors', 'weighs']
const isSame = (p: DayFact, q: DayFact) =>
  p.kind === q.kind && (WITHOUT_BIRTHDAY.includes(p.kind) || p.Y.en === q.Y.en)

/**
 * Only facts that agree with the mark of the person. What is true of both is told once, and never
 * under "good for Ana, fine for Ben": why isn't it good for him, then?
 */
function agreeingFacts(couple: Couple, day: DayLetters, sides: Sides): DayFact[] {
  const { mark = null, about = [] } = standing(sides) ?? {}
  const all = BOTH.map((who) => factsFor(couple, who, day))
  const own = BOTH.map((who) =>
    about.includes(who)
      ? all[who].filter(({ kind }) => isHard(kind) === (sides[who] === 'slow'))
      : []
  )
  if (mark === 'goodAndFine') {
    const [ahead] = about
    return own[ahead].filter((fact) => !all[otherOf(ahead)].some((other) => isSame(fact, other)))
  }
  const same = (fact: DayFact) => own[1].find((other) => isSame(fact, other))
  const shared = own[0].filter(same)
  return [
    ...shared.map((fact): DayFact => ({ ...fact, who: 'both', strength: fact.strength + 4 })),
    ...own[0].filter((fact) => !shared.includes(fact)),
    ...own[1].filter((fact) => !shared.some((one) => same(one) === fact)),
  ]
}

interface AgainstDay {
  relation: keyof typeof AGAINST
  half: 'day' | 'month' | 'year'
  Y: Bi
}

/**
 * Every letter of a birthday that the animal of the day is hard on, in all the ways our calendar
 * counts. Snake and Monkey are old partners first of all, and so are Tiger and Pig.
 */
function animalsAgainst({ people }: Couple, who: Who, branch: string): AgainstDay[] {
  const person = people[who]
  const born: Array<[AgainstDay['half'], string]> = [['day', person.day.branch]]
  if (person.timeKnown) born.push(['month', person.month.branch])
  if (yearIsSure(person)) born.push(['year', person.year.branch])
  return born.flatMap(([half, own]) => {
    const tie = animalTie(branch, own)
    if (tie === 'partner' || tie === 'team' || !rubs(branch, own)) return []
    const isTheirs = tie === 'same' || hasAnimal(people[otherOf(who)], branch)
    const relation = tie === 'across' ? tie : isTheirs ? 'rubs' : 'odds'
    return [{ relation, half, Y: ANIMAL_NAME[ANIMAL_OF_BRANCH[own]] }]
  })
}

/** The people whose birthday the element of the day is hard on, as our calendar counts it. */
const pressedBy = ({ people }: Couple, { element }: DayLetters) =>
  BOTH.filter((who) => people[who].presses.includes(element))

/** "Dog day", "Dog day or Pig year", "Dog day, Rat month or Pig year" */
const listed = (words: string[], last: string) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}`

/** Everything that speaks against a good day, for both people, whomever the mark is about. */
export function sayAgainst(couple: Couple, day: DayLetters): Bi | null {
  const said: Bi[] = []
  const all = BOTH.map((who) => animalsAgainst(couple, who, day.branch))
  for (const relation of ['across', 'odds', 'rubs'] as const) {
    const [inside, between] = AGAINST_AND[relation]
    const groups = BOTH.flatMap((who) => {
      const N = hold(couple, { N: who })
      const [first, ...others] = all[who]
        .filter((fact) => fact.relation === relation)
        .map(({ half, Y }) => fillPart(BIRTH_ANIMAL[half], { ...N, Y }))
      if (!first) return []
      /** "Ana’s Dog day or Pig year": her name once is enough. */
      const more = others.map(({ en }) => en.slice(`${N.N.en}’s `.length))
      const ko = [first, ...others].map((one) => one.ko).join(', ')
      return [{ en: listed([first.en, ...more], inside), ko }]
    })
    if (!groups.length) continue
    const o: Bi = {
      en: groups.map(({ en }) => en).join(` ${between} `),
      ko: groups.map(({ ko }) => ko).join(', '),
    }
    const X = ANIMAL_NAME[day.animal]
    const S = said.length ? { en: 'it', ko: '' } : fillPart(['the {X}', '{X|은} '], { X })
    said.push(fill(AGAINST[relation], { S, o }))
  }
  const Z = capital(ELEMENT_NAME[day.element])
  const [first, second] = pressedBy(couple, day)
  if (first !== undefined) {
    const N = hold(couple, { N: first })
    said.push(fill(AGAINST_BIRTHDAY[second === undefined ? 'one' : 'both'], { Z, ...N }))
  }
  return said.length ? joined(...said) : null
}

/**
 * How well the letters of a day explain its mark. 2: a fact for everybody the mark is about, and
 * nothing that raises a question. 1: a good day with something against it, and the page says what.
 * 0: not explained, and then the day is not in the list.
 */
export function explained(couple: Couple, day: DayLetters, sides: Sides): 0 | 1 | 2 {
  const found = standing(sides)
  if (!found) return 0
  const { mark, about } = found
  const facts = agreeingFacts(couple, day, sides)
  if (!about.every((who) => facts.some((one) => one.who === who || one.who === 'both'))) return 0
  if (mark === 'slowBoth') {
    const isKind = about.some((who) => factsFor(couple, who, day).some(({ kind }) => !isHard(kind)))
    return isKind ? 0 : 2
  }
  /** Why is it only fine for Ben, when the same day is kind to him? Better one where it isn't. */
  const isKindToo =
    mark === 'goodAndFine' &&
    factsFor(couple, otherOf(about[0]), day).some(({ kind }) => !isHard(kind))
  return isKindToo || sayAgainst(couple, day) ? 1 : 2
}

/* ------------------------------------------------------------- the reason -- */

/** What this report has told already, so that four dates don't give one reason four times. */
export class Told {
  private readonly times = new Map<string, number>()
  private readonly dates = new Map<string, Set<IsoDate>>()
  private readonly people = new Set<Who>()
  /** "0.Rabbit": the report said that a Rabbit day is good for the first one, or only fine. */
  private readonly goodDays = new Set<string>()
  private readonly fineDays = new Set<string>()
  private readonly sentences = new Set<string>()
  /** Whether a date has said already that every day has an animal and an element. */
  explained = false

  /** "Rabbit and Pig are on the same team" is one thing to say, for a birth day and a birth month. */
  private static key = (fact: DayFact) =>
    `${tieOf(fact)}.${nameOf(fact).en}.${fact.Y.en}.${fact.who}`

  timesOf = (fact: DayFact) => this.times.get(Told.key(fact)) ?? 0
  /** On how many dates the report spoke of a Horse day already, whatever it said about it. */
  daysNamed = (fact: DayFact) => this.dates.get(nameOf(fact).en)?.size ?? 0
  isNewPerson = ({ who }: DayFact) => who !== 'both' && !this.people.has(who)
  /** "Ana was born in a Rat year." is true of two dates, and one of them says it. */
  isNew = ({ en }: Bi) => !this.sentences.has(en)
  addSentence = ({ en }: Bi) => this.sentences.add(en)

  add(fact: DayFact) {
    this.times.set(Told.key(fact), this.timesOf(fact) + 1)
    const { en } = nameOf(fact)
    this.dates.set(en, (this.dates.get(en) ?? new Set()).add(fact.day.date))
    for (const who of BOTH) {
      if (fact.who !== 'both' && fact.who !== who) continue
      this.people.add(who)
      if (!isHard(fact.kind)) this.goodDays.add(`${who}.${en}`)
    }
  }

  addFine = (who: Who, fact: DayFact) => this.fineDays.add(`${who}.${nameOf(fact).en}`)

  /** "A Rabbit day helps Ben" on one date and "fine for Ben" on another Rabbit day: not both. */
  fits = (good: Who, fact: DayFact) =>
    !this.goodDays.has(`${otherOf(good)}.${nameOf(fact).en}`) &&
    !this.fineDays.has(`${good}.${nameOf(fact).en}`)
}

const capital = ({ en, ko }: Bi): Bi => ({ en: en.charAt(0).toUpperCase() + en.slice(1), ko })
const nameOf = ({ kind, day }: DayFact): Bi =>
  BY_ELEMENT.includes(kind) ? capital(ELEMENT_NAME[day.element]) : ANIMAL_NAME[day.animal]

/** Somebody without a name goes by the picture of the birth day. */
export const isPictureOnly = ({ names, labels }: Couple, who: Who, picture: Bi) =>
  names[who] === null && labels[who].en === `the ${picture.en}`

/** "Ana, the Candle", and "the Candle" for somebody without a name. */
function asPicture(couple: Couple, who: Who, picture: Bi): Bi {
  if (isPictureOnly(couple, who, picture)) return { en: `the ${picture.en}`, ko: picture.ko }
  const { en, ko } = couple.labels[who]
  return { en: `${en}, the ${picture.en}`, ko: `${picture.ko}인 ${ko}` }
}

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
    ...(kind === 'helper' && who !== 'both' && { P: asPicture(couple, who, Y) }),
    ...(kind === 'feeds' && { F: bi(FEEDS_DAY[day.element]) }),
    ...(kind === 'holds' && { F: bi(HOLDS_DAY[day.element]) }),
    ...(kind === 'drains' && { F: bi(DRAINS_DAY[day.element]) }),
  }
}

function sayFact(couple: Couple, fact: DayFact, told: Told): Bi {
  const holes = holesOf(couple, fact)
  const i = fillPart(DAY_IS[told.daysNamed(fact) > 0 ? 'again' : 'first'], holes)
  const { kind, who, Y } = fact
  const isKnown = kind === 'helper' && who !== 'both' && isPictureOnly(couple, who, Y)
  const which = told.timesOf(fact) > 0 || isKnown ? 'again' : who === 'both' ? 'both' : 'one'
  return fillPart(DAY_FACT[fact.kind][which], { ...holes, i })
}

/** "Rabbit and Rat don't get along" stands for the day and for the year somebody was born. */
const tieOf = ({ kind }: DayFact) => kind.replace(/(Day|Month|Year)$/, '')

/** The other one's own fact about the day that `before` just spoke of. */
function sayFactToo(couple: Couple, fact: DayFact, before: DayFact, told: Told): Bi {
  const which = nameOf(fact).en === nameOf(before).en ? 'same' : 'also'
  if (told.timesOf(fact) > 0) {
    return fill(AGAIN_TOO[isHard(fact.kind) ? 'hard' : 'kind'][which], holesOf(couple, fact))
  }
  if (tieOf(fact) !== fact.kind && tieOf(fact) === tieOf(before) && fact.Y.en === before.Y.en) {
    const half = /Day$/.test(fact.kind) ? 'day' : /Year$/.test(fact.kind) ? 'year' : 'month'
    return fill(SAME_ANIMAL_TOO[half], holesOf(couple, fact))
  }
  const J: Bi = { en: '', ko: tieOf(fact) === tieOf(before) ? '도' : '는' }
  return fill(DAY_FACT_TOO[fact.kind][which], { ...holesOf(couple, fact), J })
}

/** One tap away: what speaks against a day that is still good, and how days are read, once. */
function howOf(couple: Couple, day: DayLetters, sides: Sides, told: Told): Bi | undefined {
  const parts: Bi[] = []
  const x = standing(sides)?.mark === 'slowBoth' ? null : sayAgainst(couple, day)
  if (x) parts.push(fill(DAY_AGAINST, { x }))
  if (!told.explained) parts.push(bi(DAY_HOW))
  told.explained = true
  return parts.length ? joined(...parts) : undefined
}

/**
 * The mark of an explained day and its reason, a half sentence for each of the two. Null when the
 * dates before it have said all of that already, or the opposite.
 */
export function writeMark(
  couple: Couple,
  day: DayLetters,
  sides: Sides,
  told: Told
): { mark: Bi; why: Why } | null {
  const { mark, A } = standing(sides)!
  const worth = (fact: DayFact) =>
    fact.strength +
    (told.isNewPerson(fact) ? 3 : 0) -
    20 * told.timesOf(fact) -
    3 * told.daysNamed(fact)
  const isOneSided = mark === 'goodAndFine'
  const facts = agreeingFacts(couple, day, sides)
    .filter((fact) => !isOneSided || told.fits(A, fact))
    .sort((p, q) => worth(q) - worth(p))
  if (!facts.length) return null
  const say = (about: readonly DayFact[], ...parts: Bi[]) => {
    if (!parts.every(told.isNew)) return null
    for (const part of parts) told.addSentence(part)
    for (const fact of about) {
      told.add(fact)
      if (isOneSided) told.addFine(otherOf(A), fact)
    }
    const how = howOf(couple, day, sides, told)
    return {
      mark: fill(DAY_MARK[mark], hold(couple, { A, B: otherOf(A) })),
      why: { ...reason(WHY_DAY, { s: joined(...parts) }, 'saju'), ...(how && { how }) },
    }
  }

  const [fact] = facts
  const first = sayFact(couple, fact, told)
  const others = facts.filter(({ who }) => fact.who !== 'both' && who === otherOf(fact.who))
  const shared = facts.find(({ who }) => who === 'both')
  if (!others.length && (fact === shared || !shared)) return say([fact], first)

  const pairs = others
    .map((more) => [more, sayFactToo(couple, more, fact, told)] as const)
    .filter(([, sentence]) => told.isNew(sentence))
  const second =
    pairs.find(([, { en }]) => wordsIn(`${first.en} ${en}`) < MOST_WORDS) ?? pairs.at(0)
  if (!second) {
    /** Nothing new for the other one: then a fact about both, where there is one. */
    return shared ? say([shared], sayFact(couple, shared, told)) : null
  }
  const [more, sentence] = second
  /** Both halves were told on another date: one short sentence about both, not two. */
  const isAgain = told.timesOf(fact) > 0 && told.timesOf(more) > 0
  if (!isAgain || nameOf(fact).en !== nameOf(more).en) return say([fact, more], first, sentence)
  const row = DAY_FACT[isHard(fact.kind) ? 'holds' : 'feeds'].again
  const holes = holesOf(couple, { ...fact, who: 'both' })
  const both = fillPart(row, { ...holes, i: fillPart(DAY_IS.again, holes) })
  return say([fact, more], both)
}
