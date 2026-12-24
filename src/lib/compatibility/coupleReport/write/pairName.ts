/** The two pictures of a pair, and the name they make above the headline. */
import { PICTURE_NAME } from '../facts/letters'
import { bi, fill } from '../text/fill'
import { PAIR_NAME, PAIR_ODDS, PICTURES_FROM, TWIN_NAME } from '../text/pictures'
import type { Bi, CouplePersonView, PairName, Who } from '../types'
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
  return a === b
    ? { text: bi(TWIN_NAME[a]), odds: { oneIn: 100, how: 'exact', text: bi(PAIR_ODDS.same) } }
    : {
        text: fill(PAIR_NAME, { A: PICTURE_NAME[a], B: PICTURE_NAME[b] }),
        odds: { oneIn: 50, how: 'exact', text: bi(PAIR_ODDS.different) },
      }
}

/** For the fold "Where this comes from". Without two names nobody could tell whose picture is whose. */
export function writePictures(couple: Couple): Bi {
  const [P, Q] = couple.people.map(({ picture }) => PICTURE_NAME[picture])
  if (P === Q) return bi(PICTURES_FROM.same)
  if (!couple.names.every(Boolean)) return bi(PICTURES_FROM.unnamed)
  return fill(PICTURES_FROM.named, { ...hold(couple, { A: 0, B: 1 }), P, Q })
}
