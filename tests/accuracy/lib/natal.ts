/**
 * Reference natal points for the accuracy checks: the natal targets a counselor row may
 * name, with longitude, speed and mask flags, for a destiny case or one compat person.
 *
 * The chart comes from the engine entry point (calculateNatalChart + the extra-point
 * extension the counselor uses), because a natal position is an input to the checks, not
 * what they test. Each planet is cross-checked against a fresh Swiss Ephemeris call at the
 * birth instant (Intl-resolved wall clock) in `natalSanity`, so a wrong natal chart cannot
 * pass silently either.
 *
 * Masks (lean-plus PLAN R6): time unknown → no Moon target, no ASC/MC/Vertex/Fortune, and a
 * natal body that moves ≥ 0.5°/day is printed `~Name` (dates use its noon value); city
 * unknown → no ASC/MC/Vertex/Fortune. Printed names: Node, Fortune, ASC (as the rows print).
 */
import { CASES, type CompatPerson } from './cases'
import * as sky from './sky'

export interface NatalTargetRef {
  /** Name as the counselor prints it (Node, Fortune, ASC, …). */
  printed: string
  /** Engine name (True Node, PartOfFortune, Ascendant, …). */
  engine: string
  lon: number
  speed: number | undefined
  /** `~` in the rows: time unknown and the point moves ≥ 0.5°/day (Moon always). */
  varies: boolean
}

export interface NatalRef {
  id: string
  birthDate: string
  /** The calculation anchor 'HH:MM' (12:00 when the time is unknown). */
  anchorTime: string
  timeZone: string
  latitude: number
  longitude: number
  timeUnknown: boolean
  cityUnknown: boolean
  placeUnreliable: boolean
  /** Every natal point (no masks), by printed name. */
  all: Map<string, NatalTargetRef>
  /** The transit/eclipse targets after the masks (Moon dropped when time unknown). */
  targets: NatalTargetRef[]
  ascendant: number | null
  /** Natal chart planets with their Placidus house (engine). */
  houses: Map<string, number>
}

const PRINTED: Record<string, string> = {
  'True Node': 'Node',
  'Mean Node': 'Node',
  PartOfFortune: 'Fortune',
  Ascendant: 'ASC',
}
const PLACE_POINTS = new Set(['ASC', 'MC', 'Vertex', 'Fortune'])
const VARIES_DEG_PER_DAY = 0.5

export interface BirthSpec {
  id: string
  birthDate: string
  birthTime: string | null
  timeUnknown: boolean
  cityUnknown: boolean
  timeZone: string
  latitude?: number
  longitude?: number
}

const memo = new Map<string, Promise<NatalRef>>()

