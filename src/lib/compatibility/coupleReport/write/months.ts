/** The easiest month of the year for two, and the hardest one where there is one. */
import { monthDay, yearSpanLabel } from '../dates/labels'
import type { MonthForTwo, PickedMonths } from '../dates/pickMonths'
import { ANIMAL_NAME, ANIMAL_OF_BRANCH } from '../facts/letters'
import { yearIsSure } from '../facts/person'
import {
  BEST_MONTH,
  BEST_MONTH_APRIL,
  BEST_MONTH_FRAME,
  DATES_TITLE,
  MONTH_TIE,
  SLOW_MONTH,
  SLOW_MONTH_DAY,
  SLOW_MONTH_FRAME,
  WHY_MONTHS,
} from '../text/dates'
import { bi, fill, fillPart, joined, pickRow } from '../text/fill'
import { HOW } from '../text/why'
import type { Bi, DateGroup, DateItem, IsoDate, Who } from '../types'
import { hold, versionFor, type Couple } from './couple'
import type { Proposed } from './dayList'
import { rubs } from './dayReasons'
import { reason, wordsIn } from './reason'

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

const MOST_WORDS = 30

/** The best months nearly always belong to a partner of somebody's birth day, and that is a reason. */
function ties(couple: Couple, best: MonthForTwo): Bi[] {
  const [a, b] = couple.people
  const { tie: shared } = best.luck[0]
  if (a.animal === b.animal && (shared === 'partner' || shared === 'team')) {
    const p = fillPart(MONTH_TIE[`${shared}Both`], { Y: ANIMAL_NAME[a.animal] })
    return [fill(WHY_MONTHS.tied, { ...animalOf(best), p })]
  }
  const said = ([0, 1] as const).flatMap((who) => {
    const { tie } = best.luck[who]
    if (tie !== 'partner' && tie !== 'team') return []
    const Y = ANIMAL_NAME[couple.people[who].animal]
    return [fillPart(MONTH_TIE[tie], { ...hold(couple, { N: who }), Y })]
  })
  if (said.length === 0) return []
  const one = fill(WHY_MONTHS.tied, { ...animalOf(best), p: said[0] })
  if (said.length === 1) return [one]
  return [fill(WHY_MONTHS.tiedBoth, { ...animalOf(best), p: said[0], q: said[1] }), one]
}

function whyBest(couple: Couple, best: MonthForTwo): Bi {
  const helped = ([0, 1] as const).filter((who) => best.luck[who].tone === 'supportive')
  if (helped.length === 2) return fill(WHY_MONTHS.helpsBoth, animalOf(best))
  if (helped.length === 0) return fill(WHY_MONTHS.light, animalOf(best))
  return fill(WHY_MONTHS.helpsOne, { ...animalOf(best), ...hold(couple, { N: helped[0] as Who }) })
}

/** The animal of the month against both birth days. Not told where it is one of their own animals. */
function whySlow(couple: Couple, slow: MonthForTwo): Bi {
  const [a, b] = couple.people
  const own = couple.people.flatMap((person) => [
    person.day.branch,
    ...(yearIsSure(person) ? [person.year.branch] : []),
  ])
  const named =
    !own.includes(slow.branch) && [a, b].every(({ day }) => rubs(slow.branch, day.branch))
  if (!named) return fill(WHY_MONTHS.presses, animalOf(slow))
  const holes = {
    ...animalOf(slow),
    ...hold(couple, { A: 0, B: 1 }),
    Y: ANIMAL_NAME[a.animal],
    Z: ANIMAL_NAME[b.animal],
  }
  return fill(a.animal === b.animal ? WHY_MONTHS.rubsSame : WHY_MONTHS.rubs, holes)
}

/** `good`: the good days of the list above. One of them may be in the hard month. */
export function writeMonths(
  couple: Couple,
  { year, rest, best, slow }: PickedMonths,
  proposed: Proposed,
  good: IsoDate[]
): DateGroup | null {
  if (!best) return null
  const Y: Bi = { en: String(year), ko: String(year) }
  const withTaxes =
    couple.voice === 'married' && best.from <= `${year}-04-15` && best.to >= `${year}-04-15`
  const idea = withTaxes ? bi(BEST_MONTH_APRIL) : proposed.first(couple, BEST_MONTH, couple.turn)!
  const items = [
    itemOf(best, joined(fill(rest ? BEST_MONTH_FRAME.rest : BEST_MONTH_FRAME.year, { Y }), idea)),
  ]
  const clauses = [...ties(couple, best), whyBest(couple, best)]
  if (!slow)
    return {
      title: bi(DATES_TITLE.months),
      items,
      why: reason(WHY_MONTHS.best, { c: clauses[0] }, 'saju', more),
    }

  const [row] = pickRow(SLOW_MONTH, couple.turn)
  const day = good.find((date) => date >= slow.from && date <= slow.to)
  const hint = day
    ? fill(pickRow(SLOW_MONTH_DAY, couple.turn)[0], { D: monthDay(day) })
    : bi(versionFor(couple.voice, row))
  items.push(
    itemOf(slow, joined(fill(rest ? SLOW_MONTH_FRAME.rest : SLOW_MONTH_FRAME.year, { Y }), hint))
  )
  items.sort((p, q) => (p.from < q.from ? -1 : 1))
  const d = whySlow(couple, slow)
  const whys = clauses.map((c) => reason(WHY_MONTHS.both, { c, d }, 'saju', more))
  return {
    title: bi(DATES_TITLE.months),
    items,
    why: whys.find(({ text }) => wordsIn(text.en) <= MOST_WORDS) ?? whys[whys.length - 1],
  }
}
