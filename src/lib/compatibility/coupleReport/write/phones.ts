/**
 * How the two text, by Mercury. The same wording is used three times: in the week, in "How you can
 * tell" and in the message that goes out, so that everything the report says about a phone belongs
 * together.
 */
import type { Sign } from '../facts/sky'
import type { Row } from '../text/fill'
import { LOUD_PHONES, PHONES, PHONES_MARRIED, PHONES_SAME, type Phone } from '../text/phones'
import { WHY_PHONES } from '../text/why'
import { SIGN_NAME } from '../text/words'
import { bi, fill, joined } from '../text/fill'
import type { Line, Who } from '../types'
import { hold, otherOf, type Couple } from './couple'
import type { Opening } from './lead'
import { reason } from './reason'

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

/** The wording one person gets, or null when Mercury changed signs on that birthday. */
export function phoneOf(couple: Couple, who: Who): { phone: Phone; row: string } | null {
  const { sign, signSure } = couple.people[who].sky.Mercury
  if (!signSure) return null
  const twin = couple.people[otherOf(who)].sky.Mercury
  const shared = twin.signSure && twin.sign === sign
  const index = (couple.turn + (shared ? who : 0)) % 2
  const atHome = couple.voice === 'married' && index === 0 ? PHONES_MARRIED[sign] : undefined
  return { phone: atHome ?? PHONES[sign][index], row: `${sign}.${atHome ? 'home' : index}` }
}

/** The opening says that both are quiet when they argue, so a loud phone needs a bridge. */
const saysQuiet = ({ line }: Opening) => line.id === 'lead.alike-water.0'

/** Null when one of the two Mercury signs is unsure. */
export function writePhones(couple: Couple, opening: Opening): Line | null {
  const phones = [phoneOf(couple, 0), phoneOf(couple, 1)]
  if (!phones[0] || !phones[1]) return null
  const signs = couple.people.map((person) => person.sky.Mercury.sign)
  if (signs[0] === signs[1]) {
    return {
      id: `week.texting.${signs[0]}.same`,
      text: fill(PHONES_SAME[signs[0]]),
      why: reason(WHY_PHONES.same, { S: bi(SIGN_NAME[signs[0]]) }, 'sky'),
    }
  }
  const first: Who = QUICK_FIRST.indexOf(signs[0]) < QUICK_FIRST.indexOf(signs[1]) ? 0 : 1
  const order = [first, otherOf(first)] as const
  const sentence = (who: Who) => {
    const loud: Row | undefined = saysQuiet(opening) ? LOUD_PHONES[signs[who]] : undefined
    return fill(loud ?? phones[who]!.phone.line, hold(couple, { N: who, O: otherOf(who) }))
  }
  return {
    id: `week.texting.${order.map((who) => phones[who]!.row).join('+')}`,
    text: joined(...order.map(sentence)),
    why: reason(
      WHY_PHONES.two,
      {
        ...hold(couple, { A: order[0], B: order[1] }),
        S: bi(SIGN_NAME[signs[order[0]]]),
        T: bi(SIGN_NAME[signs[order[1]]]),
      },
      'sky'
    ),
  }
}
