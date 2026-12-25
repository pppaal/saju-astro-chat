/**
 * "You two, in short": the pull, one thing that is easy and one that takes work, right after the
 * headline, each with its own reason. By the planets where they say it, else by the two birth days
 * and by who goes first.
 */
import {
  attractionOf,
  easiestAndHardest,
  EVERYDAY,
  type Attraction,
  type Everyday,
  type Mix,
  type Pairing,
} from '../facts/easy'
import { BIG_PICTURES, starter, type Starter } from '../facts/habits'
import { letterTie, type LetterTie } from '../facts/letterTies'
import { PICTURE_NAME } from '../facts/letters'
import { elementOfSign, SIGNS, type Sign, type SkyElement } from '../facts/sky'
import {
  EASY_BY_DAYS,
  EASY_RULE,
  EASY_SCENES,
  EASY_TITLE,
  HOW_ATTRACTION,
  KIND_RULE,
  PLANET_JOB,
  PULL_BY_MARS,
  PULL_SCENES,
  PULL_TITLE,
  WHY_ATTRACTION,
  WHY_EASY,
  WHY_WORK,
  WORK_BY_START,
  WORK_TITLE,
  type EasyScene,
  type Scenes,
  type WorkByStart,
} from '../text/easy'
import { bi, fill, type Holes, type Row } from '../text/fill'
import { HOW } from '../text/why'
import { PLANET_NAME, SIGN_NAME, SKY_ELEMENT } from '../text/words'
import type { InShort, InShortLine, Who, Why } from '../types'
import { againstOthers, fitsDecides, looksOut, moverOf, quotesIn } from './acts'
import { hold, otherOf, versionFor, type Couple } from './couple'
import type { Opening } from './lead'
import { phoneOf } from './phones'
import { reason } from './reason'
import { hatesToWait } from './signs'
import type { Finding, Findings } from './verdict'

/** What the report has said before it comes to this part. */
export interface Before {
  opening: Opening
  /** Whom "Who goes first" shows ahead, or that both are alike there. */
  front: Who | 'even' | null
  /** Everything in quotation marks may stand there only once. */
  quotes: string
}

type SaidSoFar = Pick<Before, 'front' | 'quotes'> & { actors: readonly Who[] }

export interface ShortAnswer {
  inShort: InShort
  /** Who asks or notices in it: no later part may say that this one didn't. */
  looks: Who[]
  /** Who is quicker in it, and whom it shows ahead at the door. */
  actors: Who[]
  front: Before['front']
  /** Who wants to be asked: no later part may say that this one likes to be left alone. */
  hopes: Who[]
  /** The same findings by name, for the line under the headline. */
  found: Findings
}

type Seats = Record<string, Who>
interface Half<Key> {
  /** What it is about, by name. */
  key: Key
  /** The kinds of the two signs, when a planet says it. */
  pairing?: Pairing
  id: string
  title: Row
  scenes: Scenes
  seats: Seats
  /** The reason names whoever the scene names first. Null when the headline has just given it. */
  why: (first: Who) => Why | null
  /** Which of the versions comes first. */
  turn: number
}

/**
 * Which scene comes first, from the signs themselves. Three signs share an element, so of two pairs
 * that differ in one sign no two begin with the same scene.
 */
const stepsOf = (...signs: readonly Sign[]): number =>
  signs.reduce((sum, sign) => sum + Math.floor(SIGNS.indexOf(sign) / 4), 0)
/** From all four signs of the pull. Whether they fit or not, their places add up to an even number. */
const halfSumOf = (signs: readonly Sign[]): number =>
  Math.floor(signs.reduce((sum, sign) => sum + SIGNS.indexOf(sign), 0) / 2)

const LETTER: Readonly<Record<SkyElement, string>> = { fire: 'F', earth: 'E', air: 'A', water: 'W' }

