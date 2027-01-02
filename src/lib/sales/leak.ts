// Where a product loses people, and how likely a week without a sale is by chance. Pure.
import {
  LEAK_MIN_PEOPLE,
  LEAK_PAIRS,
  ONE_BUYS_IN,
  type Count,
  type Leak,
  type LeakPair,
  type SalesStep,
} from './types'

/** One-sided 95 percent. */
const Z = 1.645

/** Upper end of the Wilson interval: with so few people, the true share could still be this high. */
export function highestLikelyShare(went: number, of: number): number {
  if (of <= 0) return 1
  const p = Math.min(went, of) / of
  const z2 = (Z * Z) / of
  return (p + z2 / 2 + Z * Math.sqrt((p * (1 - p)) / of + z2 / (4 * of))) / (1 + z2)
}

/** From how many people to how many, for each pair of LEAK_PAIRS. */
function pairOf(id: LeakPair, n: Record<SalesStep, Count>): [from: Count, to: Count] {
  /** A free result that is not counted for the whole window yet is left out, like one that does not exist. */
  const got = n.got === 'new' ? 'none' : n.got
  switch (id) {
    case 'got':
      return [n.came, got]
    case 'pressed':
      return [got === 'none' ? n.came : got, n.pressed]
    case 'signin':
      return [
        n.signin,
        typeof n.signin === 'number' && typeof n.stopped === 'number'
          ? n.signin - n.stopped
          : n.stopped,
      ]
    case 'checkout':
      return [n.no_credits, n.checkout]
  }
}

/**
 * The first pair where clearly fewer people go on than should. A pair without such a step is passed over, and so is
 * one that is not counted for the whole window yet. If that leaves nothing to say: 'few' with `from` 0.
 */
export function findLeak(n: Record<SalesStep, Count>): Leak {
  let few: Leak | null = null
  let young: Leak | null = null
  for (const { id, share } of LEAK_PAIRS) {
    const [from, to] = pairOf(id, n)
    if (from === 'unread' || to === 'unread') return { kind: 'unread' }
    if (from === 'none' || to === 'none') continue
    if (from === 'new' || to === 'new') {
      young ??= { kind: 'few', at: id, from: 0 }
      continue
    }
    if (from < LEAK_MIN_PEOPLE) few ??= { kind: 'few', at: id, from }
    else if (highestLikelyShare(to, from) < share) return { kind: 'leak', at: id, from, to, share }
  }
  return few ?? young ?? { kind: 'ok' }
}

/** Percent. If one visitor in ONE_BUYS_IN buys, so often nobody of these visitors does. */
export function noSaleChance(visitors: number): number {
  return Math.round(100 * (1 - 1 / ONE_BUYS_IN) ** visitors)
}
