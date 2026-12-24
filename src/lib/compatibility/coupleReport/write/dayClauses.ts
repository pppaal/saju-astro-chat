/** What the two letters of a calendar day do for each of the two, as half sentences, for a crush. */
import type { Area } from '@/lib/destiny/yearReport/areas'
import { CHEONULGWIIN } from '../../sajuSynastryData'
import type { DayLetters } from '../dates/letters'
import { areasOf } from '../dates/luck'
import {
  ANIMAL_NAME,
  ANIMAL_OF_BRANCH,
  animalTie,
  elementOfStem,
  ELEMENT_NAME,
  FEEDS,
} from '../facts/letters'
import { yearIsSure } from '../facts/person'
import { FEEDS_PICTURE, PICTURE_OF, TIE_CLAUSE } from '../text/dates'
import { bi, fill, fillPart, type Row } from '../text/fill'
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
const capital = ({ en, ko }: Bi): Bi => ({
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
