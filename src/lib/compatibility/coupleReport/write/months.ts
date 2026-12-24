/** The easiest month of the year for two, and the hardest one where there is one. */
import { monthDay, yearSpanLabel } from '../dates/labels'
import type { MonthForTwo, PickedMonths } from '../dates/pickMonths'
import { ANIMAL_NAME, ANIMAL_OF_BRANCH } from '../facts/letters'
import {
  BEST_MONTH,
  BEST_MONTH_APRIL,
  BEST_MONTH_FRAME,
  BIRTH_ANIMAL,
  DATES_TITLE,
  MONTH_TIE,
  SLOW_MONTH,
  SLOW_MONTH_DAY,
  SLOW_MONTH_FRAME,
  WHY_MONTHS,
} from '../text/dates'
import { bi, fill, fillPart, joined, pickRow, type Row } from '../text/fill'
import { HOW } from '../text/why'
import type { Bi, DateGroup, DateItem, IsoDate, Who } from '../types'
import { hold, versionFor, type Couple } from './couple'
import type { Proposed } from './dayList'
import { animalFacts, isHard, STRENGTH } from './dayReasons'
import { reason, wordsIn } from './reason'

const BOTH = [0, 1] as const
/** Adding up what a month does for two people is our own idea. */
const more = { how: HOW.months, ours: true }
const MOST_WORDS = 30

const itemOf = ({ from, to }: MonthForTwo, text: Bi): DateItem => ({
  from,
  to,
  /** The month is often a year away, and the days above it are next week. */
  label: yearSpanLabel(from, to),
  text,
})

type AnimalFact = ReturnType<typeof animalFacts>[number] & { who: Who | 'both' }

/** What the animal of the month is to each of the two, the strongest tie of each, or one for both. */
function tiesOf(couple: Couple, { branch }: MonthForTwo, hard: boolean): AnimalFact[] {
  const found = BOTH.map((who) =>
    animalFacts(couple, who, branch)
      .filter(({ kind }) => isHard(kind) === hard)
      .sort((p, q) => STRENGTH[q.kind] - STRENGTH[p.kind])
  )
  const shared = found[0].find(({ kind, Y }) =>
    found[1].some((other) => kind !== 'helper' && other.kind === kind && other.Y.en === Y.en)
  )
  if (shared) return [{ ...shared, who: 'both' }]
  return BOTH.flatMap((who) => (found[who][0] ? [{ ...found[who][0], who }] : []))
}

const animalOf = ({ branch }: MonthForTwo) => ({ X: ANIMAL_NAME[ANIMAL_OF_BRANCH[branch]] })
/** "Ana's Dog day", "Ben's Tiger year", "the Dog day you were both born on" */
function birthAnimal(couple: Couple, { kind, who, Y }: AnimalFact): Bi {
  const half = kind.endsWith('Year') ? 'year' : 'day'
  if (who === 'both') return fillPart(BIRTH_ANIMAL[`${half}Both`], { Y })
  return fillPart(BIRTH_ANIMAL[half], { ...hold(couple, { N: who }), Y })
}

/**
 * The best months nearly always belong to a partner of somebody's birthday, and that is a reason.
 * Empty when nothing says why it is easier than the others. Then the part stays out.
 */
function whyBest(couple: Couple, best: MonthForTwo, only: boolean): Bi[] {
  const X = animalOf(best)
  const said = tiesOf(couple, best, false).map((fact) => {
    if (fact.kind === 'helper' && fact.who !== 'both') {
      return fillPart(MONTH_TIE.helper, hold(couple, { N: fact.who }))
    }
    const row = fact.kind.startsWith('partner') ? MONTH_TIE.partner : MONTH_TIE.team
    return fillPart(row, { o: birthAnimal(couple, fact) })
  })
  if (said.length === 0) return only ? [fill(WHY_MONTHS.only, X)] : []
  const one = fill(WHY_MONTHS.best, { ...X, p: said[0] })
  if (said.length === 1) return [one]
  return [fill(WHY_MONTHS.bestBoth, { ...X, p: said[0], q: said[1] }), one]
}

/** Null when no animal explains it. Then the month isn't named at all. */
function whySlow(couple: Couple, slow: MonthForTwo): Bi | null {
  const X = animalOf(slow)
  const facts = tiesOf(couple, slow, true)
  const [p, q] = facts.map((fact) => birthAnimal(couple, fact))
  if (!p) return null
  if (q) return fill(WHY_MONTHS.oddsBoth, { ...X, p, q })
  const row: Row = facts[0].kind.startsWith('across') ? WHY_MONTHS.opposite : WHY_MONTHS.odds
  return fill(row, { ...X, p })
}

/** `good`: the days of the list above that are good for both. One of them may be in the hard month. */
export function writeMonths(
  couple: Couple,
  { year, rest, best, only, slow }: PickedMonths,
  proposed: Proposed,
  good: IsoDate[]
): DateGroup | null {
  const whys = best ? whyBest(couple, best, only) : []
  if (!best || !whys.length) return null
  const Y: Bi = { en: String(year), ko: String(year) }
  const when = rest ? 'rest' : 'year'
  const withTaxes =
    couple.voice === 'married' && best.from <= `${year}-04-15` && best.to >= `${year}-04-15`
  const idea = withTaxes ? bi(BEST_MONTH_APRIL) : proposed.first(couple, BEST_MONTH, couple.turn)!
  const items = [itemOf(best, joined(fill(BEST_MONTH_FRAME[when], { Y }), idea))]
  const d = slow && whySlow(couple, slow)
  if (!d) {
    const why = reason(WHY_MONTHS.one, { c: whys[0] }, 'saju', more)
    return { title: bi(DATES_TITLE.months), items, why }
  }
  const [row] = pickRow(SLOW_MONTH, couple.turn)
  const day = good.find((date) => date >= slow.from && date <= slow.to)
  const hint = day ? fill(SLOW_MONTH_DAY, { D: monthDay(day) }) : bi(versionFor(couple.voice, row))
  items.push(itemOf(slow, joined(fill(SLOW_MONTH_FRAME[when], { Y }), hint)))
  items.sort((p, q) => (p.from < q.from ? -1 : 1))
  const both = whys.map((c) => reason(WHY_MONTHS.two, { c, d }, 'saju', more))
  return {
    title: bi(DATES_TITLE.months),
    items,
    why: both.find(({ text }) => wordsIn(text.en) <= MOST_WORDS) ?? both[both.length - 1],
  }
}
