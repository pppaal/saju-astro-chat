/**
 * One text each for friends and family, by Venus of the one who gets it, here only as "the planet of
 * what we like". For dating and married the text stands on the card of that person, see pull.ts.
 */
import type { Sign } from '../facts/sky'
import { turnOfPerson } from '../labels'
import { bi, fill } from '../text/fill'
import { NOTES, NOTES_FOR_FRIENDS, NOTE_TEASE } from '../text/notes'
import { WHY_NOTES } from '../text/why'
import { SIGN_NAME } from '../text/words'
import type { CoupleReport, NoteToSend, Who } from '../types'
import { hold, otherOf, versionFor, type Couple } from './couple'
import { reason } from './reason'

export function writeNotes(couple: Couple): CoupleReport['notes'] {
  const venus = couple.people.map((person) => person.sky.Venus)
  const shared = venus[0].sign === venus[1].sign && venus.every(({ signSure }) => signSure)
  const known = ([0, 1] as const).filter((who) => venus[who].signSure)
  /** By the own birth day, so that the next friend gets another line. */
  const waysOf = (sign: Sign) => NOTES[sign].length + 1
  const turns = couple.people.map((person) => turnOfPerson(person, waysOf(person.sky.Venus.sign)))
  if (shared && turns[0] === turns[1]) turns[1] = (turns[1] + 1) % waysOf(venus[1].sign)

  const lineFor = (sign: Sign, turn: number) => {
    const line = NOTES[sign][turn]
    if (!line) {
      const { friends, young } = NOTES_FOR_FRIENDS[sign]
      return versionFor(couple.voice, { any: friends, young })
    }
    const { couple: any, friends, young } = line
    return versionFor(couple.voice, { any, friends, young })
  }
  const noteTo = (to: Who): NoteToSend => {
    return {
      from: otherOf(to),
      to,
      text: bi(lineFor(venus[to].sign, turns[to])),
      /** Only true when the other one has a line of their own. */
      tease: known.length === 2 ? fill(NOTE_TEASE, hold(couple, { N: to })) : null,
    }
  }
  const sign = (who: Who) => bi(SIGN_NAME[venus[who].sign])
  return { items: known.map(noteTo).reverse(), why: whyNotes() }

  function whyNotes() {
    if (shared) return reason(WHY_NOTES.same, { S: sign(0) }, 'sky')
    if (known.length === 2) {
      const holes = { ...hold(couple, { A: 0, B: 1 }), S: sign(0), T: sign(1) }
      return reason(WHY_NOTES.two, holes, 'sky')
    }
    if (known.length === 0) return reason(WHY_NOTES.none, {}, 'sky')
    const holes = { ...hold(couple, { N: known[0] }), S: sign(known[0]) }
    return reason(WHY_NOTES.one, holes, 'sky')
  }
}
