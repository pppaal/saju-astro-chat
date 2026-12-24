/**
 * Best hours of the two day animals, and the hour in the middle to talk. Our own rule. No other part
 * of the report names a clock time.
 */
import { ANIMAL_NAME, FIRST_HOUR, type Animal } from '../facts/letters'
import { turnOfPerson } from '../labels'
import { bi, fill, joined, pickRow, withArticle, type Row } from '../text/fill'
import { ASLEEP, HOURS, HOURS_TITLE, TALK } from '../text/hours'
import { HOW, WHY_HOURS } from '../text/why'
import type { Bi, Line, Who } from '../types'
import { hold, otherOf, versionFor, type Couple } from './couple'
import { reason } from './reason'

const EARLY: ReadonlySet<Animal> = new Set(['tiger', 'rabbit', 'dragon', 'snake'])
const LATE: ReadonlySet<Animal> = new Set(['dog', 'pig', 'rat', 'ox'])
/** From this many hours apart, one of the two is asleep when the other one wakes up. */
const FAR_APART = 8

/** Middle of the two hours: 0 for the Rat, 8 for the Dragon. */
const middleOf = (animal: Animal) => (FIRST_HOUR[animal] + 1) % 24
/** Hours from a to b, going forward. */
const ahead = (a: number, b: number) => (b - a + 24) % 24
const hoursApart = (a: Animal, b: Animal) =>
  Math.min(ahead(middleOf(a), middleOf(b)), ahead(middleOf(b), middleOf(a)))

const FIRST_TALK = 8
const LAST_TALK = 22
/** Somebody is under 18: nobody is asked to talk later than nine. */
const LAST_TALK_YOUNG = 21

export function writeHours(couple: Couple): Line & { title: Bi } {
  const animals = [couple.people[0].animal, couple.people[1].animal] as const
  const title = animals.every((animal) => EARLY.has(animal))
    ? 'morning'
    : animals.some((animal) => LATE.has(animal)) &&
        (animals.every((animal) => LATE.has(animal)) || isFar(...animals))
      ? 'evening'
      : 'any'
  return { title: bi(HOURS_TITLE[title]), ...bestHours(couple, animals) }
}

const isFar = (a: Animal, b: Animal) =>
  hoursApart(a, b) >= FAR_APART && ((EARLY.has(a) && LATE.has(b)) || (LATE.has(a) && EARLY.has(b)))

function bestHours(couple: Couple, animals: readonly [Animal, Animal]): Line {
  const [x, y] = animals
  if (x === y) {
    const { both, bothYoung: young, when } = HOURS[x]
    /** One animal twice: the turn moves in steps of twelve. */
    const [row, i] = pickRow(both, Math.floor(couple.turn / 12))
    return {
      id: `week.clocks.${x}.both.${i}`,
      text: fill(couple.minors.every(Boolean) && young ? young : row),
      why: reason(
        WHY_HOURS.same,
        { X: ANIMAL_NAME[x], x: withArticle(ANIMAL_NAME[x]), H: bi(when) },
        'saju',
        { how: HOW.hours, ours: true }
      ),
    }
  }
  const holes = {
    ...hold(couple, { A: 0, B: 1 }),
    X: ANIMAL_NAME[x],
    Y: ANIMAL_NAME[y],
    x: withArticle(ANIMAL_NAME[x]),
    y: withArticle(ANIMAL_NAME[y]),
    H: bi(HOURS[x].when),
    I: bi(HOURS[y].when),
  }
  const why = reason(WHY_HOURS.two, holes, 'saju', { how: HOW.hours, ours: true })
  const say = (row: Row, who: Who) => fill(row, hold(couple, { N: who, O: otherOf(who) }))
  /** An adult and somebody under 18: nothing that sounds like the two are up at night together. */
  const mixed = couple.minors[0] !== couple.minors[1]
  const lineOf = (who: Who): readonly [Row, number | 'young' | 'child' | 'adult'] => {
    const { lines, young, child, adult } = HOURS[animals[who]]
    const minor = couple.minors[who]
    if (mixed && minor && child) return [child, 'child']
    if (mixed && !minor && adult) return [adult, 'adult']
    return minor && young
      ? [young, 'young']
      : pickRow(lines, turnOfPerson(couple.people[who], lines.length, 12))
  }

  if (isFar(x, y)) {
    const late: Who = LATE.has(x) ? 0 : 1
    const [awake, i] = lineOf(late)
    const place = mixed ? 'young' : couple.voice === 'married' ? 'home' : 'apart'
    const [asleep, j] = pickRow(ASLEEP[place], turnOfPerson(couple.people[otherOf(late)], 2, 12))
    return {
      id: `week.clocks.${animals[late]}.${i}+asleep.${place}.${j}`,
      text: joined(say(awake, late), say(asleep, otherOf(late))),
      why,
    }
  }
  /** Earlier hours first, seen from four in the morning. */
  const dayOrder = (animal: Animal) => ahead(3, FIRST_HOUR[animal])
  const first: Who = dayOrder(x) < dayOrder(y) ? 0 : 1
  const order = [first, otherOf(first)] as const
  const picked = order.map(lineOf)
  return {
    id: `week.clocks.${order.map((who, at) => `${animals[who]}.${picked[at][1]}`).join('+')}`,
    text: joined(...order.map((who, at) => say(picked[at][0], who))),
    why,
  }
}

/**
 * The full hour halfway between the two, the short way round. When that is in the middle of the
 * night, the first or the last hour of a normal day, whichever is closer.
 */
function talkHour(
  x: Animal,
  y: Animal,
  last: number
): { hour: number; how: 'between' | 'inside' | 'near' | 'earlier' | 'later' } {
  const byDay = (hour: number) => hour >= FIRST_TALK && hour <= last
  const closest = (hour: number) => (hour > 2 && hour < FIRST_TALK ? FIRST_TALK : last)
  const [a, b] = [middleOf(x), middleOf(y)]
  if (x === y) return byDay(a) ? { hour: a, how: 'inside' } : { hour: closest(a), how: 'near' }
  const [from, gap] = ahead(a, b) <= ahead(b, a) ? [a, ahead(a, b)] : [b, ahead(b, a)]
  const middle = (from + gap / 2) % 24
  /** Half a day apart, the other way round is just as short. */
  const middles = gap === 12 ? [middle, (middle + 12) % 24] : [middle]
  const hour = middles.find(byDay)
  if (hour !== undefined) return { hour, how: 'between' }
  const nearest = closest(middle)
  return { hour: nearest, how: nearest === FIRST_TALK ? 'earlier' : 'later' }
}

export function writeTalkTime(couple: Couple): Line {
  const { hour, how } = talkHour(
    couple.people[0].animal,
    couple.people[1].animal,
    couple.under18 ? LAST_TALK_YOUNG : LAST_TALK
  )
  /** The hour comes from the two animals, so the wording counts the rounds of twelve. */
  const [scene, i] = pickRow(TALK[hour], Math.floor(couple.turn / 12))
  return {
    id: `argument.talk.${hour}.${i}`,
    text: fill(versionFor(couple.voice, scene)),
    why: reason(WHY_HOURS[how], hold(couple, { A: 0, B: 1 }), 'saju', { ours: true }),
  }
}
