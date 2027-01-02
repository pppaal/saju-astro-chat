// Did a change bring more or fewer? Decided here by rule, never by the AI. Pure.
//
// Once for each change, when the rest of its place is over: as many days before as after, without the hours in which no
// button worked. Cards and the line on the 2027 page are judged by presses among the people who saw them; posts only by
// how many people came, because nobody knows who saw a post. Likes, hearts and followers never enter.
//
//   1. Fewer than LEAK_MIN_PEOPLE people on one side: 'too_few'.
//   2. Something else changed in those days, or there was nothing before: 'cannot_tell'.
//   3. Presses: exact two-sided test below 5 percent: 'more' or 'fewer'.
//      Arrivals: together at least ARRIVALS_TOGETHER, and one side at least twice the other.
//   4. Everything else: 'cannot_tell'. Nobody says "the same", because these numbers cannot show it.
import { seenFrom } from './allowed'
import {
  DEAD_BUTTONS,
  LEAK_MIN_PEOPLE,
  LINK_LABELS,
  REST_DAYS,
  YEAR_POSTS_UNTIL,
  type CardChange,
  type CardId,
  type ChangeVerdict,
  type Count,
  type LinkLabel,
  type Place,
  type SalesState,
  type Side,
  type Span,
  type ValueId,
} from './types'
import { DAY_MS, daysSince, easternDayStart } from './windows'

/** Arrivals on both sides together. 30 and 15 is the smallest pair that counts, 20 and 10 does not. */
export const ARRIVALS_TOGETHER = 45
/** Below this chance, a difference is no accident. */
const CHANCE = 0.05

/**
 * Who has to be counted on one side, in all pieces of time together.
 *   'card'    people of next_card_shown and next_card_pressed with this id
 *   'year'    people with the free 2027 result, and those of them who pressed the paid button there
 *   'labels'  people who came by one of these labels. `pressed` of the side is 'none'
 * A side is 'new' when this kind of event or post did not exist yet at its first moment: that is no zero, and judge()
 * then says that there is nothing to compare with.
 */
export type SideOf =
  | { kind: 'card'; id: CardId }
  | { kind: 'year' }
  | { kind: 'labels'; labels: LinkLabel[] }
export interface ToCount {
  of: SideOf
  spans: Span[]
}

/** One change that is due, and what has to be counted for it. */
export interface Due {
  change: CardChange
  before: ToCount
  after: ToCount
  /** Something else changed in those days. */
  overlap: boolean
}

const isPost = (place: Place) => place === 'post_goal' || place === 'post_example'

const labelsOf = (start: 'toon_' | 'product_') =>
  LINK_LABELS.filter((label) => label.startsWith(start))

function sideOf(place: Place, value: ValueId): SideOf {
  switch (place) {
    case 'year_top':
      return { kind: 'year' }
    case 'post_goal':
      return { kind: 'labels', labels: labelsOf('toon_') }
    case 'post_example':
      // One example card a day, so all of them are the one of that time.
      return { kind: 'labels', labels: labelsOf('product_') }
    default:
      return { kind: 'card', id: value as CardId }
  }
}

/** A piece of time without the hours in which no button worked. */
function withoutDeadButtons(from: number, to: number): Span[] {
  const dead = [Date.parse(DEAD_BUTTONS.from), Date.parse(DEAD_BUTTONS.to)]
  const pieces: [number, number][] =
    to <= dead[0] || from >= dead[1]
      ? [[from, to]]
      : [
          [from, dead[0]],
          [dead[1], to],
        ]
  return pieces
    .filter(([a, b]) => a < b)
    .map(([a, b]) => ({ from: new Date(a).toISOString(), to: new Date(b).toISOString() }))
}

/** Something else that could have moved the numbers between the two moments. */
function somethingElse(
  change: CardChange,
  from: number,
  to: number,
  state: Pick<SalesState, 'fixed' | 'pauses'>
): boolean {
  const inside = (at: string | undefined) => {
    const ms = at === undefined ? NaN : Date.parse(at)
    return ms >= from && ms < to
  }
  const yearEnds = easternDayStart(YEAR_POSTS_UNTIL).getTime() + DAY_MS
  return (
    state.fixed.some((one) => inside(one.at) || inside(one.undoneAt)) ||
    // While it was stopped, every place showed its first value.
    state.pauses.some((pause) => Date.parse(pause.from) < to && Date.parse(pause.to) > from) ||
    // On this day the posts left the 2027 page by themselves.
    (isPost(change.place) &&
      [change.from, change.to].some((value) => value === 'goal_year' || value === 'ex_year') &&
      yearEnds > from &&
      yearEnds < to)
  )
}

