/** The two pictures: the name above the headline and one proud half sentence each. */
import { PICTURE_NAME } from '../facts/letters'
import { bi, fill, joined, type Holes } from '../text/fill'
import { PAIR_NAME, PAIR_ODDS, PICTURE_LINE, TWIN_NAME, WHO_LINE } from '../text/pictures'
import type { CouplePersonView, PairName, Who } from '../types'
import { hold, type Couple } from './couple'

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function viewOf(couple: Couple, who: Who): CouplePersonView {
  const { picture } = couple.people[who]
  const { en, ko } = PICTURE_NAME[picture]
  return {
    name: couple.names[who],
    label: couple.labels[who],
    picture,
    pictureName: { en: capital(en), ko },
  }
}

export function writePairName(couple: Couple): PairName {
  const [a, b] = couple.people.map(({ picture }) => picture)
  const line = (who: Who): Holes => ({
    ...hold(couple, { N: who }),
    P: bi(PICTURE_LINE[couple.people[who].picture]),
  })
  const first = fill(couple.names[0] ? WHO_LINE.firstNamed : WHO_LINE.firstUnnamed, line(0))
  if (a === b) {
    return {
      text: bi(TWIN_NAME[a]),
      who: joined(
        first,
        fill(couple.names[1] ? WHO_LINE.sameNamed : WHO_LINE.sameUnnamed, line(1))
      ),
      odds: { oneIn: 100, how: 'exact', text: bi(PAIR_ODDS.same) },
    }
  }
  return {
    text: fill(PAIR_NAME, { A: PICTURE_NAME[a], B: PICTURE_NAME[b] }),
    who: joined(
      first,
      fill(couple.names[1] ? WHO_LINE.secondNamed : WHO_LINE.secondUnnamed, line(1))
    ),
    odds: { oneIn: 50, how: 'exact', text: bi(PAIR_ODDS.different) },
  }
}
