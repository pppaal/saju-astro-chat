/** The easiest month of the year for two. */
import { daysLabel, yearSpanLabel } from '../dates/labels'
import type { MonthForTwo, PickedMonths } from '../dates/pickMonths'
import { ANIMAL_NAME, ANIMAL_OF_BRANCH } from '../facts/letters'
import {
  BEST_MONTH,
  BEST_MONTH_APRIL,
  BEST_MONTH_FRAME,
  BIRTH_ANIMAL,
  DATES_TITLE,
  EASY_IN_MONTH,
  MONTH_TIE,
  WHY_MONTH,
} from '../text/dates'
import { bi, fill, fillPart, joined } from '../text/fill'
import type { Bi, DateGroup, IsoDate, Who } from '../types'
import { hold, type Couple } from './couple'
import type { Proposed } from './dayList'
import { animalFacts, isHard, isPictureOnly, STRENGTH } from './dayReasons'
import { reason, wordsIn } from './reason'

const BOTH = [0, 1] as const
const MOST_WORDS = 30

type AnimalFact = ReturnType<typeof animalFacts>[number] & { who: Who | 'both' }

/** What the animal of the month does for each of the two, the strongest tie of each, or one for both. */
function tiesOf(couple: Couple, { branch }: MonthForTwo): AnimalFact[] {
  const found = BOTH.map((who) =>
    animalFacts(couple, who, branch)
      .filter(({ kind }) => !isHard(kind))
      .sort((p, q) => STRENGTH[q.kind] - STRENGTH[p.kind])
  )
  const shared = found[0].find(({ kind, Y }) =>
    found[1].some((other) => kind !== 'helper' && other.kind === kind && other.Y.en === Y.en)
  )
  if (shared) return [{ ...shared, who: 'both' }]
  return BOTH.flatMap((who) => (found[who][0] ? [{ ...found[who][0], who }] : []))
}

/** "Ben's Candle", and "the Candle" for somebody without a name. */
const pictureOf = (couple: Couple, who: Who, Y: Bi): Bi =>
  isPictureOnly(couple, who, Y)
    ? { en: `the ${Y.en}`, ko: Y.ko }
    : { en: `${couple.labels[who].en}’s ${Y.en}`, ko: `${couple.labels[who].ko}의 ${Y.ko}` }

/** "the old partner of Ana's Dog day", "one of the two helpers of Ben's Candle" */
function sayTie(couple: Couple, { kind, who, Y }: AnimalFact, i: number, all: AnimalFact[]): Bi {
  if (kind === 'helper') {
    const row = i > 0 && all[0].kind === 'helper' ? MONTH_TIE.helperToo : MONTH_TIE.helper
    return fillPart(row, { P: pictureOf(couple, who as Who, Y) })
  }
  const half = kind.endsWith('Year') ? 'year' : kind.endsWith('Month') ? 'month' : 'day'
  const o =
    who === 'both'
      ? fillPart(BIRTH_ANIMAL[`${half}Both`], { Y })
      : fillPart(BIRTH_ANIMAL[half], { ...hold(couple, { N: who }), Y })
  return fillPart(kind.startsWith('partner') ? MONTH_TIE.partner : MONTH_TIE.team, { o })
}

/** Null when nothing says why it is easier than the others. Then the month stays out. */
export function writeMonths(
  couple: Couple,
  { year, rest, best, only, tied }: PickedMonths,
  proposed: Proposed,
  easyDays: readonly IsoDate[]
): DateGroup | null {
  if (!best) return null
  const X = ANIMAL_NAME[ANIMAL_OF_BRANCH[best.branch]]
  const [p, q] = tiesOf(couple, best).map((fact, i, all) => sayTie(couple, fact, i, all))
  if (!p && !only) return null
  const whys = [
    ...(q ? [reason(WHY_MONTH.two, { X, p, q }, 'saju')] : []),
    p ? reason(WHY_MONTH.one, { X, p }, 'saju') : reason(WHY_MONTH.only, { X }, 'saju'),
  ]
  const Y: Bi = { en: String(year), ko: String(year) }
  const withTaxes =
    couple.voice === 'married' && best.from <= `${year}-04-15` && best.to >= `${year}-04-15`
  const idea = withTaxes ? bi(BEST_MONTH_APRIL) : proposed.first(couple, BEST_MONTH, couple.turn)!
  const frame = BEST_MONTH_FRAME[`${rest ? 'rest' : 'year'}${tied ? 'Tied' : ''}`]
  const { from, to } = best
  return {
    title: bi(DATES_TITLE.months),
    items: [
      {
        from,
        to,
        /** The month is often a year away, and the days above it are next week. */
        label: yearSpanLabel(from, to),
        text: joined(
          fill(frame, { Y }),
          idea,
          ...(easyDays.length ? [fill(EASY_IN_MONTH, { D: daysLabel(easyDays) })] : [])
        ),
      },
    ],
    why: whys.find(({ text }) => wordsIn(text.en) <= MOST_WORDS) ?? whys[whys.length - 1],
  }
}