/**
 * The changes whose rest is over and which nobody has judged or taken back. Where a sale protects the place, the verdict
 * waits, because it may put another value there.
 */
export function dueForVerdict(
  state: Pick<SalesState, 'changes' | 'fixed' | 'pauses'>,
  now: Date,
  protectedNow: ReadonlySet<Place>
): Due[] {
  return state.changes.flatMap((change) => {
    const days = REST_DAYS[change.place]
    const start = seenFrom(change)
    if (change.verdict || change.undoneAt || protectedNow.has(change.place)) return []
    if (daysSince(start, now) < days) return []
    const at = start.getTime()
    const length = Math.min(now.getTime() - at, days * DAY_MS)
    return [
      {
        change,
        before: {
          of: sideOf(change.place, change.from),
          spans: withoutDeadButtons(at - length, at),
        },
        after: {
          of: sideOf(change.place, change.to),
          spans: withoutDeadButtons(at, at + length),
        },
        overlap: somethingElse(change, at - length, at + length, state),
      },
    ]
  })
}

/**
 * The chance of a split at least as uneven as this one if both sides were the same (exact test, two-sided).
 * `a` of `n` against `b` of `m`.
 */
export function chanceOfSplit(a: number, n: number, b: number, m: number): number {
  const logs = [0]
  for (let i = 1; i <= n + m; i++) logs.push(logs[i - 1] + Math.log(i))
  const choose = (all: number, some: number) => logs[all] - logs[some] - logs[all - some]
  const pressed = a + b
  const chance = (x: number) =>
    Math.exp(choose(n, x) + choose(m, pressed - x) - choose(n + m, pressed))
  // A little more than equal, for the last digits of the logarithms.
  const limit = chance(a) * (1 + 1e-9)
  let sum = 0
  for (let x = Math.max(0, pressed - m); x <= Math.min(n, pressed); x++)
    if (chance(x) <= limit) sum += chance(x)
  return Math.min(1, sum)
}

const isNumber = (count: Count): count is number => typeof count === 'number'

/** null: a number could not be read, so it is tried again tomorrow. */
export function judge(
  { change, overlap }: Pick<Due, 'change' | 'overlap'>,
  before: Side,
  after: Side,
  now: Date
): ChangeVerdict | null {
  const [was, is] = [before.seen, after.seen]
  const [wasPressed, isPressed] = [before.pressed, after.pressed]
  if ([was, is, wasPressed, isPressed].includes('unread')) return null
  const say = (
    verdict: ChangeVerdict['is'],
    because: ChangeVerdict['because'] = 'numbers'
  ): ChangeVerdict => ({ at: now.toISOString(), is: verdict, because, before, after })

  // No example card stood there, or the event is younger than the change.
  const noCard = [change.from, change.to].includes('ex_none')
  if (noCard || !isNumber(was) || !isNumber(is)) return say('cannot_tell', 'nothing_before')

  if (isPost(change.place)) {
    if (was + is < ARRIVALS_TOGETHER) return say('too_few')
    if (overlap) return say('cannot_tell', 'overlap')
    if (is >= 2 * was) return say('more')
    return say(was >= 2 * is ? 'fewer' : 'cannot_tell')
  }

  if (Math.min(was, is) < LEAK_MIN_PEOPLE) return say('too_few')
  if (!isNumber(wasPressed) || !isNumber(isPressed)) return say('cannot_tell', 'nothing_before')
  if (overlap) return say('cannot_tell', 'overlap')
  // Somebody can press without having been counted as a reader (another tab, a blocked event).
  const a = Math.min(wasPressed, was)
  const b = Math.min(isPressed, is)
  if (chanceOfSplit(a, was, b, is) >= CHANCE) return say('cannot_tell')
  return say(b / is > a / was ? 'more' : 'fewer')
}
