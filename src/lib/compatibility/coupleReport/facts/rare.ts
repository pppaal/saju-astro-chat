/**
 * Facts between two people that are both kind and rare: what may open the report. Anything with
 * friction in it is not on the list, however rare it is.
 */
import {
  BRANCH_CHUNG,
  BRANCH_HAP,
  CHEONULGWIIN,
  STEM_CHUNG,
  STEM_HAP,
} from '../../sajuSynastryData'
import { halfHarmonyOf } from '@/lib/saju/relationTables'
import type { Who } from '../types'
import { elementOfStem, SAJU_ELEMENTS } from './letters'
import { seatLetter, type PersonFacts } from './person'
import {
  apart,
  elementOfSign,
  meeting,
  moonAhead,
  PERSONAL,
  type Planet,
  type SkyElement,
} from './sky'

/** Facts that hold for both in the same way. */
export const SHARED_FACTS = [
  'same-date',
  'same-birthday',
  'both-full-moon',
  'full-and-new-moon',
  'same-day-sign',
  'double-match',
  'push-and-pull',
  'in-each-seat',
  'match-each-seat',
  'helper-each',
  'most-helpful-each',
  'helpful-day-each',
  'missing-each',
  'missing-sky-each',
  'sun-moon-signs',
  'moon-venus-signs',
  'venus-mars-signs',
  'sun-venus-signs',
  'three-signs',
  'four-warm',
  'three-warm',
] as const
export type SharedFact = (typeof SHARED_FACTS)[number]

/** Two planets that stand at a kind angle, off by one degree at most. First planet is {A}'s. */
export const MEETINGS = [
  'Sun-Moon',
  'Moon-Venus',
  'Venus-Mars',
  'Sun-Venus',
  'Venus-Venus',
  'Moon-Moon',
  'Mercury-Mercury',
  'Moon-Mercury',
  'Sun-Mercury',
  'Mercury-Venus',
  'Sun-Mars',
  'Mars-Mars',
  'Venus-Jupiter',
  'Moon-Jupiter',
  'Sun-Jupiter',
] as const
export type MeetingPair = (typeof MEETINGS)[number]

export type RareId = SharedFact | `${MeetingPair}.same` | `${MeetingPair}.easy`

export interface RareFact {
  id: RareId
  /**
   * Who is {A} in the sentence. In a meeting: whose planet is named first. For full and new Moon:
   * who was born at the full one.
   */
  a: Who
  b: Who
  /** Degrees from exact, 0 for facts that are simply there. */
  off: number
}

/** Not for friends and family, and never when somebody is under 18. */
export const ROMANTIC: ReadonlySet<string> = new Set([
  'venus-mars-signs',
  'Venus-Mars.same',
  'Venus-Mars.easy',
])

const CLOSE = 1
const WARM: readonly [Planet, Planet][] = [
  ['Sun', 'Moon'],
  ['Venus', 'Mars'],
  ['Moon', 'Venus'],
  ['Sun', 'Venus'],
  ['Venus', 'Venus'],
  ['Moon', 'Moon'],
]

/** Both persons' planets sit in the other one's sign, both ways round, and all four are sure. */
function signsSwapped(a: PersonFacts, b: PersonFacts, x: Planet, y: Planet) {
  const same = (p: PersonFacts, q: PersonFacts) =>
    p.sky[x].signSure && q.sky[y].signSure && p.sky[x].sign === q.sky[y].sign
  return same(a, b) && same(b, a)
}

/** An element one of them has none of and the other has three times or more, both ways round. */
function fillsEachOther(a: PersonFacts, b: PersonFacts) {
  const fills = (p: PersonFacts, q: PersonFacts) =>
    SAJU_ELEMENTS.some((e) => p.elements[e] === 0 && q.elements[e] >= 3)
  return fills(a, b) && fills(b, a)
}

/** How many of the five personal planets stand in each kind of sign. Null when one is unsure. */
export function skyElements(person: PersonFacts): Record<SkyElement, number> | null {
  const count: Record<SkyElement, number> = { fire: 0, earth: 0, air: 0, water: 0 }
  for (const planet of PERSONAL) {
    if (!person.sky[planet].signSure) return null
    count[elementOfSign(person.sky[planet].sign)] += 1
  }
  return count
}

function skyFillsEachOther(a: PersonFacts, b: PersonFacts) {
  const x = skyElements(a)
  const y = skyElements(b)
  if (!x || !y) return false
  const fills = (p: typeof x, q: typeof x) =>
    (Object.keys(p) as SkyElement[]).some((e) => p[e] === 0 && q[e] >= 3)
  return fills(x, y) && fills(y, x)
}

