/** "Who decides", from the two day letters: the one scene every pair has. */
import { ELEMENT_NAME, elementOfStem, PICTURE_NAME } from '../facts/letters'
import { letterTie } from '../facts/letterTies'
import { bi, fill, type Holes, type Row } from '../text/fill'
import { FEEDS_LINE, HOLDS_LINE, PICTURE_DAY, SHORT_DECIDES, WHY_DECIDES } from '../text/why'
import type { Bi, Line } from '../types'
import { hold, otherOf, versionFor, type Couple } from './couple'
import { reason } from './reason'

/** The reason, and its short form for the picture. */
export function whyDecides(couple: Couple): { why: Line['why']; short: Bi } {
  const [a, b] = couple.people
  const tie = letterTie(a, b)
  const element = (who: 0 | 1) => elementOfStem(couple.people[who].day.stem)
  const both = (kind: 'match' | 'push' | 'family' | 'same', holes: Holes) => ({
    why: reason(WHY_DECIDES[kind], holes, 'saju'),
    short: fill(SHORT_DECIDES[kind], holes),
  })
  if (tie.kind === 'match' || tie.kind === 'push') {
    return both(tie.kind, { P: PICTURE_NAME[a.picture], Q: PICTURE_NAME[b.picture] })
  }
  if (tie.kind === 'family') {
    return both('family', { ...hold(couple, { A: 0, B: 1 }), E: ELEMENT_NAME[element(0)] })
  }
  if (tie.kind === 'same') return both('same', { P: bi(PICTURE_DAY[a.picture]) })
  const giver = tie.from
  const line = (tie.kind === 'feeds' ? FEEDS_LINE : HOLDS_LINE)[element(giver)]
  const holes = {
    ...hold(couple, { G: giver, R: otherOf(giver) }),
    E: ELEMENT_NAME[element(giver)],
    F: ELEMENT_NAME[element(otherOf(giver))],
    L: bi(line),
  }
  return {
    why: reason(WHY_DECIDES.oneWay, holes, 'saju'),
    short: fill(SHORT_DECIDES.oneWay, holes),
  }
}

const scene = (couple: Couple, row: Row) => {
  const { A, B } = couple.decides
  return fill(row, hold(couple, { A, B }))
}

/** Opens the report when the two have nothing rarer. */
export function decidesAsLead(couple: Couple): { id: string; text: Bi } {
  const { key, row } = couple.decides
  const { opener: any, openerFriends: friends, openerYoung: young } = row
  return {
    id: `lead.decides.${key}`,
    text: scene(couple, versionFor(couple.voice, { any, friends, young })),
  }
}

/** The first row of the week when something rarer opens the report. */
export function decidesAsRow(couple: Couple): { id: string; text: Bi } {
  const { key, row } = couple.decides
  const { row: any, married, friends, young } = row
  return {
    id: `week.decides.${key}`,
    text: scene(couple, versionFor(couple.voice, { any, married, friends, young })),
  }
}
