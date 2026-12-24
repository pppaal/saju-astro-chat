/** "Where this comes from": how it was read, what was left out, which rules are ours. */
import { dayTurnOf, isCloseToTurn } from '../facts/dayTurn'
import { COUPLE_NOTICES } from '../notices'
import { bi, fill, fillPart, joined, type Row } from '../text/fill'
import { DAY_NOTE, LEFT_OUT, METHOD, METHOD_NO_HOUR, OUR_RULES, PROMISE } from '../text/fixed'
import type { Basis, Bi, CoupleReport, LeftOut, Who } from '../types'
import { hold, type Couple } from './couple'
import { writePictures } from './pairName'

const BOTH = [0, 1] as const

function writeMethod(couple: Couple): Bi {
  const without = BOTH.filter((who) => !couple.people[who].timeKnown)
  if (!without.length) return bi(METHOD)
  const missing =
    without.length === 2
      ? bi(METHOD_NO_HOUR.both)
      : fill(METHOD_NO_HOUR.one, hold(couple, { N: without[0] }))
  return joined(bi(METHOD), missing)
}

/** What the missing time or city costs, and which planet changed signs because of it. */
function writeLeftOut(couple: Couple): LeftOut[] {
  const crush = couple.form === 'crush'
  return BOTH.flatMap((person): LeftOut[] => {
    const { timeKnown, placeKnown, sky } = couple.people[person]
    if (timeKnown && placeKnown) return []
    const names = hold(couple, { N: person })
    const rows: Row[] = [timeKnown ? LEFT_OUT.city : crush ? LEFT_OUT.timeCrush : LEFT_OUT.time]
    if (!crush) {
      if (!sky.Mercury.signSure) rows.push(LEFT_OUT.mercury)
      if (!sky.Mars.signSure) rows.push(LEFT_OUT.mars)
      /** The card of a couple says it itself, right where the scene would stand. */
      if (!sky.Venus.signSure && (couple.form !== 'couple' || couple.under18)) {
        rows.push(LEFT_OUT.venus)
      }
    }
    const missing = timeKnown ? 'city' : 'time'
    return rows.map((row) => ({ person, missing, text: fill(row, names) }))
  })
}

/** "10:44 pm", 밤 10시 44분 */
function clock(minute: number): Bi {
  const [hour, rest] = [Math.floor(minute / 60), minute % 60]
  const twelve = hour % 12 || 12
  const two = String(rest).padStart(2, '0')
  return {
    en: `${twelve}:${two} ${hour < 12 ? 'am' : 'pm'}`,
    ko: `${hour === 0 || hour >= 20 ? '밤' : '새벽'} ${twelve}시 ${rest}분`,
  }
}

/** Only for a visitor who typed both birthdays: it says something about a birth time. */
export function writeDayNote(couple: Couple): Bi | undefined {
  const clauses = BOTH.filter((who) => !couple.people[who].timeKnown).map((who) => {
    const person = couple.people[who]
    const names = hold(couple, { N: who })
    if (!person.placeKnown) return { loose: true, text: fillPart(DAY_NOTE.late, names) }
    const { side, minute } = dayTurnOf(person)
    return { loose: false, text: fillPart(DAY_NOTE[side], { ...names, H: clock(minute) }) }
  })
  const notes: Bi[] = []
  if (clauses.length) {
    const [or, last] = [bi(DAY_NOTE.or), bi(DAY_NOTE.if)]
    const a = {
      en: clauses.map(({ text }) => text.en).join(or.en) + last.en,
      ko: clauses.map(({ text }) => text.ko).join(or.ko) + last.ko,
    }
    const loose = clauses.some((clause) => clause.loose)
    notes.push(fill(loose ? DAY_NOTE.frameLoose : DAY_NOTE.frame, { a }))
  }
  for (const who of BOTH) {
    const { birthTime, placeKnown } = couple.people[who]
    if (birthTime && !placeKnown && isCloseToTurn(birthTime)) {
      notes.push(fill(DAY_NOTE.city, hold(couple, { N: who })))
    }
  }
  return notes.length ? joined(...notes) : undefined
}

type Written = Pick<CoupleReport, 'lead' | 'alsoRare' | 'week' | 'pairName'>

/** Only the rules this very report uses. Days and months come with the second request. */
function writeRules(couple: Couple, { lead, alsoRare, week, pairName }: Written): Bi[] {
  const topics = new Set(week.map(({ topic }) => topic))
  const odds = [lead, ...alsoRare].map(({ why }) => why.odds).concat(pairName.odds)
  const counted = odds.some((number) => number?.how === 'counted')
  const crush = couple.form === 'crush'
  return [
    OUR_RULES.planets,
    topics.has('clocks') && OUR_RULES.hours,
    topics.has('start') && OUR_RULES.start,
    topics.has('money') && OUR_RULES.money,
    OUR_RULES.days,
    !crush && OUR_RULES.months,
    counted ? OUR_RULES.numbers : OUR_RULES.numbersExact,
  ]
    .filter((row) => row !== false)
    .map(bi)
}

export function writeBasis(couple: Couple, written: Written): Basis {
  const dayNote = writeDayNote(couple)
  return {
    method: writeMethod(couple),
    pictures: writePictures(couple),
    leftOut: writeLeftOut(couple),
    ourRules: writeRules(couple, written),
    ...(dayNote && { dayNote }),
    ...(couple.under18 && { ageNote: COUPLE_NOTICES.under18 }),
    promise: bi(PROMISE),
  }
}
