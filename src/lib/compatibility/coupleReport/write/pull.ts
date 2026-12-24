/**
 * "What wins each of you over": one card per person, with the text that works on that person. Venus
 * says what pulls somebody in, the partner's half of the birth day what keeps them. Couples only.
 */
import { sibseongFor } from '../../sajuSynastryData'
import { ANIMAL_NAME } from '../facts/letters'
import { seatLetter, type PersonFacts } from '../facts/person'
import { turnAmong, turnOfPerson } from '../labels'
import { bi, fill, fillPart, withArticle } from '../text/fill'
import { NOTES } from '../text/notes'
import { GETS, HOW_PULL, KEEPS, NO_VENUS, WHY_PULL, type Seat } from '../text/pull'
import { SIGN_GLOSS } from '../text/why'
import { SIGN_NAME } from '../text/words'
import type { Pull, Who } from '../types'
import { hold, otherOf, versionFor, type Couple } from './couple'

/** What stands on the cards, and who likes to be left alone there. */
export interface Pulls {
  pulls: [Pull, Pull]
  quiet: Who[]
}

/** The first of the rows that may stand here, starting at `from`. */
function pickOf<T>(rows: readonly T[], from: number, may: (row: T, index: number) => boolean) {
  const order = rows.map((_, step) => (from + step) % rows.length)
  return order.find((index) => may(rows[index], index)) ?? from
}

const seatOf = (day: PersonFacts['day']) => sibseongFor(day.stem, seatLetter({ day })) as Seat

export interface SaidBefore {
  /** Who wants to be asked. */
  hopes: readonly Who[]
  /** The page has already said in which signs the two have Venus. */
  venusTold: boolean
}

/** Null for friends, family, a crush and everybody under 18. */
export function writePulls(couple: Couple, { hopes, venusTold }: SaidBefore): Pulls | null {
  if (couple.form !== 'couple' || couple.under18) return null
  const quiet: Who[] = []
  const venus = couple.people.map((person) => person.sky.Venus)
  const seats = couple.people.map(({ day }) => seatOf(day))
  const taken: { gets?: number; keeps?: number } = {}

  const card = (who: Who): Pull => {
    const person = couple.people[who]
    const names = hold(couple, { N: who, O: otherOf(who) })
    const sure = venus[who].signSure
    const { sign } = venus[who]
    const seat = KEEPS[seats[who]]

    /** Two people with the same sign or the same half never read the same words. */
    const sameSign = who === 1 && sure && venus[0].signSure && venus[0].sign === sign
    const sameSeat = who === 1 && seats[0] === seats[1]
    /** Whoever wants to be asked doesn't like it when nobody asks. */
    const fits = ({ quiet }: { quiet?: true }) => !(quiet && hopes.includes(who))
    /** "Won't let Dana help" next to "whenever Dana feels like cooking". */
    const helped = (index: number) => sign === 'Taurus' && seats[who] === '식신' && index === 1
    const i = pickOf(
      GETS[sign],
      turnOfPerson(person, GETS[sign].length),
      (row, index) => fits(row) && !helped(index) && !(sameSign && index === taken.gets)
    )
    const j = pickOf(
      seat.scenes,
      turnAmong(person.day, seatOf) % seat.scenes.length,
      (row, index) => fits(row) && !(sameSeat && index === taken.keeps)
    )
    if (who === 0) Object.assign(taken, { gets: i, keeps: j })

    const keep = seat.scenes[j]
    if ((sure && GETS[sign][i].quiet) || keep.quiet) quiet.push(who)
    const note = NOTES[sign][i]
    const animal = ANIMAL_NAME[person.animal]
    const holes = {
      ...names,
      S: bi(SIGN_NAME[sign]),
      g: bi(SIGN_GLOSS[sign]),
      s: fillPart(seat.says, names),
      X: animal,
      x: withArticle(animal),
    }
    const whyRow = !sure ? 'seat' : sameSign ? 'same' : venusTold ? 'again' : 'sign'
    return {
      who,
      gets: sure ? { id: `pull.gets.${sign}.${i}`, text: fill(GETS[sign][i].line, names) } : null,
      missing: sure ? null : fill(NO_VENUS[person.timeKnown ? 'city' : 'time'], names),
      keeps: { id: `pull.keeps.${seats[who]}.${j}`, text: fill(keep.line, names) },
      why: {
        text: fill(WHY_PULL[whyRow], holes),
        from: sure ? 'sky' : 'saju',
        ours: false,
        how: fill(HOW_PULL, holes),
      },
      note: bi(
        sure
          ? versionFor(couple.voice, { any: note.couple, married: note.married })
          : versionFor(couple.voice, { any: keep.note, married: keep.noteMarried })
      ),
    }
  }
  return { pulls: [card(0), card(1)], quiet }
}