export function natalRef(spec: BirthSpec): Promise<NatalRef> {
  const key = JSON.stringify(spec)
  const hit = memo.get(key)
  if (hit) return hit
  const p = (async (): Promise<NatalRef> => {
    const { calculateNatalChart, toChart } =
      await import('@/lib/astrology/foundation/astrologyService')
    const { expandChartWithPoints } = await import('@/lib/destiny/eclipseRows')
    const { defaultLatitudeFor, defaultLongitudeFor } = await import('@/lib/saju/timezone')
    const anchorTime = spec.timeUnknown || !spec.birthTime ? '12:00' : spec.birthTime
    const latitude =
      spec.cityUnknown || spec.latitude === undefined
        ? defaultLatitudeFor(spec.timeZone)
        : spec.latitude
    const longitude =
      spec.cityUnknown || spec.longitude === undefined
        ? defaultLongitudeFor(spec.timeZone)
        : spec.longitude
    const [year, month, date] = spec.birthDate.split('-').map(Number)
    const [hour, minute] = anchorTime.split(':').map(Number)
    const chart = await calculateNatalChart({
      year,
      month,
      date,
      hour,
      minute,
      latitude,
      longitude,
      timeZone: spec.timeZone,
    })
    // the same conversion the destiny builder uses (counselorContext: toChart(..., { withMeta: true }))
    const expanded = expandChartWithPoints(toChart(chart, { withMeta: true }), latitude, longitude)
    const placeUnreliable = spec.timeUnknown || spec.cityUnknown
    const all = new Map<string, NatalTargetRef>()
    const houses = new Map<string, number>()
    const add = (engine: string, lon: number, speed: number | undefined) => {
      const printed = PRINTED[engine] ?? engine
      if (all.has(printed)) return
      all.set(printed, {
        printed,
        engine,
        lon,
        speed,
        varies:
          spec.timeUnknown && (engine === 'Moon' || Math.abs(speed ?? 0) >= VARIES_DEG_PER_DAY),
      })
    }
    for (const p of expanded.planets) {
      if (p.name === 'South Node') continue
      add(p.name, p.longitude, p.speed)
    }
    for (const p of chart.planets) houses.set(PRINTED[p.name] ?? p.name, p.house)
    if (chart.ascendant) add('Ascendant', chart.ascendant.longitude, undefined)
    if (chart.mc) add('MC', chart.mc.longitude, undefined)
    const targets = [...all.values()].filter(
      (t) =>
        !(placeUnreliable && PLACE_POINTS.has(t.printed)) &&
        !(spec.timeUnknown && t.printed === 'Moon')
    )
    return {
      id: spec.id,
      birthDate: spec.birthDate,
      anchorTime,
      timeZone: spec.timeZone,
      latitude,
      longitude,
      timeUnknown: spec.timeUnknown,
      cityUnknown: spec.cityUnknown,
      placeUnreliable,
      all,
      targets,
      ascendant: chart.ascendant?.longitude ?? null,
      houses,
    }
  })()
  memo.set(key, p)
  return p
}

/** The birth spec of a destiny case (the route's normalisation: no coordinates = city unknown). */
export function destinySpec(id: string): BirthSpec {
  const b = CASES.destiny[id].body
  const cityUnknown = b.birthCityUnknown || (b.latitude === undefined && b.longitude === undefined)
  return {
    id,
    birthDate: b.birthDate,
    birthTime: b.birthTimeUnknown ? null : (b.birthTime ?? null),
    timeUnknown: b.birthTimeUnknown || !b.birthTime,
    cityUnknown,
    timeZone: b.timezone,
    latitude: cityUnknown ? undefined : b.latitude,
    longitude: cityUnknown ? undefined : b.longitude,
  }
}

/** The birth spec of compat person `side` of a pair (no coordinates = city unknown). */
export function compatSpec(pairId: string, side: 'A' | 'B'): BirthSpec {
  const p: CompatPerson = CASES.compat[pairId].persons[side === 'A' ? 0 : 1]
  const cityUnknown = p.latitude === undefined || p.longitude === undefined
  return {
    id: `${pairId}-${side}`,
    birthDate: p.date,
    birthTime: p.timeUnknown ? null : p.time,
    timeUnknown: p.timeUnknown,
    cityUnknown,
    timeZone: p.timeZone,
    latitude: p.latitude,
    longitude: p.longitude,
  }
}

/**
 * Every planet of the reference chart vs a fresh swe_calc_ut at the anchor instant
 * (Intl-resolved). Returns the worst arc in degrees.
 */
export function natalSanity(ref: NatalRef): { worst: number; at: string } {
  const ms = sky.wallToMs(ref.birthDate, ref.anchorTime, ref.timeZone)
  let worst = { worst: 0, at: '' }
  for (const body of [
    'Sun',
    'Moon',
    'Mercury',
    'Venus',
    'Mars',
    'Jupiter',
    'Saturn',
    'Uranus',
    'Neptune',
    'Pluto',
  ]) {
    const t = ref.all.get(body)
    if (!t) continue
    const d = Math.abs(sky.signedArc(sky.lonAt(body, ms), t.lon))
    if (d > worst.worst) worst = { worst: d, at: body }
  }
  return worst
}
