/**
 * How the two text, by Mercury. The same wording is used three times: in the week, in "How you can
 * tell" and in the message that goes out, so that everything the report says about a phone belongs
 * together.
 */
import type { Sign } from '../facts/sky'
import { turnOfPerson } from '../labels'
import type { Row } from '../text/fill'
import {
  LOUD_PHONES,
  PHONES,
  PHONES_MARRIED,
  PHONES_SAME,
  PHONES_SAME_SOON,
  type Phone,
} from '../text/phones'
import { MERCURY_GLOSS, WHY_PHONES, WHY_SIGNS_AGAIN } from '../text/why'
import { SIGN_NAME } from '../text/words'
import { bi, fill, joined } from '../text/fill'
import type { Line, Who } from '../types'
import { hold, otherOf, type Couple } from './couple'
import { toldPlanets } from './easy'
import type { Opening } from './lead'
import { reason } from './reason'
import { hatesToWait, signLike } from './signs'

/** Quicker phones first: the slower one reads better as the answer. */
const QUICK_FIRST: readonly Sign[] = [
  'Gemini',
  'Sagittarius',
  'Aries',
  'Leo',
  'Libra',
  'Virgo',
  'Aquarius',
  'Capricorn',
  'Scorpio',
  'Cancer',
  'Pisces',
  'Taurus',
]

/** The first wording from `from` on that suits this person and is not taken. */
function indexOf(couple: Couple, who: Who, from: number, taken?: number): number {
  const rows = PHONES[couple.people[who].sky.Mercury.sign]
  const soon = hatesToWait(couple, who)
  /** The reason calls a slow sign slow, so there the words that join the two have to stand. */
  const joined = rows.some((row) => row.joined)
  const suits = (row: Phone) => !soon || (joined ? Boolean(row.joined) : !row.late)
  const order = rows.map((_, step) => (from + step) % rows.length)
  return order.find((index) => index !== taken && suits(rows[index])) ?? from
}

/** The wording one person gets, or null when Mercury changed signs on that birthday. */
export function phoneOf(couple: Couple, who: Who): { phone: Phone; row: string } | null {
  const { sign, signSure } = couple.people[who].sky.Mercury
  if (!signSure) return null
  const twin = couple.people[otherOf(who)].sky.Mercury
  const rows = PHONES[sign]
  const first = indexOf(couple, 0, turnOfPerson(couple.people[0], rows.length))
  /** Two people with one sign never get the same words. */
  const index =
    who === 0
      ? first
      : twin.signSure && twin.sign === sign
        ? indexOf(couple, 1, first + 1, first)
        : indexOf(couple, 1, turnOfPerson(couple.people[1], rows.length))
  const atHome = couple.voice === 'married' && index === 0 ? PHONES_MARRIED[sign] : undefined
  const phone = atHome ?? rows[index]
  return {
    phone: hatesToWait(couple, who) ? { ...phone, ...phone.joined } : phone,
    row: `${sign}.${atHome ? 'home' : index}`,
  }
}

/** One line about both, when they text the same way. */
function sameLine(couple: Couple, sign: Sign): Row {
  const soon = ([0, 1] as const).filter((who) => hatesToWait(couple, who)).length
  const joined = soon ? PHONES_SAME_SOON[sign] : undefined
  return joined ? joined[soon === 2 ? 'both' : 'one'] : PHONES_SAME[sign]
}

/** The opening says that both are quiet when they argue, so a loud phone needs a bridge. */
const saysQuiet = ({ line }: Opening) => line.id === 'lead.alike-water.0'

/** A sentence for everybody whose Mercury sign is sure. Null when neither is. */
export function writePhones(couple: Couple, opening: Opening): Line | null {
  const signs = couple.people.map((person) => person.sky.Mercury.sign)
  const known = ([0, 1] as const)
    .flatMap((who) => {
      const found = phoneOf(couple, who)
      return found ? [{ who, sign: signs[who], ...found }] : []
    })
    .sort((p, q) => QUICK_FIRST.indexOf(p.sign) - QUICK_FIRST.indexOf(q.sign))
  if (!known.length) return null
  const [first, second] = known
  const S = bi(SIGN_NAME[first.sign])
  const told = toldPlanets(couple, opening).has('Mercury')
  if (first.sign === second?.sign) {
    return {
      id: `week.texting.${first.sign}.same`,
      text: fill(sameLine(couple, first.sign)),
      why: reason(
        (told ? WHY_SIGNS_AGAIN : WHY_PHONES).same,
        { S, g: bi(MERCURY_GLOSS[first.sign]) },
        'sky'
      ),
    }
  }
  const sentence = ({ who, sign, phone }: (typeof known)[number]) => {
    const loud: Row | undefined = saysQuiet(opening) ? LOUD_PHONES[sign] : undefined
    return fill(loud ?? phone.line, hold(couple, { N: who, O: otherOf(who) }))
  }
  return {
    id: `week.texting.${known.map(({ row }) => row).join('+')}`,
    text: joined(...known.map(sentence)),
    why: second
      ? reason(
          (told ? WHY_SIGNS_AGAIN : WHY_PHONES).two,
          {
            ...hold(couple, { A: first.who, B: second.who }),
            S,
            T: bi(SIGN_NAME[second.sign]),
            g: told ? bi(MERCURY_GLOSS[first.sign]) : signLike(couple.people[first.who], 'Mercury'),
            h: told
              ? bi(MERCURY_GLOSS[second.sign])
              : signLike(couple.people[second.who], 'Mercury'),
          },
          'sky'
        )
      : reason(
          WHY_PHONES.one,
          {
            ...hold(couple, { N: first.who }),
            S,
            g: signLike(couple.people[first.who], 'Mercury'),
          },
          'sky'
        ),
  }
}
