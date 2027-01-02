// Where a product loses people, and how likely a week without a sale is by chance. Pure.
import {
  LEAK_MIN_PEOPLE,
  LEAK_PAIRS,
  ONE_BUYS_IN,
  type Count,
  type Leak,
  type LeakPair,
  type SalesProduct,
  type SalesStep,
} from './types'

/**
 * With fewer visitors in a week no number can show whether a change helped, so the AI decides by reasons and its page
 * says so: to see the free result go from 20 to 28 of 100 takes several hundred people on each side.
 */
export const PROOF_VISITORS = 500

/** One-sided 95 percent. */
const Z = 1.645

/** Upper end of the Wilson interval: with so few people, the true share could still be this high. */
export function highestLikelyShare(went: number, of: number): number {
  if (of <= 0) return 1
  const p = Math.min(went, of) / of
  const z2 = (Z * Z) / of
  return (p + z2 / 2 + Z * Math.sqrt((p * (1 - p)) / of + z2 / (4 * of))) / (1 + z2)
}

type Steps = Record<SalesStep, Count>

/**
 * The free result a product is measured by. 'none' for tarot: its card of the day is one of two ways, and who asks the
 * cards at once never sees it. One that is not counted for the whole time yet is left out the same way.
 */
export function freeResult(product: SalesProduct, { got }: Pick<Steps, 'got'>): Count {
  return product === 'tarot' || got === 'new' ? 'none' : got
}

/** The first count that is no number, or the difference. */
function without(all: Count, ...parts: Count[]): Count {
  let left = all
  for (const part of parts) {
    if (typeof left !== 'number') return left
    left = typeof part === 'number' ? left - part : part
  }
  return left
}

/** From how many people to how many, for each pair of LEAK_PAIRS. */
function pairOf(id: LeakPair, product: SalesProduct, n: Steps): [from: Count, to: Count] {
  const got = freeResult(product, n)
  switch (id) {
    case 'got':
      return [n.came, got]
    case 'pressed':
      return [got === 'none' ? n.came : got, n.pressed]
    case 'signin':
      return [without(n.signin, n.unclear), without(n.signin, n.unclear, n.stopped)]
    case 'checkout':
      return [n.no_credits, n.checkout]
  }
}

/** Nobody was told to sign in, or nobody ran out of credits: nothing to find out there. */
const nobodyThere = (id: LeakPair, n: Steps) =>
  (id === 'signin' && n.signin === 0) || (id === 'checkout' && n.no_credits === 0)

/**
 * The first pair where clearly fewer people go on than should. A pair without such a step is passed over. If there is
 * none, the first pair that says nothing yet, because of few people or of few days.
 */
export function findLeak(product: SalesProduct, n: Steps): Leak {
  let silent: Leak | null = null
  let fine = false
  for (const { id, share } of LEAK_PAIRS) {
    const [from, to] = pairOf(id, product, n)
    if (from === 'unread' || to === 'unread') return { kind: 'unread' }
    if (from === 'none' || to === 'none' || nobodyThere(id, n)) continue
    if (from === 'new') silent ??= { kind: 'new', at: id }
    else if (from < LEAK_MIN_PEOPLE) silent ??= { kind: 'few', at: id, from, fineBefore: fine }
    else if (to === 'new') silent ??= { kind: 'new', at: id }
    else if (highestLikelyShare(to, from) < share) return { kind: 'leak', at: id, from, to, share }
    else fine ||= !silent
  }
  return silent ?? { kind: 'ok' }
}

/** Percent, from 1 to 99. If one visitor in ONE_BUYS_IN buys, so often nobody of these visitors does. */
export function noSaleChance(visitors: number): number {
  const percent = 100 * (1 - 1 / ONE_BUYS_IN) ** visitors
  if (percent <= 1) return 1
  return percent >= 99 ? 99 : Math.min(98, Math.max(2, Math.round(percent)))
}
