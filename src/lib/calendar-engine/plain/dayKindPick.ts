/**
 * One kind for every day of a month (the thirteen kinds of dayKindRules.ts).
 *
 * The mark comes first and never changes: a cloud asks what to leave for another day, every other day what it
 * is good for. The whole month is worked out together, best day first, then the suns, the clouds and the days
 * without a mark. Days with a reason in both systems go first; that is our choice, and it proves nothing.
 *
 *   step 1    a reason in both
 *   step 2    only saju, and the Moon stands in the house of that kind
 *   step 2.5  only saju. Also a trip by Western astrology alone for people born on a Tiger, Monkey, Snake or
 *             Pig day: the travel animal of their birth day always clashes with it, so saju can never give one
 *   step 2.7  only 도화 or 문창
 *   step 3    only Western astrology, and saju holds nothing against it
 *   step 4    saju, with Western astrology against it
 *   step 5    nothing: rest, or on a sun day no kind at all (`any`)
 *
 * Inside a step: not more than four days of a kind to do and three to leave in a month, not the kind of the
 * day before or after, the least used one, the heavier reason, the order of KIND_IDS. After six days of one
 * kind on one side every other kind goes first.
 *
 * Pure: no clock, no random number.
 */
import type { Side } from './dayActBecause'
import {
  KIND_IDS,
  canShow,
  sajuOf,
  sideOfMark,
  silentOn,
  skyOf,
  type KindDay,
} from './dayKindRules'
import type { DayKind, KindId } from './plainTypes'

export interface PickedKind {
  /** `any`: a sun day on which nothing has a reason. */
  kind: KindId | 'any'
  /** Rest is never left for another day: it is `do` under every mark. */
  side: Side
  /** 1 both, 2 and 2.5 saju, 3 Western astrology, 4 saju against Western astrology, 5 nothing. */
  level: 1 | 2 | 2.5 | 3 | 4 | 5
}

const FIRST: Readonly<Record<DayKind, number>> = {
  best: 0,
  good: 1,
  easy: 2,
  mixed: 3,
  ordinary: 3,
}
const ENOUGH: Readonly<Record<Side, number>> = { do: 4, leave: 3 }
const STOP = 6
/** The four animals whose travel animal is their opposite. */
const NEVER_BY_SAJU = '寅申巳亥'

interface Offer {
  level: Exclude<PickedKind['level'], 5>
  step: number
  size: number
}
/** What speaks for showing this kind on this side of the day. null: nothing. */
function offer(d: KindDay, kind: KindId, side: Side): Offer | null {
  const [yes, no] = side === 'do' ? (['help', 'against'] as const) : (['against', 'help'] as const)
  const saju = sajuOf(d, kind)
  const sky = skyOf(d, kind).word
  if (saju.side === side) {
    const level = sky === yes ? 1 : sky === no ? 4 : sky === 'place' ? 2 : 2.5
    const alone = saju.star && (level === 2 || level === 2.5)
    return { level, step: alone ? 2.7 : level, size: saju.size }
  }
  if (saju.side || sky !== yes || !silentOn(d, kind, side)) return null
  const only = kind === 'travel' && !!d.born && NEVER_BY_SAJU.includes(d.born)
  return { level: 3, step: only ? 2.5 : 3, size: 0.9 }
}

/** `days` is a whole month in order. */
export function pickKinds(days: readonly KindDay[]): PickedKind[] {
  const out: PickedKind[] = new Array(days.length)
  const used = new Map<string, number>()
  const count = (kind: KindId | 'any', side: Side) => used.get(`${kind}|${side}`) ?? 0
  const order = days.map((_, i) => i).sort((a, b) => FIRST[days[a].k] - FIRST[days[b].k] || a - b)
  for (const i of order) {
    const d = days[i]
    const near = [out[i - 1]?.kind, out[i + 1]?.kind]
    let best: { key: number[]; pick: PickedKind } | null = null
    for (const [nth, kind] of KIND_IDS.entries()) {
      if (!canShow(d, kind)) continue
      const side: Side = kind === 'rest' ? 'do' : sideOfMark(d.k)
      const o = offer(d, kind, side)
      if (!o) continue
      const mine = count(kind, side)
      const key = [
        Number(mine >= STOP),
        o.step,
        Number(mine >= ENOUGH[side]),
        Number(near.includes(kind)),
        mine + count(kind, side === 'do' ? 'leave' : 'do') / 2,
        -o.size,
        nth,
      ]
      if (!best || less(key, best.key)) best = { key, pick: { kind, side, level: o.level } }
    }
    const sunny = d.k === 'best' || d.k === 'good'
    out[i] = best?.pick ?? { kind: sunny ? 'any' : 'rest', side: 'do', level: 5 }
    used.set(`${out[i].kind}|${out[i].side}`, count(out[i].kind, out[i].side) + 1)
  }
  return out
}

function less(a: readonly number[], b: readonly number[]): boolean {
  const i = a.findIndex((x, n) => x !== b[n])
  return i >= 0 && a[i] < b[i]
}
