/**
 * The fact sheet: everything the AI gets to know about one person, in one language. Our code has worked it
 * out, the AI may only tell it. Pure: the same facts give the same sheet.
 *
 *   pen.ts       dates and lines in one language, and the list of days that stand in the text
 *   words.ts     what planets, angles, letters and traits stand for
 *   letters.ts   the saju side: letters, pairs, clashes
 *   sky.ts       the Western side: slow and fast planets, the twelve parts of the chart
 *   holidays.ts  days everybody knows
 *   desk.ts      all of it for one person, worked out once
 *   chart.ts, year.ts, turns.ts, people.ts, couple.ts, life.ts, months.ts    the parts of the sheet
 *
 * The days come from ../../facts/picks: no part of the sheet picks a day of its own.
 */
import { toCome } from '../../facts/picks'
import type { MakeFactSheet } from '../types'
import { chartPart, readerPart, traitsPart } from './chart'
import { deskOf } from './desk'
import { moneyPart, restPart, tightPart, workPart } from './life'
import { monthsPart, surePart } from './months'
import { finish } from './pen'
import { goodDaysPart, meetPart, textDaysOf, twoPart } from './people'
import { turnsPart } from './turns'
import { aroundPart, stretchPart, yearPart } from './year'

export const factSheet: MakeFactSheet = (facts, options) => {
  const d = deskOf(facts, options)
  const lines = [
    readerPart,
    chartPart,
    yearPart,
    aroundPart,
    stretchPart,
    turnsPart,
    d.together ? twoPart : meetPart,
    goodDaysPart,
    tightPart,
    workPart,
    moneyPart,
    restPart,
    traitsPart,
    monthsPart,
    surePart,
  ].flatMap((part) => part(d))
  const { text, days, past, starts, ends } = finish(lines, d.pen)
  const good = [...d.picks.meet.map((x) => x.day.date), ...d.extra.map((x) => x.date)]
  return {
    lang: d.pen.lang,
    version: d.version,
    text,
    days,
    past,
    starts,
    ends,
    good: [...new Set(good)].sort(),
    main: d.picks.main?.day.date ?? null,
    hard: toCome(facts, d.heavy).map(({ from, to }) => ({ from, to })),
    asks: d.picks.asks.map(({ from, to }) => ({ from, to })),
    age: d.c.ageOnJan1,
    timeKnown: d.timed,
    extra: textDaysOf(d),
  }
}
