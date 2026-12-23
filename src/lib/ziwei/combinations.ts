/**
 * Finds the well-known combinations in a natal chart and returns the facts behind each one, so a
 * later reader can weigh it. Rules: docs/doctrine/ziwei.md §8.
 */
import { mod12 } from './cycle'
import {
  COMBINATIONS,
  COMBINATION_EVIDENCE,
  COMBINATION_KINDS,
  COMBINATION_STATUS,
  NOT_BROKEN_BY_DIFFICULT_STARS,
  type Area,
  type Condition,
} from './data/combinations'
import { branchAt } from './data/ganzhi'
import { palaceNameAt } from './data/palaces'
import { MAIN_STAR_IDS, STARS, type StarId } from './data/stars'
import { JI, LU, TRANSFORMATIONS } from './data/transformations'
import type { ZiweiCombination, ZiweiCombinationFact, ZiweiPlace } from './types'

export interface CombinationInput {
  lifeBranch: number
  branches: ReadonlyMap<StarId, number>
  /** Stars that carry 祿 權 科 忌 from the birth year. */
  transformed: readonly StarId[]
}

const DIFFICULT: readonly StarId[] = [
  'qingyang',
  'tuoluo',
  'huoxing',
  'lingxing',
  'dikong',
  'dijie',
]

const PLACE_BY_OFFSET: Readonly<Record<number, ZiweiPlace>> = {
  0: 'self',
  1: 'flank',
  4: 'trine',
  6: 'opposite',
  8: 'trine',
  11: 'flank',
}
const AREAS: Readonly<Record<Area, readonly number[]>> = {
  self: [0],
  trine: [4, 8],
  sfsz: [0, 4, 6, 8],
}

export function findCombinations(input: CombinationInput): ZiweiCombination[] {
  const { lifeBranch, branches, transformed } = input
  const branchOf = (star: StarId): number => {
    const branch = branches.get(star)
    if (branch === undefined)
      throw new Error(`combination reads a star that is not placed: ${star}`)
    return branch
  }
  const offsetOf = (star: StarId): number => mod12(branchOf(star) - lifeBranch)
  const isIn = (star: StarId, area: Area): boolean => AREAS[area].includes(offsetOf(star))

  const factAt = (
    branch: number,
    star: StarId | null,
    transformation: number | null
  ): ZiweiCombinationFact => {
    const place = PLACE_BY_OFFSET[mod12(branch - lifeBranch)] ?? 'elsewhere'
    const palace = palaceNameAt(lifeBranch, branch)
    const at = branchAt(branch)
    const change = transformation === null ? null : TRANSFORMATIONS[transformation]
    const who = [star && STARS[star], change].filter((x) => x !== null)
    return {
      id: [...who.map((x) => x.id), at.id].join(':'),
      ko: `${palace.ko}(${at.ko})${who.length ? '의 ' : ''}${who.map((x) => x.ko).join(' ')}`,
      en: `${who.map((x) => x.en).join(', ')}${who.length ? ' in ' : ''}${palace.en} (${at.en})`,
      hanja: `${palace.hanja}${at.hanja}${who.map((x) => x.hanja).join('')}`,
      star: star && STARS[star],
      transformation: change,
      branch: at,
      palace,
      place,
    }
  }
  const starFact = (star: StarId, transformation: number | null = null): ZiweiCombinationFact =>
    factAt(branchOf(star), star, transformation)
  const lifeFact = (): ZiweiCombinationFact => factAt(lifeBranch, null, null)
  const opposed = (pair: readonly [StarId, StarId], first: number, second: number): boolean => {
    const [a, b] = pair.map(offsetOf)
    return (a === first && b === second) || (a === second && b === first)
  }

  /** Facts that satisfy the condition, or null when it does not hold. */
  const check = (c: Condition): ZiweiCombinationFact[] | null => {
    if ('all' in c) return c.all.every((s) => isIn(s, c.in)) ? c.all.map((s) => starFact(s)) : null
    if ('any' in c) {
      const found = c.any.filter((s) => isIn(s, c.in))
      return found.length ? found.map((s) => starFact(s)) : null
    }
    if ('flank' in c) return opposed(c.flank, 1, 11) ? c.flank.map((s) => starFact(s)) : null
    if ('faceOff' in c) return opposed(c.faceOff, 0, 6) ? c.faceOff.map((s) => starFact(s)) : null
    if ('lifeAt' in c) return c.lifeAt.includes(lifeBranch) ? [lifeFact()] : null
    if ('noMainStar' in c) {
      return MAIN_STAR_IDS.some((s) => offsetOf(s) === 0) ? null : [lifeFact()]
    }
    if ('at' in c) return c.at.includes(branchOf(c.star)) ? [starFact(c.star)] : null
    if ('carries' in c) {
      return transformed[c.carries] === c.star ? [starFact(c.star, c.carries)] : null
    }
    if ('transformed' in c) {
      const star = transformed[c.transformed]
      return isIn(star, c.in) ? [starFact(star, c.transformed)] : null
    }
    const found = [
      ...(isIn('lucun', c.wealthIn) ? [starFact('lucun')] : []),
      ...(isIn(transformed[LU], c.wealthIn) ? [starFact(transformed[LU], LU)] : []),
    ]
    return found.length ? found : null
  }

  const results: ZiweiCombination[] = []
  for (const rule of COMBINATIONS) {
    const formedBy = new Map<string, ZiweiCombinationFact>()
    const holds = rule.when.every((condition) => {
      const facts = check(condition)
      facts?.forEach((fact) => formedBy.set(fact.id, fact))
      return facts !== null
    })
    if (!holds) continue

    // "Hit" = in the life palace or in a palace that holds one of the stars that form it.
    const own = new Set([...formedBy.values()].map((fact) => fact.star?.id))
    const cells = new Set([lifeBranch, ...[...formedBy.values()].map((f) => f.branch.index)])
    const isHere = (star: StarId): boolean => cells.has(branchOf(star))
    const hitBy = [
      ...DIFFICULT.filter((s) => !own.has(s) && isHere(s)).map((s) => starFact(s)),
      ...(isHere(transformed[JI]) ? [starFact(transformed[JI], JI)] : []),
    ]
    const broken =
      rule.kind === 'good' && hitBy.length > 0 && !NOT_BROKEN_BY_DIFFICULT_STARS.has(rule.name.id)
    results.push({
      ...rule.name,
      kind: COMBINATION_KINDS[rule.kind],
      status: broken ? COMBINATION_STATUS.broken : COMBINATION_STATUS.formed,
      evidence: COMBINATION_EVIDENCE[rule.evidence],
      foundInPctOfCharts: rule.foundInPctOfCharts,
      formedBy: [...formedBy.values()],
      hitBy,
    })
  }
  return results
}
