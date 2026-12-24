/** What the two letters of a calendar day do for each of the two, as half sentences, for a crush. */
import type { DayLetters } from '../dates/letters'
import { ANIMAL_NAME, elementOfStem, ELEMENT_NAME, FEEDS } from '../facts/letters'
import { rubsBirthday } from '../facts/person'
import { FEEDS_PICTURE, PICTURE_OF, TIE_CLAUSE } from '../text/dates'
import { bi, fill, fillPart } from '../text/fill'
import { PICTURE_DAY } from '../text/why'
import type { Bi, Who } from '../types'
import { hold, type Couple } from './couple'
import { animalFacts } from './dayReasons'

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

const TIES = ['partnerDay', 'teamDay', 'partnerYear', 'helper'] as const
const STRENGTH = { partnerBoth: 7, partnerDay: 5, helper: 5, teamDay: 4, partnerYear: 4, feeds: 3 }

/**
 * Kind facts only, the strongest first, and only about somebody the day has nothing against. Empty
 * when it has nothing to say for either of the two.
 */
export function kindClauses(couple: Couple, day: DayLetters): DayClause[] {
  const X = ANIMAL_NAME[day.animal]
  const [ofA, ofB] = BOTH.map((who) => animalFacts(couple, who, day.branch))
  const found: DayClause[] = []
  for (const who of BOTH) {
    const person = couple.people[who]
    if (rubsBirthday(person, day.branch) || person.presses.includes(day.element)) continue
    const W = pictureOf(couple, who)
    for (const { kind, Y } of who === 0 ? ofA : ofB) {
      const tie = TIES.find((one) => one === kind)
      if (!tie) continue
      const text = fill(TIE_CLAUSE[tie], { ...hold(couple, { N: who }), X, Y, W })
      found.push({ of: X, text, who, strength: STRENGTH[tie] })
    }
    /** An element our calendar counts for this birthday. Without a birth time it cannot say. */
    const helps = !person.timeKnown || person.helps.includes(day.element)
    if (helps && FEEDS[day.element] === elementOfStem(person.day.stem)) {
      const text = fill(FEEDS_PICTURE[day.element], { W })
      const of = capital(ELEMENT_NAME[day.element])
      found.push({ of, text, who, strength: STRENGTH.feeds })
    }
  }
  const partnerOf = (facts: typeof ofA) => facts.find(({ kind }) => kind === 'partnerDay')?.Y.en
  const isBoth = partnerOf(ofA) !== undefined && partnerOf(ofA) === partnerOf(ofB)
  if (isBoth && BOTH.every((who) => found.some((one) => one.who === who))) {
    const text = fill(TIE_CLAUSE.partnerBoth, { X, Y: ANIMAL_NAME[couple.people[0].animal] })
    found.push({ of: X, text, who: 'both', strength: STRENGTH.partnerBoth })
  }
  return found.sort((p, q) => q.strength - p.strength)
}
