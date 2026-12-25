/**
 * The report for somebody with a crush. It is about how to ask, never about what the other one
 * feels, and it never takes "ok" or silence for a yes.
 */
import { ANIMAL_NAME, type Animal } from '../facts/letters'
import { elementOfSign } from '../facts/sky'
import { HOURS } from '../text/hours'
import {
  ASK_BY_MERCURY,
  ASK_BY_PICTURE,
  CRUSH,
  FRIDAY,
  MESSAGE_BY_VENUS,
  MESSAGE_PLAIN,
  WRITE_AT,
  WRITE_BY_DAY,
} from '../text/crush'
import { bi, fill, pickRow, withArticle, type Holes, type Row } from '../text/fill'
import { SEND } from '../text/fixed'
import { MISREAD } from '../text/misread'
import { PICTURE_THING } from '../text/pictures'
import { HOW, MERCURY_GLOSS } from '../text/why'
import { SIGN_NAME } from '../text/words'
import {
  COUPLE_REPORT_VERSION,
  type Bi,
  type CoupleReport,
  type Line,
  type WeekRow,
} from '../types'
import { isQuick, marsOf } from './argue'
import { writeBasis } from './basis'
import { hold, withoutSecondName, type Couple } from './couple'
import { viewOf, writePairName } from './pairName'
import { reason } from './reason'
import { writePicture } from './share'
import { signLike } from './signs'

/** The visitor is always the first one here, the other person the second one. */
const OTHER = 1

const EARLY: ReadonlySet<Animal> = new Set(['tiger', 'rabbit', 'dragon'])

export function writeCrush(couple: Couple): CoupleReport {
  const { Mercury, Venus } = couple.people[OTHER].sky
  const { picture, animal } = couple.people[OTHER]
  const ask = Mercury.signSure ? ASK_BY_MERCURY[Mercury.sign] : null
  const names = hold(couple, { N: OTHER })
  const sky: Holes = {
    ...names,
    S: bi(SIGN_NAME[Mercury.sign]),
    g: bi(MERCURY_GLOSS[Mercury.sign]),
  }
  const pictured: Holes = { ...names, P: bi(PICTURE_THING[picture]) }

  const lead: Line = {
    id: `crush.lead.${ask ? Mercury.sign : picture}`,
    text: fill((ask ?? ASK_BY_PICTURE[picture]).lead, names),
    why: ask
      ? reason(CRUSH.whyLead, sky, 'sky')
      : reason(CRUSH.whyLeadPicture, pictured, 'saju', { how: CRUSH.howPicture, ours: true }),
  }
  const short = ask ? fill(CRUSH.shortWhy, sky) : fill(CRUSH.shortWhyPicture, pictured)
  const pairName = writePairName(couple)
  /** The other one never agreed to be talked about, so nothing that is sent or drawn has the name. */
  const quiet = withoutSecondName(couple)
  const quietLine = fill((ask ?? ASK_BY_PICTURE[picture]).lead, hold(quiet, { N: OTHER }))
  const sharePicture = writePicture(quiet, {
    pairName,
    line: quietLine,
    short,
    argument: null,
  })

  const week: WeekRow[] = [
    ...(ask
      ? [
          {
            topic: 'texting' as const,
            title: bi(CRUSH.phoneTitle),
            id: `crush.phone.${Mercury.sign}`,
            text: fill(ask.phone, names),
            /** The planet and the sign of the first line, which has just given that reason. */
            why: null,
          },
        ]
      : []),
    { topic: 'clocks', title: bi(CRUSH.hoursTitle), ...whenToWrite(animal, names) },
  ]

  const note = Venus.signSure ? MESSAGE_BY_VENUS[Venus.sign] : null
  const friend = fill(CRUSH.message, { f: bi((ask ?? ASK_BY_PICTURE[picture]).friend) })
  const topic = shortLabel(couple)
  const alsoRare: Line[] = []
  return {
    v: COUPLE_REPORT_VERSION,
    kind: couple.kind,
    form: 'crush',
    under18: false,
    people: [viewOf(couple, 0), viewOf(couple, OTHER)],
    you: couple.you,
    lead,
    underLead: fill(CRUSH.underLead, names),
    pairName,
    alsoRare,
    inShort: null,
    pulls: null,
    week,
    argument: null,
    misread: writeMisread(couple),
    notes: {
      items: [
        {
          from: 0,
          to: OTHER,
          text: fill(note?.message ?? MESSAGE_PLAIN, { D: bi(FRIDAY) }),
          tease: null,
        },
      ],
      why: note
        ? reason(
            CRUSH.whyMessage,
            { ...names, S: bi(SIGN_NAME[Venus.sign]), g: signLike(couple.people[OTHER], 'Venus') },
            'sky'
          )
        : reason(CRUSH.whyMessagePlain, {}, 'both', { ours: true }),
    },
    closing: bi(CRUSH.closing),
    dates: null,
    picture: sharePicture,
    messages: {
      button: bi(CRUSH.button),
      message: friend,
      /** Nobody asks a friend how many of the lines are true. */
      messageWithTicks: friend,
      reply: fill(CRUSH.reply, { P: topic }),
      linkTop: couple.names[0]
        ? fill(CRUSH.linkTop, { ...hold(couple, { A: 0 }), P: topic })
        : fill(CRUSH.linkTopUnnamed, { P: topic }),
      linkTitle: sharePicture.names,
      linkText: fill(SEND.linkText, { L: quietLine }),
    },
    ask: null,
    basis: writeBasis(couple, { lead, alsoRare }),
  }
}