export function writeInShort(couple: Couple, before: Before): ShortAnswer {
  const { easy: gift, work: effort } = mixesOf(couple, before.opening)
  const easy = gift
    ? byPlanet(couple, gift, 'easy')
    : byDays(couple, before.opening.from === 'decides')
  const work = effort ? byPlanet(couple, effort, 'work') : byStart(couple, before.opening)
  /** The hard part has opened the report, so here only the easy one is left to say. */
  const { contrast } = before.opening
  const said = { ...before, actors: before.opening.actors }
  const [first, second] = contrast
    ? [withContrast(couple, easy, contrast, said), contrast]
    : pickTwo(couple, easy, work, said)
  const pull = writePull(couple, before)
  return {
    inShort: {
      pull: pull && pull.line,
      easy: first.line,
      work: contrast ? null : (second?.line ?? null),
    },
    looks: [...first.looks, ...(second?.looks ?? [])],
    actors: [first, second].flatMap((half) => half?.actors ?? []),
    front: effort || !work ? before.front : (work.seats.G ?? 'even'),
    hopes: [first, second].flatMap((half) => half?.hopes ?? []),
    found: {
      pull,
      easy: findingOf(couple, easy),
      work: work && findingOf(couple, work),
      opened: Boolean(contrast),
    },
  }
}

const findingOf = <Key>(couple: Couple, half: Half<Key>): Finding<Key> => ({
  key: half.key,
  pairing: half.pairing,
  turn: half.turn,
  holes: hold(couple, half.seats),
})

/* ------------------------------------------------------------ the pull -- */

/** Dating and married only, and only when all four signs are sure. */
function writePull(
  couple: Couple,
  before: Before
): { kind: Attraction; holes: Holes; line: InShortLine } | null {
  if (couple.form !== 'couple' || couple.under18) return null
  const found = attractionOf(...couple.people)
  if (!found) return null
  const { kind, from } = found
  /** The headline counts degrees, and across the border of a sign it can say more than the signs. */
  const told = before.opening.facts.some(({ id }) => /^Venus-Mars|venus-mars|warm$/.test(id))
  if (kind === 'slow' && told) return null
  const names = hold(couple, { A: 0, B: 1, M: from, V: otherOf(from) })
  const said = quotesIn(before.quotes)
  const { Mars } = couple.people[from].sky
  const { Venus } = couple.people[otherOf(from)].sky
  const scenes = kind === 'one' ? PULL_BY_MARS[elementOfSign(Mars.sign)] : PULL_SCENES[kind]
  const signs =
    kind === 'one'
      ? stepsOf(Mars.sign, Venus.sign, Venus.sign)
      : halfSumOf(couple.people.flatMap(({ sky }) => [sky.Venus.sign, sky.Mars.sign]))
  const from0 = signs % scenes.length
  const order = scenes.map((_, step) => (from0 + step) % scenes.length)
  const index =
    order.find((i) => !quotesIn(scenes[i].any[0]).some((quote) => said.includes(quote))) ?? from0
  const [S, T] = couple.people.map(({ sky }) => bi(SIGN_NAME[sky.Venus.sign]))
  const [P, Q] = couple.people.map(({ sky }) => bi(SIGN_NAME[sky.Mars.sign]))
  const holes = { ...names, S, T, P, Q }
  return {
    kind,
    holes: names,
    line: {
      id: `short.pull.${kind === 'one' ? `one.${elementOfSign(Mars.sign)}` : kind}.${index}`,
      title: fill(PULL_TITLE[kind], names),
      text: fill(versionFor(couple.voice, scenes[index]), names),
      why: { ...reason(WHY_ATTRACTION[kind], holes, 'sky'), how: fill(HOW_ATTRACTION, holes) },
    },
  }
}

/** Friends, family and everybody under 18 are never read by Venus. */
function mixesOf(couple: Couple, opening: Opening) {
  const planets = EVERYDAY.filter((planet) => planet !== 'Venus' || couple.form === 'couple')
  const { easy, work } = easiestAndHardest(planets, ...couple.people)
  if (easy?.planet !== 'Mars' || opening.from !== 'alike') return { easy, work }
  /** The headline already said how the two make up. */
  const others = planets.filter((planet) => planet !== 'Mars')
  return { easy: easiestAndHardest(others, ...couple.people).easy, work }
}

