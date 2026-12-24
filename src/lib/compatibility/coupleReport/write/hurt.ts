/** "Where it can hurt": one card per person, from Mars (how somebody gets mad) and Mercury (how they say so). */
import { elementOfSign } from '../facts/sky'
import { turnOfPerson } from '../labels'
import { bi, fill } from '../text/fill'
import { HURT_TITLE } from '../text/fixed'
import { HOW_HURT, HURT, SIGN_KIND, WHY_HURT, type Hurt } from '../text/hurt'
import { SIGN_NAME } from '../text/words'
import type { CoupleReport, HurtCard, Who } from '../types'
import { looksOut } from './acts'
import { isQuick } from './argue'
import { hold, otherOf, type Couple } from './couple'
import { phoneOf } from './phones'
import { reason } from './reason'

/** The rows for one person. Without a sure Mercury sign nothing is said about the words. */
function rowsOf({ people }: Couple, who: Who): readonly Hurt[] {
  const { Mars, Mercury } = people[who].sky
  const mars = elementOfSign(Mars.sign)
  const mixed = Mercury.signSure && isQuick(mars) !== isQuick(elementOfSign(Mercury.sign))
  return HURT[mars][mixed ? 'mixed' : 'even']
}

/**
 * Null when a Mars sign is not sure. `looks`: who asks or notices elsewhere in the report, so that
 * nobody overlooks something here whom another part praises for seeing it.
 */
export function writeHurt(couple: Couple, looks: readonly Who[]): CoupleReport['hurt'] {
  if (!couple.people.every(({ sky }) => sky.Mars.signSure)) return null
  let taken: Hurt | null = null
  const card = (who: Who): HurtCard => {
    const other = otherOf(who)
    const rows = rowsOf(couple, who)
    const from = turnOfPerson(couple.people[who], rows.length)
    const sees = looks.includes(other) || looksOut(couple, other)
    const order = rows.map((_, step) => rows[(from + step) % rows.length])
    const row = order.find((one) => one !== taken && !(one.careless && sees)) ?? order[0]
    taken = row
    const names = hold(couple, { N: who, O: other })
    const phone = phoneOf(couple, who)
    return {
      who,
      text: fill(row.text, names),
      tell: phone && fill(phone.phone.tell, names),
      say: bi(row.say),
    }
  }
  const cards: [HurtCard, HurtCard] = [card(0), card(1)]
  const [a, b] = couple.people.map(({ sky }) => sky)
  const sure = a.Mercury.signSure && b.Mercury.signSure
  const [mine, theirs] = [elementOfSign(a.Mars.sign), elementOfSign(b.Mars.sign)]
  return {
    title: bi(HURT_TITLE),
    cards,
    why: reason(
      WHY_HURT[mine === theirs ? 'same' : 'two'],
      {
        ...hold(couple, { A: 0, B: 1 }),
        K: bi(SIGN_KIND[mine]),
        L: bi(SIGN_KIND[theirs]),
        S: bi(SIGN_NAME[a.Mars.sign]),
        T: bi(SIGN_NAME[a.Mercury.sign]),
        U: bi(SIGN_NAME[b.Mars.sign]),
        V: bi(SIGN_NAME[b.Mercury.sign]),
      },
      'sky',
      { ours: true, how: HOW_HURT[sure ? 'both' : 'mars'] }
    ),
  }
}
