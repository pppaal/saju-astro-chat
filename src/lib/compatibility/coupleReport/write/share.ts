/** What the picture and the link preview print, and every text that is sent. */
import { CLEAR_TO_STRANGERS } from '../text/argue'
import { bi, fill, type Holes } from '../text/fill'
import { ASK, SEND } from '../text/fixed'
import { PICTURE_YOU } from '../text/pictures'
import type {
  Argument,
  ArgumentTurn,
  Bi,
  PairName,
  ShareMessages,
  SharePicture,
  Who,
} from '../types'
import { turnOfArgument } from './argue'
import { hold, otherOf, type Couple } from './couple'
import { phoneOf } from './phones'

const MOST_CHARACTERS_TO_ASK = 200

/** A quote in the middle of a sentence ends with a comma instead of a period. */
const inside = ({ en, ko }: Bi): Bi => ({ en: en.replace(/\.$/, ','), ko })

/** The name alone, for the picture: no 님, and a capital letter at the start. */
function shortName(couple: Couple, who: Who): Bi {
  const { en, ko } = couple.labels[who]
  const name = couple.names[who]
  const label = who === 0 ? en.charAt(0).toUpperCase() + en.slice(1) : en
  return { en: name ?? label, ko: name ?? ko.replace(/ 님$/, '') }
}

/**
 * The one a stranger gets without having been there. Two people with one sign have equally good ones,
 * and fewer letters are set larger. Counted in English, so that both languages show the same pair.
 */
function clearerOf(couple: Couple, turns: Argument['turns']): Argument['turns'][number] {
  const place = ({ speaker }: ArgumentTurn) =>
    CLEAR_TO_STRANGERS.indexOf(couple.people[speaker].sky.Mars.sign)
  const letters = ({ says, hears }: ArgumentTurn) => says.en.length + hears.en.length
  const [a, b] = turns
  return place(b) - place(a) < 0 || (place(a) === place(b) && letters(b) < letters(a)) ? b : a
}

export function writePicture(
  couple: Couple,
  written: { pairName: PairName; line: Bi; short: Bi; argument: Argument | null }
): SharePicture {
  const [a, b] = [shortName(couple, 0), shortName(couple, 1)]
  return {
    names: { en: `${a.en} & ${b.en}`, ko: `${a.ko} & ${b.ko}` },
    pairName: written.pairName.text,
    pictures: [couple.people[0].picture, couple.people[1].picture],
    line: written.line,
    why: written.short,
    argument:
      couple.under18 || !written.argument ? null : clearerOf(couple, written.argument.turns),
  }
}

/** "{n}" and "{m}" stay in the text: the page counts the ticks. */
const COUNT: Holes = { n: { en: '{n}', ko: '{n}' }, m: { en: '{m}', ko: '{m}' } }

/** Without a name the picture stands in for it, so the name of the pair would say it twice. */
function titleOf(couple: Couple, { names, pairName }: SharePicture): Bi {
  if (!couple.names[0] && !couple.names[1]) return pairName
  if (!couple.names[0] || !couple.names[1]) return names
  return { en: `${names.en}: ${pairName.en}`, ko: `${names.ko}: ${pairName.ko}` }
}

/** One thing it says about the reader, the most personal one there is. */
function messageTo(couple: Couple, receiver: Who): Bi {
  const phone = phoneOf(couple, receiver)
  if (phone) return fill(SEND.message, { you: bi(phone.phone.you) })
  const argument = turnOfArgument(couple, otherOf(receiver))
  return argument
    ? fill(SEND.messageArgument, { s: inside(argument.says), h: argument.hears })
    : fill(SEND.messagePicture, { you: bi(PICTURE_YOU[couple.people[receiver].picture]) })
}

export function writeMessages(couple: Couple, picture: SharePicture): ShareMessages {
  const { you } = couple
  const receiver = otherOf(you)
  const message = messageTo(couple, receiver)
  const ticks = fill(SEND.ticks, COUNT)
  return {
    button: fill(SEND.button, hold(couple, { O: receiver })),
    message,
    messageWithTicks: { en: `${ticks.en} ${message.en}`, ko: `${ticks.ko} ${message.ko}` },
    reply: fill(SEND.reply, COUNT),
    linkTop: couple.names[you]
      ? fill(SEND.linkTop, hold(couple, { N: you }))
      : bi(SEND.linkTopUnnamed),
    linkTitle: titleOf(couple, picture),
    linkText: fill(SEND.linkText, { L: picture.line }),
  }
}

/** One ready question for the counselor's box. Nobody under 18 is sent there. */
export function writeAsk(couple: Couple): Bi | null {
  if (couple.under18) return null
  const plain = fill(ASK.plain, hold(couple, { O: otherOf(couple.you) }))
  const argument = turnOfArgument(couple, couple.you)
  if (!argument) return plain
  const ask = fill(ASK[couple.form === 'friends' ? 'friends' : 'couple'], {
    ...hold(couple, { O: otherOf(couple.you) }),
    s: inside(argument.says),
    h: argument.hears,
  })
  return ask.en.length <= MOST_CHARACTERS_TO_ASK && ask.ko.length <= MOST_CHARACTERS_TO_ASK
    ? ask
    : plain
}