/** Whose signs the headline or "in short" name, so that no later part has to name them again. */
export function toldPlanets(couple: Couple, opening: Opening): ReadonlySet<Everyday> {
  const { easy, work } = mixesOf(couple, opening)
  const alike = opening.from === 'alike' ? (['Mars'] as const) : []
  return new Set([easy, work].flatMap((mix) => (mix ? [mix.planet] : [])).concat(alike))
}

/** True when "takes work" is about who gets up first. No other part says so a second time. */
export const startsInShort = (couple: Couple, opening: Opening): boolean =>
  !mixesOf(couple, opening).work && byStart(couple, opening) !== null

/* ---------------------------------------------------------- one scene -- */

function fitting(couple: Couple, scene: EasyScene, seats: Seats, before: SaidSoFar): boolean {
  const { ahead, careless } = scene
  const said = quotesIn(before.quotes)
  if (quotesIn(versionFor(couple.voice, scene)[0]).some((quote) => said.includes(quote))) {
    return false
  }
  if (careless && looksOut(couple, seats[careless])) return false
  /** Nobody asks the one question the other one hoped to skip and knows the answer anyway. */
  const knows = scene.unsaid === 'understood' ? (scene.looks ?? []) : []
  if (knows.some((hole) => phoneOf(couple, seats[hole])?.phone.asks)) return false
  if (!ahead) return true
  const actor = seats[ahead]
  if (before.front !== null && before.front !== actor) return false
  return fitsDecides(couple, actor) && !againstOthers(before.actors, actor)
}

/**
 * Nobody says "Nothing" right after "nobody has to explain", and whoever sees a bad day first is not
 * on to the next topic.
 */
function agree(one: EasyScene, seats: Seats, other: EasyScene, others: Seats): boolean {
  if (one.unsaid && other.unsaid && one.unsaid !== other.unsaid) return false
  if (one.about && one.about === other.about) return false
  const looks = (one.looks ?? []).map((hole) => seats[hole])
  return !other.careless || !looks.includes(others[other.careless])
}

interface Picked {
  line: InShortLine
  looks: Who[]
  actors: Who[]
  hopes: Who[]
}

const orderOf = ({ scenes, turn }: Half<unknown>) =>
  scenes.map((_, step) => (turn + step) % scenes.length)

/** What the two do differently, as the first sentence of the report. */
export interface Contrast extends Picked {
  planet: Everyday
  scene: EasyScene
  seats: Seats
}

const MOST_WORDS_IN_LEAD = 15

/**
 * The hard part as a scene: two short sentences, one about each. It is the line people laugh at and
 * send on, so it opens the report when the two have no rare fact. Null without a clear planet.
 */
export function contrastOf(couple: Couple): Contrast | null {
  const planets = EVERYDAY.filter((planet) => planet !== 'Venus' || couple.form === 'couple')
  const { work } = easiestAndHardest(planets, ...couple.people)
  if (!work) return null
  const half = byPlanet(couple, work, 'work')
  const { scenes, seats } = half
  const names = hold(couple, seats)
  const index = orderOf(half).find((i) => {
    const text = fill(versionFor(couple.voice, scenes[i]), names).en
    return (
      !scenes[i].inside &&
      fitting(couple, scenes[i], seats, { actors: [], front: null, quotes: '' }) &&
      couple.labels.reduce((left, { en }) => left.replaceAll(en, 'N'), text).split(' ').length <=
        MOST_WORDS_IN_LEAD
    )
  })
  if (index === undefined) return null
  return { ...picked(couple, half, index), planet: work.planet, scene: scenes[index], seats }
}

