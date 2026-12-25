/** "A normal week": three or four rows, each a small scene with its reason. */
import { ANIMAL_NAME, animalTie, PICTURE_NAME } from '../facts/letters'
import { BIG_PICTURES, moneyHabit, starter, type MoneyType, type Starter } from '../facts/habits'
import { yearIsSure } from '../facts/person'
import { turnOfPerson } from '../labels'
import { bi, fill, fillPart, joined, pickRow, type Holes } from '../text/fill'
import { WEEK_TITLE } from '../text/fixed'
import { FAMILY, MONEY, START, START_BESIDE, type StartKind } from '../text/habits'
import { BOTH_DAYS, HOW, MONEY_CLAUSE, WHY_FAMILY, WHY_MONEY, WHY_START } from '../text/why'
import { SIGN_NAME } from '../text/words'
import { PICKED_UP, type WeekPart } from '../text/dates'
import type { Line, WeekRow, Who, Why } from '../types'
import { moverOf } from './acts'
import { hold, otherOf, type Couple } from './couple'
import { decidesAsRow, whyDecides } from './decides'
import { writeHours } from './hours'
import { startsInShort } from './easy'
import type { Opening } from './lead'
import { writePhones } from './phones'
import { reason } from './reason'
import { hatesToWait } from './signs'

/** Something from the week that one of the good days can come back to. */
export interface PickUp {
  id: keyof typeof PICKED_UP
  holes: Holes
  on: readonly WeekPart[]
}

/** A possible last row. The rarest one wins: `common` is how many of 100 pairs have it. */
interface LastRow {
  topic: 'start' | 'money' | 'family'
  common: number
  line: Line
  front?: Who | 'even'
  pickUps: PickUp[]
}

export interface Week {
  rows: WeekRow[]
  /** Whom the row "Who goes first" shows ahead. Null when there is no such row. */
  front: Who | 'even' | null
  pickUps: PickUp[]
}

export function writeWeek(couple: Couple, opening: Opening): Week {
  const rows: WeekRow[] = []
  if (opening.from !== 'decides') {
    const line = { ...decidesAsRow(couple), why: whyDecides(couple).why }
    rows.push({ topic: 'decides', title: bi(WEEK_TITLE.decides), ...line })
  }
  const phones = writePhones(couple, opening)
  if (phones) rows.push({ topic: 'texting', title: bi(WEEK_TITLE.texting), ...phones })
  rows.push({ topic: 'clocks', ...writeHours(couple) })

  const start = startsInShort(couple, opening) ? null : startRow(couple, opening)
  const [last] = [start, moneyRow(couple), familyRow(couple)]
    .filter((row) => row !== null)
    .sort((p, q) => p.common - q.common)
  if (last) rows.push({ topic: last.topic, title: bi(WEEK_TITLE[last.topic]), ...last.line })
  return { rows, front: last?.front ?? null, pickUps: last?.pickUps ?? [] }
}

/* ------------------------------------------------------- who goes first -- */

const RANK: Readonly<Record<Starter, number>> = { first: 2, sometimes: 1, waits: 0 }
const START_COMMON: Readonly<Record<StartKind, number>> = {
  goBoth: 6.25,
  waitBoth: 6.25,
  goWait: 12.5,
  goSometimes: 25,
  waitSometimes: 25,
}

const ANY_DAY: readonly WeekPart[] = ['week', 'friday', 'weekend']
const START_PICK_UP: Partial<Record<StartKind, PickUp['id']>> = {
  goBoth: 'oneBooks',
  waitBoth: 'flipCoin',
}

function startKind(front: Starter, back: Starter): StartKind | null {
  if (front === 'first') {
    return back === 'first' ? 'goBoth' : back === 'waits' ? 'goWait' : 'goSometimes'
  }
  if (front === 'waits') return 'waitBoth'
  return back === 'waits' ? 'waitSometimes' : null
}

function startRow(couple: Couple, opening: Opening): LastRow | null {
  const habits = [starter(couple.people[0]), starter(couple.people[1])] as const
  if (!habits[0] || !habits[1]) return null
  const rank = (who: Who) => RANK[habits[who]!]
  const front: Who = rank(0) >= rank(1) ? 0 : 1
  const kind = startKind(habits[front]!, habits[otherOf(front)]!)
  if (!kind) return null

  /** Nobody of whom another part says "hates to wait" is the one who waits. */
  const slower = kind === 'goBoth' ? [] : kind === 'waitBoth' ? ([0, 1] as const) : [otherOf(front)]
  if (slower.some((who) => hatesToWait(couple, who))) return null
  /** Whoever another part shows acting must be ahead here, too. */
  if (opening.actors.some((who) => rank(who) <= rank(otherOf(who)))) return null
  const firstMove = opening.facts.some(({ id }) => id === 'venus-mars-signs')
  if (firstMove && kind === 'waitBoth') return null

  const alike = kind === 'goBoth' || kind === 'waitBoth'
  const { mover } = couple.decides
  if (mover === 'nobody' || (mover === 'onlyA' && (alike || moverOf(couple) !== front))) return null
  const fits =
    mover === 'both' ? alike : !alike && (mover === 'either' || moverOf(couple) === front)
  /** Half of the turn: whether it is odd goes with the size of the birth days, and so with `kind`. */
  const turn = Math.floor(couple.turn / 2)
  const [row, index] = pickRow((fits ? START : START_BESIDE)[kind], turn)

  const back = otherOf(front)
  const holes = {
    ...hold(couple, alike ? { A: 0, B: 1 } : { G: front, W: back }),
    ...(kind === 'goSometimes' && hold(couple, { S: back })),
    ...(kind === 'waitSometimes' && hold(couple, { S: front })),
  }
  return {
    topic: 'start',
    common: START_COMMON[kind],
    line: {
      id: `week.start.${kind}.${fits ? '' : 'beside.'}${index}`,
      text: fill(row, holes),
      why: whyStart(couple, kind, front),
    },
    front: alike ? 'even' : front,
    pickUps: kind in START_PICK_UP ? [{ id: START_PICK_UP[kind]!, holes, on: ANY_DAY }] : [],
  }
}

