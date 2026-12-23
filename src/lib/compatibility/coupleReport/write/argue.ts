/** The small argument two people keep having, and what ends it. All of it from the two Mars signs. */
import { elementOfSign, type Sign } from '../facts/sky'
import { TEMPER } from '../text/argue'
import { bi, fill, fillPart, type Row } from '../text/fill'
import { ARGUMENT_TITLE, STARTS, TELLS_TITLE } from '../text/fixed'
import { WHY_ARGUMENT, WHY_PHONES } from '../text/why'
import { SIGN_NAME } from '../text/words'
import type { Argument, ArgumentEnd, ArgumentTurn, Bi, Line, Who } from '../types'
import { hold, otherOf, versionFor, type Couple } from './couple'
import { writeTalkTime } from './hours'
import type { Opening } from './lead'
import { phoneOf } from './phones'
import { reason, wordsIn } from './reason'

const MOST_WORDS_IN_ONE_SENTENCE = 24

/** What `speaker` says and what the other one hears. Null when a Mars sign is unsure. */
export function turnOfArgument(
  couple: Couple,
  speaker: Who
): (ArgumentTurn & { row: string }) | null {
  const [mine, theirs] = [speaker, otherOf(speaker)].map((who) => couple.people[who].sky.Mars)
  if (!mine.signSure || !theirs.signSure) return null
  const second = mine.sign === theirs.sign && speaker === 1
  const index = (couple.turn + (second ? 1 : 0)) % 2
  const temper = TEMPER[mine.sign]
  const heardAs = elementOfSign(theirs.sign)
  return {
    speaker,
    says: bi(temper.says[index]),
    hears: bi(second ? temper.heardAgain : temper.heardBy[heardAs]),
    row: `${mine.sign}.${index}>${heardAs}`,
  }
}

function writeStart(couple: Couple, signs: readonly [Sign, Sign], opening: Opening): Line {
  const names = hold(couple, { A: 0, B: 1 })
  const again = opening.from === 'alike'
  if (signs[0] === signs[1]) {
    const why = again ? WHY_ARGUMENT.againSame : WHY_ARGUMENT.same
    return {
      id: `argument.starts.${signs[0]}.both`,
      text: fill(STARTS.same, { b: bi(TEMPER[signs[0]].startBoth) }),
      why: reason(why, { S: bi(SIGN_NAME[signs[0]]) }, 'sky'),
    }
  }
  const trigger = (who: Who, korean: 0 | 1): Bi => {
    const { en, ko } = TEMPER[signs[who]].start
    const row: Row = [en, ko[korean]]
    return fillPart(row, hold(couple, { N: who, O: otherOf(who) }))
  }
  const holes = { ...names, S: bi(SIGN_NAME[signs[0]]), T: bi(SIGN_NAME[signs[1]]) }
  const halves = { a: trigger(0, 0), b: trigger(1, 1) }
  const inOne = fill(STARTS.two, halves)
  return {
    id: `argument.starts.${signs.join('+')}`,
    text: wordsIn(inOne.en) <= MOST_WORDS_IN_ONE_SENTENCE ? inOne : fill(STARTS.twoLong, halves),
    why: reason(again ? WHY_ARGUMENT.againTwo : WHY_ARGUMENT.two, holes, 'sky'),
  }
}

/** "How you can tell": the phone of whoever has a sure Mercury sign. */
function writeTells(couple: Couple): Argument['tells'] {
  const lines = ([0, 1] as const).flatMap((who) => {
    const found = phoneOf(couple, who)
    return found ? [fill(found.phone.tell, hold(couple, { N: who, O: otherOf(who) }))] : []
  })
  if (!lines.length) return null
  return { title: bi(TELLS_TITLE), lines, why: reason(WHY_PHONES.again, {}, 'sky') }
}

/** Null when Mars changed signs on one of the two birthdays and the time is missing. */
export function writeArgument(couple: Couple, opening: Opening): Argument | null {
  const turns = [turnOfArgument(couple, 0), turnOfArgument(couple, 1)] as const
  if (!turns[0] || !turns[1]) return null
  const signs = [couple.people[0].sky.Mars.sign, couple.people[1].sky.Mars.sign] as const
  const endFor = (listener: Who): ArgumentEnd => {
    const index = (couple.turn + (signs[0] === signs[1] ? listener : 0)) % 2
    return { listener, say: bi(versionFor(couple.voice, TEMPER[signs[listener]].ends[index])) }
  }
  const title =
    couple.form === 'friends' ? 'friends' : couple.voice === 'married' ? 'married' : 'dating'
  const plain = ({ speaker, says, hears }: ArgumentTurn): ArgumentTurn => ({ speaker, says, hears })
  return {
    title: bi(ARGUMENT_TITLE[title]),
    starts: writeStart(couple, signs, opening),
    turns: [plain(turns[0]), plain(turns[1])],
    ends: [endFor(0), endFor(1)],
    tells: writeTells(couple),
    bestTime: writeTalkTime(couple),
  }
}