/** The two scenes together: the first pair of versions that fits the report and each other. */
function pickTwo(
  couple: Couple,
  easy: Half<unknown>,
  work: Half<unknown> | null,
  before: SaidSoFar
): Picked[] {
  const good = (half: Half<unknown>, index: number) =>
    fitting(couple, half.scenes[index], half.seats, before)
  const mine = orderOf(easy)
  if (!work) return [picked(couple, easy, mine.find((i) => good(easy, i)) ?? mine[0])]
  const pairs = mine.flatMap((i) => orderOf(work).map((j) => [i, j]))
  const [i, j] =
    pairs.find(
      ([i, j]) =>
        good(easy, i) &&
        good(work, j) &&
        agree(easy.scenes[i], easy.seats, work.scenes[j], work.seats)
    ) ?? pairs[0]
  return [picked(couple, easy, i), picked(couple, work, j)]
}

/** The easy half next to the scene of the headline. */
function withContrast(
  couple: Couple,
  easy: Half<unknown>,
  { scene, seats }: Contrast,
  before: SaidSoFar
): Picked {
  const order = orderOf(easy)
  const index = order.find(
    (i) =>
      fitting(couple, easy.scenes[i], easy.seats, before) &&
      agree(easy.scenes[i], easy.seats, scene, seats)
  )
  return picked(couple, easy, index ?? order[0])
}

function picked(
  couple: Couple,
  { id, title, scenes, seats, why }: Half<unknown>,
  index: number
): Picked {
  const { looks = [], ahead, hopes, ...scene } = scenes[index]
  const row = versionFor(couple.voice, scene)
  const [, first] = /\{(\w)\}/.exec(row[0]) ?? []
  return {
    line: {
      id: `${id}.${index}`,
      title: fill(title, hold(couple, seats)),
      text: fill(row, hold(couple, seats)),
      why: why(first ? seats[first] : 0),
    },
    looks: looks.map((hole) => seats[hole]),
    actors: ahead ? [seats[ahead]] : [],
    hopes: hopes ? [seats[hopes]] : [],
  }
}

/* --------------------------------------------------------- by planets -- */

function byPlanet(couple: Couple, mix: Mix, half: 'easy' | 'work'): Half<Everyday> {
  const { planet, pairing, elements } = mix
  const alike = elements[0] === elements[1]
  const seats: Seats = alike
    ? { A: 0, B: 1 }
    : { [LETTER[elements[0]]]: 0, [LETTER[elements[1]]]: 1 }
  const ends = KIND_RULE[planet]
  const why = (first: Who) => {
    const signs = [first, otherOf(first)].map((who) => couple.people[who].sky[planet].sign)
    const [one, other] = signs.map((sign) => ends[elementOfSign(sign)])
    const row =
      half === 'work'
        ? WHY_WORK.planet
        : !alike
          ? WHY_EASY.friendly
          : WHY_EASY[signs[0] === signs[1] ? 'same' : 'alike']
    const [S, T] = signs.map((sign) => bi(SIGN_NAME[sign]))
    const [E, F] = signs.map((sign) => bi(SKY_ELEMENT[elementOfSign(sign)].name))
    return reason(
      row,
      {
        ...hold(couple, { A: first, B: otherOf(first) }),
        X: bi(PLANET_NAME[planet]),
        x: bi(PLANET_JOB[planet]),
        ...{ S, T, E, F },
        ...(half === 'work'
          ? { r: { en: one.en, ko: one.mid }, s: { en: other.en, ko: other.end } }
          : { r: bi(EASY_RULE[planet][pairing]!) }),
      },
      'sky'
    )
  }
  return {
    key: planet,
    pairing,
    id: `short.${half}.${planet}.${pairing}`,
    title: (half === 'easy' ? EASY_TITLE : WORK_TITLE)[planet],
    scenes: EASY_SCENES[planet][pairing],
    seats,
    why,
    turn: stepsOf(...couple.people.map(({ sky }) => sky[planet].sign)),
  }
}

/* ------------------------------------------------------- by birth days -- */

