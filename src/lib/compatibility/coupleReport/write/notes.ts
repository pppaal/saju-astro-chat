/** One text each, by Venus of the one who gets it. */
import { bi, fill } from '../text/fill'
import { NOTES, NOTE_TEASE } from '../text/notes'
import { WHY_NOTES } from '../text/why'
import { SIGN_NAME } from '../text/words'
import type { CoupleReport, NoteToSend, Who } from '../types'
import { hold, otherOf, versionFor, type Couple } from './couple'
import { reason } from './reason'

export function writeNotes(couple: Couple): CoupleReport['notes'] {
  const venus = couple.people.map((person) => person.sky.Venus)
  const shared = venus[0].sign === venus[1].sign && venus.every(({ signSure }) => signSure)
  const known = ([0, 1] as const).filter((who) => venus[who].signSure)

  const noteTo = (to: Who): NoteToSend => {
    const note = NOTES[venus[to].sign][(couple.turn + (shared ? to : 0)) % 2]
    const { couple: any, married, friends, young } = note
    return {
      from: otherOf(to),
      to,
      text: bi(versionFor(couple.voice, { any, married, friends, young })),
      /** Only true when the other one has a line of their own. */
      tease: known.length === 2 ? fill(NOTE_TEASE, hold(couple, { N: to })) : null,
    }
  }
  const sign = (who: Who) => bi(SIGN_NAME[venus[who].sign])
  const friends = couple.form === 'friends'
  return { items: known.map(noteTo).reverse(), why: whyNotes() }

  function whyNotes() {
    if (shared) {
      return reason(friends ? WHY_NOTES.friendsSame : WHY_NOTES.same, { S: sign(0) }, 'sky')
    }
    if (known.length === 2) {
      const holes = { ...hold(couple, { A: 0, B: 1 }), S: sign(0), T: sign(1) }
      return reason(friends ? WHY_NOTES.friendsTwo : WHY_NOTES.two, holes, 'sky')
    }
    if (known.length === 0) return reason(WHY_NOTES.none, {}, 'sky')
    const holes = { ...hold(couple, { N: known[0] }), S: sign(known[0]) }
    return reason(friends ? WHY_NOTES.friendsOne : WHY_NOTES.one, holes, 'sky')
  }
}
