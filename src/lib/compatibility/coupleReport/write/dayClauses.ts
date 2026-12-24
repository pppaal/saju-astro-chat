/** What the two letters of a calendar day do for or against each of the two, as half sentences. */
import type { Area } from '@/lib/destiny/yearReport/areas'
import { CHEONULGWIIN } from '../../sajuSynastryData'
import type { DayLetters } from '../dates/letters'
import { weekdayName } from '../dates/labels'
import { areasOf } from '../dates/luck'
import {
  ANIMAL_NAME,
  ANIMAL_OF_BRANCH,
  animalTie,
  elementOfStem,
  ELEMENT_NAME,
  FEEDS,
  holds,
} from '../facts/letters'
import { yearIsSure } from '../facts/person'
import {
  FEEDS_PICTURE,
  HARD_DAY,
  HARD_ON,
  PICTURE_OF,
  TIE_CLAUSE,
  type HardKind,
} from '../text/dates'
import { bi, fill, fillPart, withArticle, type Row } from '../text/fill'
import { PICTURE_DAY } from '../text/why'
import type { Bi, Who } from '../types'
import { hold, type Couple } from './couple'

export interface DayClause {
  /** What the day is called in it: "Rabbit" or "Water". */
  of: Bi
  text: Bi
  /** Who it is about, or both. */
  who: Who | 'both'
  strength: number
}

const BOTH = [0, 1] as const
export const capital = ({ en, ko }: Bi): Bi => ({
  en: en.charAt(0).toUpperCase() + en.slice(1),
  ko,
})

/** "Ethan's flower", or only "the Flower" for somebody without a name. */
function pictureOf(couple: Couple, who: Who): Bi {
  const P = bi(PICTURE_DAY[couple.people[who].picture])
  return fillPart(PICTURE_OF[couple.names[who] ? 'named' : 'unnamed'], {
    ...hold(couple, { N: who }),
    P,
  })
}

/** Kind facts only, the strongest first. */
export function kindClauses(couple: Couple, day: DayLetters): DayClause[] {
  const X = ANIMAL_NAME[day.animal]
  const [a, b] = couple.people
  const found: DayClause[] = []
  const add = (row: Row, who: Who | 'both', strength: number, Y?: Bi) => {
    const N = hold(couple, { N: who === 'both' ? 0 : who })
    found.push({ of: X, text: fill(row, { ...N, X, ...(Y && { Y }) }), who, strength })
  }
  for (const who of BOTH) {
    const person = couple.people[who]
    const Y = ANIMAL_NAME[person.animal]
    const tie = animalTie(day.branch, person.day.branch)
    if (tie === 'partner' && a.day.branch === b.day.branch) {
      if (who === 0) add(TIE_CLAUSE.partnerBoth, 'both', 7, Y)
    } else if (tie === 'partner') add(TIE_CLAUSE.partnerDay, who, 5, Y)
    else if (tie === 'team') add(TIE_CLAUSE.teamDay, who, 4, Y)

    if ((CHEONULGWIIN[person.day.stem] ?? []).includes(day.branch)) add(TIE_CLAUSE.helper, who, 5)
    if (yearIsSure(person) && animalTie(day.branch, person.year.branch) === 'partner') {
      add(TIE_CLAUSE.partnerYear, who, 4, ANIMAL_NAME[ANIMAL_OF_BRANCH[person.year.branch]])
    }
    if (FEEDS[day.element] === elementOfStem(person.day.stem)) {
      const text = fill(FEEDS_PICTURE[day.element], { W: pictureOf(couple, who) })
      found.push({ of: capital(ELEMENT_NAME[day.element]), text, who, strength: 3 })
    }
  }
  return found.sort((p, q) => q.strength - p.strength)
}

export interface HardClause {
  kind: HardKind
  day: DayLetters
  /** One entry, or both when the day is hard on the two in the same way. */
  who: readonly Who[]
  strength: number
  /** "Sunday is an Ox day, the opposite of the Goat day Ethan was born on" */
  text: Bi
  /** The same when the reason named this day already: "It’s also a Metal day, hard on ...". */
  also: Bi
  /** "hard on Ethan's flower", for an element. Two days in a row can have it in common. */
  rest: Bi | null
}

const HARD: ReadonlyArray<{ kind: HardKind; strength: number }> = [
  { kind: 'day', strength: 5 },
  { kind: 'element', strength: 3 },
  { kind: 'year', strength: 2 },
]

/** What makes a day a heavier one. Told by its name, "Saturday", never as a warning. */
export function hardClauses(couple: Couple, day: DayLetters): HardClause[] {
  const D = weekdayName(day.date)
  const isHard: Record<HardKind, (who: Who) => boolean> = {
    day: (who) => animalTie(day.branch, couple.people[who].day.branch) === 'across',
    element: (who) => holds(day.element, elementOfStem(couple.people[who].day.stem)),
    year: (who) =>
      yearIsSure(couple.people[who]) &&
      animalTie(day.branch, couple.people[who].year.branch) === 'across',
  }
  return HARD.flatMap(({ kind, strength }) => {
    const hit = BOTH.filter((who) => isHard[kind](who))
    if (!hit.length) return []
    const Z = kind === 'element' ? capital(ELEMENT_NAME[day.element]) : ANIMAL_NAME[day.animal]
    const [who] = hit
    const both = hit.length > 1
    const r = both
      ? fill(HARD_ON.both, { W: pictureOf(couple, 0), V: pictureOf(couple, 1) })
      : fill(HARD_ON.one, { W: pictureOf(couple, who) })
    const holes = {
      ...hold(couple, { N: who }),
      D,
      X: withArticle(Z),
      Z,
      Y: ANIMAL_NAME[couple.people[who][kind === 'year' ? 'yearAnimal' : 'animal']],
      r,
    }
    const rows = HARD_DAY[kind]
    const clause: HardClause = {
      kind,
      day,
      who: hit,
      /** Both at once says more than two sentences about one of them each. */
      strength: strength + (both ? 4 : 0),
      text: fill(both ? rows.both : rows.one, holes),
      also: fill(rows.also, holes),
      rest: kind === 'element' ? r : null,
    }
    return [clause]
  })
}

/** Sides of life a day touches kindly: for both first, then for one while it rubs nobody. */
export function warmAreas(couple: Couple, day: DayLetters): Area[] {
  const [a, b] = couple.people.map((person) => areasOf(person, day))
  const forBoth = a.warm.filter((area) => b.warm.includes(area))
  const forOne = [
    ...a.warm.filter((area) => !b.rubs.includes(area)),
    ...b.warm.filter((area) => !a.rubs.includes(area)),
  ]
  return [...new Set([...forBoth, ...forOne])]
}