/** Names what decided it: the sign of Mars, the size of the birth day, or both. */
function whyStart(couple: Couple, kind: StartKind, front: Who): Why {
  const back = otherOf(front)
  const picture = (who: Who) => PICTURE_NAME[couple.people[who].picture]
  /** The one who has only one of the two. */
  const half = kind === 'waitSometimes' ? front : back
  const what = BIG_PICTURES.has(couple.people[half].picture) ? 'Big' : 'Quick'
  const row =
    kind === 'goSometimes' || kind === 'waitSometimes'
      ? WHY_START[`${kind}${what}` as const]
      : WHY_START[kind]
  const [P, Q] = [picture(front), picture(back)]
  const holes: Holes = {
    ...hold(couple, { G: front, W: back, S: half, A: 0, B: 1 }),
    P,
    Q,
    L: fillPart(P === Q ? BOTH_DAYS.same : BOTH_DAYS.two, { P, Q }),
  }
  const why = reason(row, holes, 'both', { ours: true })
  const mars = (who: Who) => bi(SIGN_NAME[couple.people[who].sky.Mars.sign])
  return {
    ...why,
    how: fill(HOW.start, { ...hold(couple, { A: 0, B: 1 }), S: mars(0), T: mars(1) }),
  }
}

/* ---------------------------------------------------------------- money -- */

const OURS = { ours: true }

function moneyRow(couple: Couple): LastRow | null {
  const [a, b] = couple.people.map(moneyHabit)
  if (!a || !b) return null
  const clause = (habit: typeof a, sure = habit.allAgree) =>
    MONEY_CLAUSE[habit.type][sure ? 'sure' : 'mostly']
  if (a.type === b.type) {
    const x = clause(a, a.allAgree && b.allAgree)
    const [both, i] = pickRow(MONEY[a.type].both, couple.turn)
    return {
      topic: 'money',
      common: 9,
      line: {
        id: `week.money.${a.type}.both.${i}`,
        text: fill(both),
        why: reason(WHY_MONEY.same, { x: { en: x.en, ko: x.end } }, 'saju', OURS),
      },
      pickUps: [],
    }
  }
  const [x, y] = [clause(a), clause(b)]
  const [rowA, i] = pickRow(
    MONEY[a.type].lines,
    turnOfPerson(couple.people[0], MONEY[a.type].lines.length)
  )
  const [rowB, j] = pickRow(
    MONEY[b.type].lines,
    turnOfPerson(couple.people[1], MONEY[b.type].lines.length)
  )
  return {
    topic: 'money',
    common: 9,
    line: {
      id: `week.money.${a.type}.${i}+${b.type}.${j}`,
      text: joined(fill(rowA, hold(couple, { N: 0 })), fill(rowB, hold(couple, { N: 1 }))),
      why: reason(
        WHY_MONEY.two,
        {
          ...hold(couple, { A: 0, B: 1 }),
          x: { en: x.en, ko: x.mid },
          y: { en: y.en, ko: y.end },
        },
        'saju',
        OURS
      ),
    },
    pickUps: [...moneyPickUp(couple, 0, a.type, i), ...moneyPickUp(couple, 1, b.type, j)],
  }
}

/** Only when the sentence above really said it. */
function moneyPickUp(couple: Couple, who: Who, type: MoneyType, index: number): PickUp[] {
  const holes = hold(couple, { N: who })
  if (type === 'mixed' && index === 0) return [{ id: 'dinner', holes, on: ['friday', 'week'] }]
  if (type === 'steady' && index === 0) return [{ id: 'numbers', holes, on: ['week', 'weekend'] }]
  return []
}

/* --------------------------------------------------------------- family -- */

const FAMILY_COMMON = { partner: 15.3, same: 15.9, team: 30.6 } as const

/** Couples only: "Friends or family" is one answer in the form, so nobody's mother comes up. */
function familyRow(couple: Couple): LastRow | null {
  if (couple.form !== 'couple') return null
  const found = ([0, 1] as const).flatMap((guest) => {
    const [me, host] = [couple.people[guest], couple.people[otherOf(guest)]]
    const tie = animalTie(me.day.branch, host.year.branch)
    if (!yearIsSure(host) || !tie || tie === 'across') return []
    return [{ guest, tie, common: FAMILY_COMMON[tie] }]
  })
  const [best] = found.sort((p, q) => p.common - q.common)
  if (!best) return null
  const { guest, tie, common } = best
  const host = otherOf(guest)
  const [row, index] = pickRow(FAMILY[tie], couple.turn)
  const names = hold(couple, { A: guest, B: host })
  return {
    topic: 'family',
    common,
    line: {
      id: `week.family.${tie}.${index}`,
      text: fill(row, names),
      why: reason(
        WHY_FAMILY[tie],
        {
          ...names,
          X: ANIMAL_NAME[couple.people[guest].animal],
          Y: ANIMAL_NAME[couple.people[host].yearAnimal],
        },
        'saju'
      ),
    },
    pickUps: [{ id: 'familyLunch', holes: names, on: ['weekend'] }],
  }
}
