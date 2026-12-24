/**
 * "You two, in short": one thing that is easy and one that takes work, right after the headline. By
 * the planets where they say it, else by the two birth days and by who goes first.
 */
import { easiestAndHardest, EVERYDAY, type Everyday, type Mix } from '../facts/easy'
import { BIG_PICTURES, starter, type Starter } from '../facts/habits'
import { letterTie } from '../facts/letterTies'
import { PICTURE_NAME } from '../facts/letters'
import { elementOfSign, type SkyElement } from '../facts/sky'
import {
  EASY_BY_DAYS,
  EASY_SCENES,
  EASY_TITLE,
  HOW_EASY,
  PLANET_JOB,
  PLANET_TOPIC,
  SIGN_LIKE,
  WHY_EASY,
  WHY_WORK,
  WORK_BY_START,
  WORK_TITLE,
  type EasyScene,
  type Scenes,
  type WorkByStart,
} from '../text/easy'
import { bi, fill, fillPart, joined, withArticle, type Holes, type Row } from '../text/fill'
import { HOW, OWN_RULE } from '../text/why'
import { PLANET_NAME, SIGN_NAME, SKY_ELEMENT } from '../text/words'
import type { Bi, InShort, InShortLine, Who, Why } from '../types'
import { againstOthers, fitsDecides, looksOut, moverOf, quotesIn } from './acts'
import { hold, otherOf, versionFor, type Couple } from './couple'
import type { Gives } from './gives'
import type { Opening } from './lead'

/** What the report has said before it comes to this part. */
export interface Before {
  opening: Opening
  gives: Gives
  /** Whom "Who goes first" shows ahead, or that both are alike there. */
  front: Who | 'even' | null
  /** Everything in quotation marks may stand there only once. */
  quotes: string
}

export interface ShortAnswer {
  inShort: InShort
  /** Who asks or notices in it: no later part may say that this one didn't. */
  looks: Who[]
  /** Who is quicker in it, and whom it shows ahead at the door. */
  actors: Who[]
  front: Before['front']
  /** Who wants to be asked: no later part may say that this one likes to be left alone. */
  hopes: Who[]
  /** What it already joked about. */
  topics: string[]
}

type Seats = Record<string, Who>
interface Half {
  id: string
  title: Row
  scenes: Scenes
  seats: Seats
  why: Bi
  how: Bi
  from: Why['from']
  /** Which of the versions comes first. */
  turn: number
}

const LETTER: Readonly<Record<SkyElement, string>> = { fire: 'F', earth: 'E', air: 'A', water: 'W' }

