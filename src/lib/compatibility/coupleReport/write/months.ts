/** The easiest month of the year for two, and at most one slow one before it. */
import { monthName, yearSpanLabel } from '../dates/labels'
import type { MonthForTwo, PickedMonths } from '../dates/pickMonths'
import { ANIMAL_NAME, ANIMAL_OF_BRANCH } from '../facts/letters'
import {
  BEST_MONTH,
  BEST_MONTH_APRIL,
  BEST_MONTH_FRAME,
  DATES_TITLE,
  SLOW_MONTH,
  WHY_MONTHS,
} from '../text/dates'
import { bi, fill, joined, pickRow } from '../text/fill'
import { HOW } from '../text/why'
import type { Bi, DateGroup, DateItem, Who } from '../types'
import { hold, versionFor, type Couple } from './couple'
import type { Proposed } from './dayList'
import { reason } from './reason'

/** Adding up what a month does for two people is our own idea. */
const more = { how: HOW.months, ours: true }

const animalOf = ({ branch }: MonthForTwo) => ({ X: ANIMAL_NAME[ANIMAL_OF_BRANCH[branch]] })
const itemOf = ({ from, to }: MonthForTwo, text: Bi): DateItem => ({
  from,
  to,
  /** The month is often a year away, and the days above it are next week. */
  label: yearSpanLabel(from, to),
  text,
})

function whyBest(couple: Couple, best: MonthForTwo): Bi {
  const helped = ([0, 1] as const).filter((who) => best.luck[who].tone === 'supportive')
  if (helped.length === 2) return fill(WHY_MONTHS.helpsBoth, animalOf(best))
  if (helped.length === 0) return fill(WHY_MONTHS.light, animalOf(best))
  return fill(WHY_MONTHS.helpsOne, { ...animalOf(best), ...hold(couple, { N: helped[0] as Who }) })
}

export function writeMonths(
  couple: Couple,
  { year, rest, best, slow }: PickedMonths,
  proposed: Proposed
): DateGroup | null {
  if (!best) return null
  const Y: Bi = { en: String(year), ko: String(year) }
  const withTaxes =
    couple.voice === 'married' && best.from <= `${year}-04-15` && best.to >= `${year}-04-15`
  const idea = withTaxes ? bi(BEST_MONTH_APRIL) : proposed.first(couple, BEST_MONTH, couple.turn)!
  const items = [
    itemOf(best, joined(fill(rest ? BEST_MONTH_FRAME.rest : BEST_MONTH_FRAME.year, { Y }), idea)),
  ]
  const c = whyBest(couple, best)
  if (!slow)
    return {
      title: bi(DATES_TITLE.months),
      items,
      why: reason(WHY_MONTHS.best, { c }, 'saju', more),
    }

  const [row] = pickRow(SLOW_MONTH, couple.turn)
  items.unshift(itemOf(slow, fill(versionFor(couple.voice, row), { M: monthName(best.from) })))
  const d = fill(WHY_MONTHS.presses, animalOf(slow))
  return {
    title: bi(DATES_TITLE.months),
    items,
    why: reason(WHY_MONTHS.both, { c, d }, 'saju', more),
  }
}