/** `told`: the headline is about how the two days meet, and has just given that reason. */
function byDays(couple: Couple, told: boolean): Half<LetterTie['kind']> {
  const [a, b] = couple.people
  const tie = letterTie(a, b)
  const { title, scenes, why } = EASY_BY_DAYS[tie.kind]
  const seats: Seats =
    tie.kind === 'feeds' || tie.kind === 'holds'
      ? { G: tie.from, R: otherOf(tie.from) }
      : tie.kind === 'family'
        ? { L: BIG_PICTURES.has(a.picture) ? 0 : 1, M: BIG_PICTURES.has(a.picture) ? 1 : 0 }
        : { A: 0, B: 1 }
  const [P, Q] = [PICTURE_NAME[a.picture], PICTURE_NAME[b.picture]]
  /** The big one of two of a kind is named first. */
  const sizes = seats.L === 1 ? { P: Q, Q: P } : { P, Q }
  const how = fill(P === Q ? HOW.decidesSame : HOW.decides, {
    ...hold(couple, { A: 0, B: 1 }),
    P,
    Q,
  })
  return {
    key: tie.kind,
    id: `short.easy.days.${tie.kind}`,
    title,
    scenes,
    seats,
    why: () =>
      told ? null : { ...reason(why, { ...hold(couple, seats), ...sizes }, 'saju'), how },
    /** Two days of one kind always give an even or always an odd turn. */
    turn: Math.floor(couple.turn / 4),
  }
}

/* ------------------------------------------------------ by who starts -- */

const RANK: Readonly<Record<Starter, number>> = { first: 2, sometimes: 1, waits: 0 }

/** Null when Mars is unsure, or when the rest of the report shows the two the other way round. */
function byStart(couple: Couple, { actors }: Opening): Half<WorkByStart> | null {
  const habits = couple.people.map(starter)
  const [x, y] = habits
  if (!x || !y) return null
  const { mover } = couple.decides
  const quick = ([0, 1] as const).map((who) =>
    ['fire', 'air'].includes(elementOfSign(couple.people[who].sky.Mars.sign))
  )
  let kind: WorkByStart
  let why: Row
  let seats: Seats = { A: 0, B: 1 }
  if (x === y) {
    if (actors.length || (x === 'first' && mover === 'nobody')) return null
    if (x !== 'first' && ([0, 1] as const).some((who) => hatesToWait(couple, who))) return null
    const still = mover === 'nobody' || mover === 'beside'
    kind = x === 'first' ? 'bothGo' : still ? 'nobodyMoves' : 'nobodyAsks'
    why = WHY_WORK[x === 'first' ? 'bothGo' : x === 'waits' ? 'bothWait' : 'bothHalf']
  } else {
    const ahead: Who = RANK[x] > RANK[y] ? 0 : 1
    const behind = otherOf(ahead)
    if (mover === 'nobody' || mover === 'both' || moverOf(couple) === behind) return null
    if (actors.includes(behind) || hatesToWait(couple, behind)) return null
    kind = 'oneGoes'
    why = WHY_WORK[quick[ahead] && !quick[behind] ? 'quickSign' : 'bigDay']
    seats = { G: ahead, W: behind }
  }
  const { title, scenes } = WORK_BY_START[kind]
  const mars = (who: Who) => bi(SIGN_NAME[couple.people[who].sky.Mars.sign])
  const picture = (who: Who | undefined) => PICTURE_NAME[couple.people[who ?? 0].picture]
  const holes = { ...hold(couple, seats), P: picture(seats.G), Q: picture(seats.W) }
  const from = why === WHY_WORK.bigDay ? 'saju' : why === WHY_WORK.bothHalf ? 'both' : 'sky'
  return {
    key: kind,
    id: `short.work.start.${kind}`,
    title,
    scenes,
    seats,
    why: () => ({
      ...reason(why, holes, from, { ours: true }),
      how: fill(HOW.start, { ...hold(couple, { A: 0, B: 1 }), S: mars(0), T: mars(1) }),
    }),
    turn: Math.floor(couple.turn / 2),
  }
}