export function writeInShort(couple: Couple, before: Before): ShortAnswer {
  const { easy: gift, work: effort } = mixesOf(couple, before.opening)
  const easy = gift
    ? byPlanet(couple, gift, 'easy')
    : byDays(couple, before.opening.from === 'decides')
  const work = effort ? byPlanet(couple, effort, 'work') : byStart(couple, before)
  const [first, second] = pickTwo(couple, easy, work, before)
  const halves = [easy, ...(work ? [work] : [])]
  const ruled = [gift, effort].some((mix) => mix !== null)
  return {
    inShort: {
      easy: first.line,
      work: second?.line ?? null,
      why: {
        text: joined(...halves.map(({ why }) => why)),
        from: halves.every(({ from }) => from === easy.from) ? easy.from : 'both',
        ours: work !== null && !effort,
        how: joined(...halves.map(({ how }) => how), bi(ruled ? HOW_EASY.rule : HOW_EASY.scene)),
      },
    },
    looks: [...first.looks, ...(second?.looks ?? [])],
    actors: [first, second].flatMap((half) => half?.actors ?? []),
    front: effort || !work ? before.front : (work.seats.G ?? 'even'),
    hopes: [first, second].flatMap((half) => half?.hopes ?? []),
    topics: [first, second].flatMap((half) => half?.topics ?? []),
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

/* ---------------------------------------------------------- one scene -- */

function fitting(couple: Couple, scene: EasyScene, seats: Seats, before: Before): boolean {
  const { ahead, careless } = scene
  const said = quotesIn(before.quotes)
  if (quotesIn(versionFor(couple.voice, scene)[0]).some((quote) => said.includes(quote))) {
    return false
  }
  if (careless && looksOut(couple, seats[careless])) return false
  if (!ahead) return true
  const actor = seats[ahead]
  if (before.front !== null && before.front !== actor) return false
  return fitsDecides(couple, actor) && !againstOthers(before.gives.actors, actor)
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
  topics: string[]
}

/** The two scenes together: the first pair of versions that fits the report and each other. */
function pickTwo(couple: Couple, easy: Half, work: Half | null, before: Before): Picked[] {
  const orderOf = ({ scenes, turn }: Half) => scenes.map((_, step) => (turn + step) % scenes.length)
  const good = (half: Half, index: number) =>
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

function picked(couple: Couple, { id, title, scenes, seats }: Half, index: number): Picked {
  const { looks = [], ahead, hopes, about, ...scene } = scenes[index]
  return {
    line: {
      id: `${id}.${index}`,
      title: bi(title),
      text: fill(versionFor(couple.voice, scene), hold(couple, seats)),
    },
    looks: looks.map((hole) => seats[hole]),
    actors: ahead ? [seats[ahead]] : [],
    hopes: hopes ? [seats[hopes]] : [],
    topics: about ? [about] : [],
  }
}

/* --------------------------------------------------------- by planets -- */

function byPlanet(couple: Couple, mix: Mix, half: 'easy' | 'work'): Half {
  const { planet, pairing, elements } = mix
  const alike = elements[0] === elements[1]
  const seats: Seats = alike
    ? { A: 0, B: 1 }
    : { [LETTER[elements[0]]]: 0, [LETTER[elements[1]]]: 1 }
  const job = bi(PLANET_JOB[planet])
  const [m, o] = elements.map((element) => withArticle(bi(SIGN_LIKE[planet][element][half])))
  const why =
    half === 'work'
      ? fill(WHY_WORK.planet, { ...hold(couple, { A: 0, B: 1 }), K: job, m, o })
      : fill(alike ? WHY_EASY.alike : WHY_EASY.friendly, { J: job, m, o })
  return {
    id: `short.${half}.${planet}.${pairing}`,
    title: (half === 'easy' ? EASY_TITLE : WORK_TITLE)[planet],
    scenes: EASY_SCENES[planet][pairing],
    seats,
    why,
    how: howPlanet(couple, planet),
    from: 'sky',
    turn: half === 'easy' ? couple.turn : Math.floor(couple.turn / 2),
  }
}

function howPlanet(couple: Couple, planet: Everyday): Bi {
  const [mine, theirs] = couple.people.map((person) => person.sky[planet].sign)
  const [e, f] = [mine, theirs].map((sign) => bi(SKY_ELEMENT[elementOfSign(sign)].name))
  const row = mine === theirs ? HOW_EASY.same : e.en === f.en ? HOW_EASY.kind : HOW_EASY.two
  const article = row === HOW_EASY.two
  return fill(row, {
    ...hold(couple, { A: 0, B: 1 }),
    n: bi(PLANET_TOPIC[planet]),
    X: bi(PLANET_NAME[planet]),
    S: bi(SIGN_NAME[mine]),
    T: bi(SIGN_NAME[theirs]),
    e: article ? withArticle(e) : e,
    f: article ? withArticle(f) : f,
  })
}

/* ------------------------------------------------------- by birth days -- */

/** `told`: the headline is about how the two days meet, and has just given that reason. */
function byDays(couple: Couple, told: boolean): Half {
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
  return {
    id: `short.easy.days.${tie.kind}`,
    title,
    scenes,
    seats,
    why: fill(told ? WHY_EASY.daysAgain : why, hold(couple, seats)),
    how: fill(P === Q ? HOW_EASY.daysSame : HOW_EASY.days, {
      ...hold(couple, { A: 0, B: 1 }),
      P,
      Q,
    }),
    from: 'saju',
    /** Two days of one kind always give an even or always an odd turn. */
    turn: Math.floor(couple.turn / 4),
  }
}

/* ------------------------------------------------------ by who starts -- */

const RANK: Readonly<Record<Starter, number>> = { first: 2, sometimes: 1, waits: 0 }

/** Null when Mars is unsure, or when the rest of the report shows the two the other way round. */
function byStart(couple: Couple, before: Before): Half | null {
  const habits = couple.people.map(starter)
  const [x, y] = habits
  if (!x || !y) return null
  const { mover } = couple.decides
  const { actors, starters } = before.gives
  const quick = ([0, 1] as const).map((who) =>
    ['fire', 'air'].includes(elementOfSign(couple.people[who].sky.Mars.sign))
  )
  let kind: WorkByStart
  let why: Row
  let seats: Seats = { A: 0, B: 1 }
  if (x === y) {
    if (actors.length || (x === 'first' && mover === 'nobody')) return null
    const still = mover === 'nobody' || mover === 'beside'
    kind = x === 'first' ? 'bothGo' : still ? 'nobodyMoves' : 'nobodyAsks'
    if (x !== 'first' && starters.length) return null
    why = WHY_WORK[x === 'first' ? 'bothGo' : x === 'waits' ? 'bothWait' : 'bothHalf']
  } else {
    const ahead: Who = RANK[x] > RANK[y] ? 0 : 1
    const behind = otherOf(ahead)
    if (mover === 'nobody' || mover === 'both' || moverOf(couple) === behind) return null
    if (actors.includes(behind) || starters.includes(behind)) return null
    kind = 'oneGoes'
    why = WHY_WORK[quick[ahead] && !quick[behind] ? 'quickSign' : 'bigDay']
    seats = { G: ahead, W: behind }
  }
  const { title, scenes } = WORK_BY_START[kind]
  const mars = (who: Who) => bi(SIGN_NAME[couple.people[who].sky.Mars.sign])
  const holes: Holes = hold(couple, seats)
  return {
    id: `short.work.start.${kind}`,
    title,
    scenes,
    seats,
    why: fill(why, holes),
    how: joined(
      fill(HOW.start, { ...hold(couple, { A: 0, B: 1 }), S: mars(0), T: mars(1) }),
      fillPart(OWN_RULE)
    ),
    from: why === WHY_WORK.bigDay ? 'saju' : why === WHY_WORK.bothHalf ? 'both' : 'sky',
    turn: Math.floor(couple.turn / 2),
  }
}
