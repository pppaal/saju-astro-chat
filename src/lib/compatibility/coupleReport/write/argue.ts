/** The small argument two people keep having, and what ends it. All of it from the two Mars signs. */
import { elementOfSign, type Sign } from '../facts/sky'
import { turnOfPerson } from '../labels'
import { TEMPER, type Beginning } from '../text/argue'
import { bi, fill, fillPart } from '../text/fill'
import { ARGUMENT_TITLE, STARTS, TELLS_TITLE } from '../text/fixed'
import { SIGN_GLOSS, WHY_ARGUMENT, WHY_PHONES } from '../text/why'
import { SIGN_NAME } from '../text/words'
import type { Argument, ArgumentEnd, ArgumentTurn, Bi, Line, Who } from '../types'
import { againstOthers, fitsDecides, looksOut, quotesIn } from './acts'
import { hold, otherOf, versionFor, type Couple } from './couple'
import { writeTalkTime } from './hours'
import { phoneOf } from './phones'
import { reason } from './reason'
import { signLike } from './signs'

/**
 * What `speaker` says and what the other one hears. Null when a Mars sign is unsure. Each half is
 * picked by the birth day of the one it is about. Two people with one sign never get the same words.
 */
export function turnOfArgument(
  couple: Couple,
  speaker: Who
): (ArgumentTurn & { row: string }) | null {
  const listener = otherOf(speaker)
  const [mine, theirs] = [speaker, listener].map((who) => couple.people[who].sky.Mars)
  if (!mine.signSure || !theirs.signSure) return null
  const temper = TEMPER[mine.sign]
  const heardAs = elementOfSign(theirs.sign)
  const ways = temper.says.length
  let said = couple.turn % ways
  let heard = 0
  if (couple.form !== 'crush') {
    const [first, second] = couple.people
    const again = mine.sign === theirs.sign && speaker === 1
    said = turnOfPerson(couple.people[speaker], ways)
    if (again && said === turnOfPerson(first, ways)) said = (said + 1) % ways
    heard = turnOfPerson(couple.people[listener], 3)
    if (again && heard === turnOfPerson(second, 3)) heard = (heard + 1) % 3
  }
  return {
    speaker,
    says: bi(temper.says[said]),
    hears: bi(temper.heardBy[heardAs][heard]),
    row: `${mine.sign}.${said}>${heardAs}.${heard}`,
  }
}

/* ------------------------------------------------------- what starts it -- */

/** What the report has shown before it comes to the argument. */
export interface ShownSoFar {
  /** Everybody who acts while the other one hesitates. */
  actors: readonly Who[]
  /** Whom "Who goes first" shows ahead, or that both are alike there. */
  front: Who | 'even' | null
  /** Everybody whom "in short" shows asking or noticing. */
  looks: readonly Who[]
  /** Everybody who is said to like being left alone. */
  quiet: readonly Who[]
  /** Everything in quotation marks may stand there only once. */
  quotes: string
  /** A joke "in short" is the only one. */
  topics: readonly string[]
}

/** True when this beginning can stand next to everything else the report says. */
function fits(couple: Couple, who: Who, beginning: Beginning, shown: ShownSoFar): boolean {
  const { ahead, careless, about, when } = beginning
  const other = otherOf(who)
  if (careless && (looksOut(couple, other) || shown.looks.includes(other))) return false
  if (careless && shown.quiet.includes(who)) return false
  if (about && shown.topics.includes(about)) return false
  const said = quotesIn(shown.quotes)
  if (quotesIn(when[0]).some((quote) => said.includes(quote))) return false
  if (!ahead) return true
  const actor = ahead === 'N' ? who : other
  if (shown.front !== null && shown.front !== actor) return false
  return fitsDecides(couple, actor) && !againstOthers(shown.actors, actor)
}

/** What sets this one off, and its number in the table. Starts at the one of the own birth day. */
function beginningOf(
  couple: Couple,
  who: Who,
  shown: ShownSoFar,
  taken: Beginning | null
): readonly [Beginning, number] {
  const { beginnings } = TEMPER[couple.people[who].sky.Mars.sign]
  const from = turnOfPerson(couple.people[who], beginnings.length)
  for (let step = 0; step < beginnings.length; step += 1) {
    const index = (from + step) % beginnings.length
    const beginning = beginnings[index]
    if (beginning !== taken && fits(couple, who, beginning, shown)) return [beginning, index]
  }
  throw new Error('couple report: every sign has two beginnings that fit everywhere')
}

function writeStart(
  couple: Couple,
  signs: readonly [Sign, Sign],
  [first, i]: readonly [Beginning, number],
  [second, j]: readonly [Beginning, number]
): Line {
  const scene = (who: Who, { when }: Beginning): Bi =>
    fillPart(when, hold(couple, { N: who, O: otherOf(who) }))
  const [S, T] = signs.map((sign) => bi(SIGN_NAME[sign]))
  const same = signs[0] === signs[1]
  const g = same ? bi(SIGN_GLOSS[signs[0]]) : signLike(couple, 0, 'Mars')
  const h = signLike(couple, 1, 'Mars')
  return {
    id: `argument.starts.${signs[0]}.${i}+${signs[1]}.${j}`,
    text: fill(STARTS, { a: scene(0, first), b: scene(1, second) }),
    why: reason(
      WHY_ARGUMENT[same ? 'same' : 'two'],
      { ...hold(couple, { A: 0, B: 1 }), S, T, g, h },
      'sky',
      {
        ours: true,
      }
    ),
  }
}

/** "How you can tell": the phone of whoever has a sure Mercury sign. */
function writeTells(couple: Couple): Argument['tells'] {
  const lines = ([0, 1] as const).flatMap((who) => {
    const found = phoneOf(couple, who)
    return found ? [fill(found.phone.tell, hold(couple, { N: who, O: otherOf(who) }))] : []
  })
  if (!lines.length) return null
  return {
    title: bi(TELLS_TITLE),
    lines,
    why: reason(WHY_PHONES.again, {}, 'sky', { ours: true }),
  }
}

/** Null when Mars changed signs on one of the two birthdays and the time is missing. */
export function writeArgument(couple: Couple, shown: ShownSoFar): Argument | null {
  const turns = [turnOfArgument(couple, 0), turnOfArgument(couple, 1)] as const
  if (!turns[0] || !turns[1]) return null
  const signs = [couple.people[0].sky.Mars.sign, couple.people[1].sky.Mars.sign] as const
  const quotes = `${shown.quotes} “${turns[0].says.en}” “${turns[1].says.en}”`
  const first = beginningOf(couple, 0, { ...shown, quotes }, null)
  const second = beginningOf(
    couple,
    1,
    { ...shown, quotes, topics: [...shown.topics, ...(first[0].about ? [first[0].about] : [])] },
    first[0]
  )
  const endFor = (listener: Who, [{ ends }]: readonly [Beginning, number]): ArgumentEnd => {
    const end = ends[turnOfPerson(couple.people[listener], ends.length)]
    return { listener, say: bi(versionFor(couple.voice, end)) }
  }
  const title =
    couple.form === 'friends' ? 'friends' : couple.voice === 'married' ? 'married' : 'dating'
  const plainTurn = ({ speaker, says, hears }: ArgumentTurn): ArgumentTurn => ({
    speaker,
    says,
    hears,
  })
  return {
    title: bi(ARGUMENT_TITLE[title]),
    starts: writeStart(couple, signs, first, second),
    turns: [plainTurn(turns[0]), plainTurn(turns[1])],
    ends: [endFor(0, first), endFor(1, second)],
    tells: writeTells(couple),
    bestTime: writeTalkTime(couple),
  }
}
