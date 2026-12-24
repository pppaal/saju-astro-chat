/** "Who decides", from the two day letters: the one scene every pair has. */
import { ELEMENT_NAME, elementOfStem, PICTURE_NAME } from '../facts/letters'
import { letterTie } from '../facts/letterTies'
import { bi, fill, type Holes, type Row } from '../text/fill'
import { FEEDS_LINE, HOLDS_LINE, HOW, PICTURE_DAY, SHORT_DECIDES, WHY_DECIDES } from '../text/why'
import type { Bi, Line } from '../types'
import { hold, otherOf, versionFor, type Couple } from './couple'
import { reason } from './reason'

/** The reason, and its short form for the picture. */
export function whyDecides(couple: Couple): { why: Line['why']; short: Bi } {
  const [a, b] = couple.people
  const tie = letterTie(a, b)
  const element = (who: 0 | 1) => elementOfStem(couple.people[who].day.stem)
  /** The names in {A}, {B}, {P} and {Q} for "How we know", and {s}, the ending of this scene. */
  const all: Holes = {
    ...hold(couple, { A: 0, B: 1 }),
    P: PICTURE_NAME[a.picture],
    Q: PICTURE_NAME[b.picture],
    s: scene(couple, couple.decides.row.so),
  }
  const why = (kind: keyof typeof WHY_DECIDES, holes: Holes) => ({
    ...reason(WHY_DECIDES[kind], { ...all, ...holes }, 'saju'),
    how: fill(kind === 'same' ? HOW.decidesSame : HOW.decides, all),
  })
  const both = (kind: 'match' | 'push' | 'family' | 'same', holes: Holes = {}) => ({
    why: why(kind, holes),
    short: fill(SHORT_DECIDES[kind], { ...all, ...holes }),
  })
  if (tie.kind === 'match' || tie.kind === 'push') {
    return both(tie.kind)
  }
  if (tie.kind === 'family') {
    return both('family', { E: ELEMENT_NAME[element(0)] })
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
    why: why('oneWay', holes),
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
