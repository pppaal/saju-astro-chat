/**
 * The twelve saju months of the year seen from one birth, and where the planets walk.
 * A saju month starts around the 5th, so every calendar month has two of them.
 */
import { monthWindows } from '@/lib/calendar-engine/periodPillars'
import { sweLongitudeAt, type FastBody } from '@/lib/calendar-engine/exactContacts'
import { periodRelations } from '@/lib/destiny/periodFacts'
import { CHEONEUL_GWIIN_MAP } from '@/lib/saju/constants'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import type { LuckRelation } from '@/lib/saju/currentUnse'
import { getSibsinKo } from '@/lib/saju/cycleRelations'
import { DOHWA_BY_DAY_BRANCH } from '@/lib/saju/shinsal'
import type { Span } from '../types'
import { houseIn, signOf, type ReportContext } from './context'
import { eachDay } from './dates'

export const ROLE_IDS = [
  '비견',
  '겁재',
  '식신',
  '상관',
  '편재',
  '정재',
  '편관',
  '정관',
  '편인',
  '정인',
] as const
/** The ten roles, engine names. */
export type RoleId = (typeof ROLE_IDS)[number]

export type RoleGroup = 'companion' | 'output' | 'wealth' | 'officer' | 'resource'
export const GROUP_OF: Readonly<Record<RoleId, RoleGroup>> = {
  비견: 'companion',
  겁재: 'companion',
  식신: 'output',
  상관: 'output',
  편재: 'wealth',
  정재: 'wealth',
  편관: 'officer',
  정관: 'officer',
  편인: 'resource',
  정인: 'resource',
}

/** Role of a letter seen from the birth day letter. */
export function roleOf(dayStem: string, stem: string): RoleId {
  const role = getSibsinKo(dayStem, stem)
  if (!(ROLE_IDS as readonly string[]).includes(role)) throw new Error(`unknown role: ${role}`)
  return role as RoleId
}

export type LinkArea = 'year' | 'month' | 'day' | 'time' | 'self'
export type LinkHow = 'join' | 'clash' | 'rub'
export interface MonthLink {
  /** year = family, month = work, day = partner seat, time = side projects, self = you. */
  area: LinkArea
  how: LinkHow
  kinds: string[]
}

const JOIN = new Set(['천간합', '지지육합', '반합', '지지삼합'])
const CLASH = new Set(['천간충', '지지충'])
export const RUB: ReadonlySet<string> = new Set(['지지형', '지지파', '지지해', '원진'])
const HOWS: ReadonlyArray<[LinkHow, ReadonlySet<string>]> = [
  ['join', JOIN],
  ['clash', CLASH],
  ['rub', RUB],
]

/** The upper letter of the day is you, the lower one is the partner seat: never mixed. */
export function linksOf(relations: readonly LuckRelation[]): MonthLink[] {
  const out: MonthLink[] = []
  for (const pillar of ['day', 'month', 'year', 'time'] as const)
    for (const [how, set] of HOWS) {
      const kinds = relations
        .filter((r) => r.natalPillar === pillar && set.has(r.kind))
        .map((r) => r.kind as string)
      if (!kinds.length) continue
      if (pillar !== 'day') {
        out.push({ area: pillar, how, kinds })
        continue
      }
      const upper = kinds.filter((k) => k.startsWith('천간'))
      const lower = kinds.filter((k) => !k.startsWith('천간'))
      if (lower.length) out.push({ area: 'day', how, kinds: lower })
      if (upper.length) out.push({ area: 'self', how, kinds: upper })
    }
  return out
}

/** Why a month can bring somebody. Old rules, see tables of sources in the plan. */
export type LoveSignId = 'joinBoth' | 'join' | 'half' | 'self' | 'charm' | 'clash'
const LOVE_WEIGHT: Readonly<Record<LoveSignId, number>> = {
  joinBoth: 4.5,
  join: 3,
  half: 2,
  self: 1,
  charm: 2,
  clash: 1,
}

export interface SajuMonth extends Span {
  stem: string
  branch: string
  /** Who comes: the upper letter. */
  role: RoleId
  /** What it is about: the main letter hidden in the lower one. */
  topic: RoleId
  links: MonthLink[]
  love: LoveSignId[]
  loveWeight: number
  helper: boolean
}

export const partnerGroupOf = (sex: ReportContext['sex']): RoleGroup | null =>
  sex === 'female' ? 'officer' : sex === 'male' ? 'wealth' : null

export const charmBranchOf = (c: ReportContext): string => DOHWA_BY_DAY_BRANCH[c.natal.dayBranch]

function loveOf(
  c: ReportContext,
  relations: readonly LuckRelation[],
  branch: string
): LoveSignId[] {
  const out: LoveSignId[] = []
  const day = relations.filter((r) => r.natalPillar === 'day').map((r) => r.kind as string)
  const upper = day.includes('천간합')
  if (day.includes('지지육합')) out.push(upper ? 'joinBoth' : 'join')
  else if (day.includes('반합') || day.includes('지지삼합')) out.push('half')
  else if (upper) out.push('self')
  // The charm animal of five seats does not get along with the seat itself: then it is no plus.
  const tied = day.includes('지지육합') || day.includes('반합') || day.includes('지지삼합')
  if (charmBranchOf(c) === branch && (tied || !day.some((k) => RUB.has(k)))) out.push('charm')
  if (day.includes('지지충')) out.push('clash')
  return out
}

export function sajuMonths(c: ReportContext, span: Span = c.span): SajuMonth[] {
  const want = partnerGroupOf(c.sex)
  return monthWindows({ start: span.from, end: span.to }, c.tz).map((w) => {
    const relations = periodRelations(c.natal, w.stem, w.branch)
    const role = roleOf(c.natal.dayStem, w.stem)
    const love = c.minor ? [] : loveOf(c, relations, w.branch)
    const base = love.reduce((sum, id) => sum + LOVE_WEIGHT[id], 0)
    return {
      from: w.startDate < span.from ? span.from : w.startDate,
      to: w.endDate > span.to ? span.to : w.endDate,
      stem: w.stem,
      branch: w.branch,
      role,
      topic: roleOf(c.natal.dayStem, BRANCH_MAIN_QI[w.branch]),
      links: linksOf(relations),
      love,
      // The partner letter only adds weight where another sign stands. It is never the only reason.
      loveWeight: base > 0 && want && GROUP_OF[role] === want ? base + 1 : base,
      helper: (CHEONEUL_GWIIN_MAP[c.natal.dayStem] ?? []).includes(w.branch),
    }
  })
}

export interface HouseSpan extends Span {
  house: number | null
}

const noonish = (d: string) => Date.parse(`${d}T18:00:00Z`)

/** The spans a planet spends in each sign, with the whole-sign house. */
export function houseSpans(c: ReportContext, body: FastBody, span: Span): HouseSpan[] {
  const out: Array<HouseSpan & { sign: string }> = []
  for (const d of eachDay(span)) {
    const longitude = sweLongitudeAt(body, noonish(d))
    const sign = signOf(longitude)
    const last = out[out.length - 1]
    if (last && last.sign === sign) last.to = d
    else out.push({ from: d, to: d, sign, house: houseIn(c.asc, longitude) })
  }
  return out.map(({ from, to, house }) => ({ from, to, house }))
}