/** Within a day of it: the Moon moves about 12 degrees a day against the Sun. */
const moonWithin = (person: PersonFacts, angle: number) =>
  apart(moonAhead(person.sky), angle) + person.sky.Moon.margin <= 12
const bornAtFullMoon = (person: PersonFacts) => moonWithin(person, 180)
const bornAtNewMoon = (person: PersonFacts) => moonWithin(person, 0)

function sharedFacts(a: PersonFacts, b: PersonFacts): SharedFact[] {
  const found: SharedFact[] = []
  const add = (id: SharedFact, holds: boolean) => holds && found.push(id)
  const bothTimes = a.timeKnown && b.timeKnown

  if (a.birthDate === b.birthDate) found.push('same-date')
  else add('same-birthday', a.birthDate.slice(5) === b.birthDate.slice(5))

  add('both-full-moon', bornAtFullMoon(a) && bornAtFullMoon(b))
  add(
    'full-and-new-moon',
    (bornAtFullMoon(a) && bornAtNewMoon(b)) || (bornAtNewMoon(a) && bornAtFullMoon(b))
  )

  const stems = STEM_HAP[a.day.stem]?.other === b.day.stem
  const push = STEM_CHUNG[a.day.stem] === b.day.stem
  const classic = BRANCH_HAP[a.day.branch]?.other === b.day.branch
  const pull = classic || Boolean(halfHarmonyOf(a.day.branch, b.day.branch))
  add('same-day-sign', a.day.stem === b.day.stem && a.day.branch === b.day.branch)
  add('double-match', stems && classic)
  add('push-and-pull', push && pull && BRANCH_CHUNG[a.day.branch] !== b.day.branch)

  const inSeat = (p: PersonFacts, q: PersonFacts) => seatLetter(p) === q.day.stem
  const matchesSeat = (p: PersonFacts, q: PersonFacts) =>
    STEM_HAP[seatLetter(p)]?.other === q.day.stem
  const helps = (p: PersonFacts, q: PersonFacts) =>
    (CHEONULGWIIN[p.day.stem] ?? []).includes(q.day.branch)
  add('in-each-seat', inSeat(a, b) && inSeat(b, a))
  add('match-each-seat', matchesSeat(a, b) && matchesSeat(b, a))
  add('helper-each', helps(a, b) && helps(b, a))

  if (bothTimes) {
    const most = (p: PersonFacts, q: PersonFacts) =>
      p.helpful !== null && q.elements[p.helpful] >= 3
    const day = (p: PersonFacts, q: PersonFacts) =>
      p.helpful !== null && elementOfStem(q.day.stem) === p.helpful
    add('most-helpful-each', most(a, b) && most(b, a))
    add('helpful-day-each', day(a, b) && day(b, a))
    add('missing-each', fillsEachOther(a, b))
  }
  add('missing-sky-each', skyFillsEachOther(a, b))

  add('sun-moon-signs', signsSwapped(a, b, 'Sun', 'Moon'))
  add('moon-venus-signs', signsSwapped(a, b, 'Moon', 'Venus'))
  add('venus-mars-signs', signsSwapped(a, b, 'Venus', 'Mars'))
  add('sun-venus-signs', signsSwapped(a, b, 'Sun', 'Venus'))
  const sameSign = PERSONAL.filter(
    (p) => a.sky[p].signSure && b.sky[p].signSure && a.sky[p].sign === b.sky[p].sign
  )
  add('three-signs', sameSign.length >= 3)

  const warm = WARM.filter(([x, y]) => {
    const kind = (m: ReturnType<typeof meeting>) => m.kind !== 'tense' && m.off <= 3
    return kind(meeting(a.sky[x], b.sky[y])) || kind(meeting(b.sky[x], a.sky[y]))
  }).length
  if (warm >= 4) found.push('four-warm')
  else add('three-warm', warm === 3)
  return found
}

/** Every rare and kind fact between the two, in no order. */
export function rareFacts(a: PersonFacts, b: PersonFacts): RareFact[] {
  const facts: RareFact[] = sharedFacts(a, b).map((id) =>
    id === 'full-and-new-moon' && !bornAtFullMoon(a)
      ? { id, a: 1, b: 0, off: 0 }
      : { id, a: 0, b: 1, off: 0 }
  )
  for (const pair of MEETINGS) {
    const [x, y] = pair.split('-') as [Planet, Planet]
    const ways: [PersonFacts, PersonFacts, Who, Who][] = [[a, b, 0, 1]]
    if (x !== y) ways.push([b, a, 1, 0])
    for (const [p, q, first, second] of ways) {
      const { kind, off } = meeting(p.sky[x], q.sky[y])
      if (kind !== 'tense' && off <= CLOSE) {
        facts.push({ id: `${pair}.${kind}`, a: first, b: second, off })
      }
    }
  }
  return facts
}
