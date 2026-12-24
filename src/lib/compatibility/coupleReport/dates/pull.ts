/**
 * What the letters of a month or a day do to one person's birth letters. Which letters pull towards
 * each other and which push apart is the old tradition; how much each one counts is our own rule.
 */
import type { Area } from '@/lib/destiny/yearReport/areas'
import type { LuckRelation, LuckRelationKind } from '@/lib/saju/currentUnse'

type Weights = Partial<Record<LuckRelationKind, number>>
const PUSHES: Weights = { 천간충: 3, 지지충: 3, 지지파: 2, 지지해: 2, 지지형: 2, 원진: 1 }
const PULLS: Weights = { 천간합: 2, 지지육합: 2, 지지삼합: 3, 반합: 1 }

export type Tone = 'supportive' | 'steady' | 'mixed' | 'pressing'
export type Side = 'warm' | 'rubs'

/** The part of life a birth letter stands for. The day has two: yourself, and the person next to you. */
function areaOf({ kind, natalPillar }: LuckRelation): Area {
  if (natalPillar === 'day') return kind.startsWith('천간') ? 'you' : 'people'
  return natalPillar === 'month' ? 'work' : natalPillar === 'year' ? 'home' : 'making'
}

/** A team of three animals is one pull, however many birth letters are in it. */
function onceATeam(relations: readonly LuckRelation[], seen: (r: LuckRelation) => string) {
  const teams = new Set<string>()
  return relations.filter((r) => {
    if (r.kind !== '지지삼합') return true
    const known = teams.has(seen(r))
    teams.add(seen(r))
    return !known
  })
}

const sum = (relations: readonly LuckRelation[], weights: Weights) =>
  relations.reduce((total, r) => total + (weights[r.kind] ?? 0), 0)

/** The birth day itself being pushed counts more than anything else. Otherwise 3 more decide. */
export function toneOf(relations: readonly LuckRelation[]): Tone {
  const counted = onceATeam(relations, () => 'team')
  const push = sum(counted, PUSHES)
  const pull = sum(counted, PULLS)
  if (!push && !pull) return 'steady'
  if (
    counted.some((r) => r.natalPillar === 'day' && ['천간충', '지지충', '지지파'].includes(r.kind))
  )
    return 'pressing'
  if (!push || pull >= push + 3) return 'supportive'
  return push >= pull + 3 ? 'pressing' : 'mixed'
}

/** The parts of life it touches, and whether kindly. Where both are close, neither side is named. */
export function sidesOf(relations: readonly LuckRelation[]): Partial<Record<Area, Side>> {
  const sides: Partial<Record<Area, Side>> = {}
  const counted = onceATeam(relations, areaOf)
  const pushing = counted.filter((r) => PUSHES[r.kind])
  const pulling = counted.filter((r) => PULLS[r.kind])
  for (const area of new Set([...pushing, ...pulling].map(areaOf))) {
    const here = counted.filter((r) => areaOf(r) === area)
    const push = sum(here, PUSHES)
    const pull = sum(here, PULLS)
    if (push && (!pull || push >= pull + 2)) sides[area] = 'rubs'
    else if (pull && (!push || pull >= push + 2)) sides[area] = 'warm'
  }
  return sides
}