/** "the Mountain" in a text to a friend, whatever name was typed: it can end up in a group chat. */
function shortLabel(couple: Couple): Bi {
  const { en, ko } = viewOf(couple, OTHER).pictureName
  return { en: en.charAt(0).toLowerCase() + en.slice(1), ko }
}

/** A clock time only between 9 am and 9 pm. */
function whenToWrite(animal: Animal, names: Holes): Line {
  const at: Row | undefined = WRITE_AT[animal]
  const holes = {
    ...names,
    X: ANIMAL_NAME[animal],
    x: withArticle(ANIMAL_NAME[animal]),
    H: bi(HOURS[animal].when),
  }
  if (at) {
    return {
      id: `crush.hours.${animal}`,
      text: fill(at, names),
      why: reason(CRUSH.whyHours, holes, 'saju', { how: HOW.hours, ours: true }),
    }
  }
  const side = EARLY.has(animal) ? 'early' : 'late'
  return {
    id: `crush.hours.${side}`,
    text: fill(WRITE_BY_DAY[side], names),
    why: reason(side === 'early' ? CRUSH.whyEarly : CRUSH.whyLate, holes, 'saju', {
      how: HOW.hours,
      ours: true,
    }),
  }
}

const QUICK_SIGN: Bi = { en: 'quick', ko: '빠른' }
const SLOW_SIGN: Bi = { en: 'slow', ko: '느린' }

/** One sentence of the visitor that the other one would hear differently. */
function writeMisread(couple: Couple): CoupleReport['misread'] {
  const [own, other] = [marsOf(couple, 0), marsOf(couple, OTHER)]
  if (!own || !other) return null
  const [{ says, quick, slow }, index] = pickRow(MISREAD[own], Math.floor(couple.turn / 8))
  const [mine, theirs] = couple.people.map((person) => bi(SIGN_NAME[person.sky.Mars.sign]))
  const names = hold(couple, { N: OTHER })
  const why = mine.en === theirs.en ? CRUSH.whyMisreadSame : CRUSH.whyMisread
  return {
    title: bi(CRUSH.misreadTitle),
    line: {
      id: `crush.misread.${own}.${index}`,
      text: fill(CRUSH.misread, {
        ...names,
        s: bi(says),
        h: bi(isQuick(elementOfSign(other)) ? quick : slow),
      }),
      why: reason(
        why,
        {
          ...names,
          ...{ S: mine, T: theirs },
          g: signLike(couple.people[0], 'Mars'),
          h: isQuick(elementOfSign(other)) ? QUICK_SIGN : SLOW_SIGN,
        },
        'sky',
        { ours: true }
      ),
    },
  }
}
