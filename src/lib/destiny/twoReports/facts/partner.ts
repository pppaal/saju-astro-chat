/**
 * What the chart says about the person to meet: ids only, the words are in ../text.
 * Never said: the person's sex, skin, race, weight, exact age or height.
 */
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import { JIJANGGAN } from '@/lib/saju/constants'
import type { PlaceId, SignId } from '../types'
import { houseIn, signOf, type ReportContext } from './context'
import { partnerRuler } from './days'
import { GROUP_OF, partnerGroupOf, roleOf, type RoleGroup, type RoleId } from './months'

export const CLASSIC_PLANETS = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
] as const
export type ClassicPlanet = (typeof CLASSIC_PLANETS)[number]

export type Introducer = Extract<PlaceId, 'older' | 'friend' | 'self' | 'newer' | 'nobody'>
export type PillarId = 'year' | 'month' | 'day' | 'time'

export interface PartnerFacts {
  /** Lower letter of the birth day: the partner seat. */
  seat: string
  seatRole: RoleId
  seatGroup: RoleGroup
  /** Who introduces you, from the letters hidden in the partner seat. */
  introducer: { id: Introducer; letter: string | null }
  /** Nearest pillar that carries the partner letter: near or far. Null when the sex is not given. */
  distance: PillarId | null
  /** Only with a birth time and a birth place. */
  west: {
    /** Sign opposite the rising sign: the face. */
    sign: SignId
    ruler: ClassicPlanet
    /** House of that ruler: the place. */
    house: number
    /** Planet that speaks for the job: one in the 7th house, else the ruler. */
    work: ClassicPlanet
    workFrom: 'seventh' | 'ruler'
    /** Other planets in the 7th house, farther from the setting point. */
    also: ClassicPlanet[]
  } | null
  /** The one place of the report. A house, or the introducer when no house names a place. */
  place: PlaceId
  /** Only when every clue in the chart agrees. */
  age: 'older' | 'same' | 'younger' | null
}

type AgeClue = NonNullable<PartnerFacts['age']>
const AGE_BY_GROUP: Readonly<Record<RoleGroup, AgeClue>> = {
  companion: 'same',
  output: 'younger',
  wealth: 'younger',
  officer: 'older',
  resource: 'older',
}
const AGE_BY_PILLAR: Readonly<Record<PillarId, AgeClue | null>> = {
  year: 'older',
  month: 'same',
  day: null,
  time: 'younger',
}
const AGE_BY_PLANET: Readonly<Partial<Record<ClassicPlanet, AgeClue>>> = {
  Mercury: 'younger',
  Saturn: 'older',
}

/** Houses 1 and 8 have no meeting place in the old books. */
const PLACE_OF_HOUSE: Readonly<Record<number, PlaceId>> = {
  2: 'h2',
  3: 'h3',
  4: 'h4',
  5: 'h5',
  6: 'h6',
  7: 'h7',
  9: 'h9',
  10: 'h10',
  11: 'h11',
  12: 'h12',
}

function introducerOf(c: ReportContext): PartnerFacts['introducer'] {
  const { pillars, dayStem, dayBranch } = c.natal
  const main = BRANCH_MAIN_QI[dayBranch]
  const hidden = Object.values(JIJANGGAN[dayBranch] ?? {}).filter((x): x is string => !!x)
  const shown: Array<[Introducer, string | undefined]> = [
    ['older', pillars.year.stem],
    ['friend', pillars.month.stem],
    ['newer', pillars.time?.stem],
    ['self', dayStem],
  ]
  // The main hidden letter first, then the others. Which layer counts is our choice.
  for (const letter of [main, ...hidden.filter((h) => h !== main)]) {
    const hit = shown.find(([, stem]) => stem === letter)
    if (hit) return { id: hit[0], letter }
  }
  return { id: 'nobody', letter: null }
}

function distanceOf(c: ReportContext): PillarId | null {
  const want = partnerGroupOf(c.sex)
  if (!want) return null
  const { pillars, dayStem } = c.natal
  const order: PillarId[] = ['day', 'month', 'time', 'year']
  for (const layer of ['stem', 'branch'] as const)
    for (const key of order) {
      const p = pillars[key]
      if (!p || (layer === 'stem' && key === 'day')) continue
      const letter = layer === 'stem' ? p.stem : BRANCH_MAIN_QI[p.branch]
      if (GROUP_OF[roleOf(dayStem, letter)] === want) return key
    }
  return null
}

function westOf(c: ReportContext): PartnerFacts['west'] {
  if (c.asc === null) return null
  const setting = (c.asc + 180) % 360
  const ruler = partnerRuler(c.asc) as ClassicPlanet
  const house = houseIn(c.asc, c.longitudes[ruler])
  if (house === null) return null
  const far = (longitude: number) => Math.abs(((longitude - setting + 540) % 360) - 180)
  const inSeventh = CLASSIC_PLANETS.filter((p) => houseIn(c.asc, c.longitudes[p]) === 7).sort(
    (a, b) => far(c.longitudes[a]) - far(c.longitudes[b])
  )
  return {
    sign: signOf(setting),
    ruler,
    house,
    work: inSeventh[0] ?? ruler,
    workFrom: inSeventh.length ? 'seventh' : 'ruler',
    also: inSeventh.slice(1),
  }
}

export function partnerFacts(c: ReportContext): PartnerFacts | null {
  if (c.minor) return null
  const seat = c.natal.dayBranch
  const seatRole = roleOf(c.natal.dayStem, BRANCH_MAIN_QI[seat])
  const introducer = introducerOf(c)
  const distance = distanceOf(c)
  const west = westOf(c)
  const clues = [
    AGE_BY_GROUP[GROUP_OF[seatRole]],
    distance ? AGE_BY_PILLAR[distance] : null,
    west ? AGE_BY_PLANET[west.work] : null,
  ].filter((x): x is AgeClue => !!x)
  const agreed = clues.length > 1 && clues.every((x) => x === clues[0]) ? clues[0] : null
  return {
    seat,
    seatRole,
    seatGroup: GROUP_OF[seatRole],
    introducer,
    distance,
    west,
    place: (west && PLACE_OF_HOUSE[west.house]) || introducer.id,
    // Nobody under 22 is told to look for somebody younger.
    age: agreed === 'younger' && c.ageOnJan1 < 22 ? null : agreed,
  }
}
