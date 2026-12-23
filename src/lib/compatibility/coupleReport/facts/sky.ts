/** The sky of one birth, reduced to what the couple report reads: seven planets, signs, meetings. */
import { bodyLongitudeAt } from '@/lib/astrology/foundation/astrologyService'
import type { NatalInput } from '@/lib/astrology/foundation/types'

export const PLANETS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'] as const
export type Planet = (typeof PLANETS)[number]
/** The five that differ from person to person. Jupiter and Saturn stand still for a school year. */
export const PERSONAL: readonly Planet[] = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars']

export const SIGNS = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
] as const
export type Sign = (typeof SIGNS)[number]

export type SkyElement = 'fire' | 'earth' | 'air' | 'water'
const SKY_ELEMENTS: readonly SkyElement[] = ['fire', 'earth', 'air', 'water']
export const elementOfSign = (sign: Sign): SkyElement => SKY_ELEMENTS[SIGNS.indexOf(sign) % 4]

const turn = (degrees: number) => ((degrees % 360) + 360) % 360
const signAt = (longitude: number): Sign => SIGNS[Math.floor(turn(longitude) / 30)]
/** Shortest way around the circle between two places, 0 to 180. */
export const apart = (a: number, b: number) => {
  const d = turn(a - b)
  return d > 180 ? 360 - d : d
}

export interface SkyPoint {
  longitude: number
  /** How far the planet can be from `longitude`, because an hour or a city is missing. */
  margin: number
  sign: Sign
  /** False when the planet changed sign inside the hours we do not know. */
  signSure: boolean
}
export type Sky = Record<Planet, SkyPoint>

/** Hours either way that a birth without a city can be off: the mainland United States. */
const NO_CITY_HOURS = 3

/** The same wall clock moved by some hours, over midnight if need be. */
function shifted(input: NatalInput, hours: number): NatalInput {
  const t = new Date(
    Date.UTC(input.year, input.month - 1, input.date, input.hour + hours, input.minute)
  )
  return {
    ...input,
    year: t.getUTCFullYear(),
    month: t.getUTCMonth() + 1,
    date: t.getUTCDate(),
    hour: t.getUTCHours(),
    minute: t.getUTCMinutes(),
  }
}

/**
 * Reads the planets. Without a birth time `input` stands at noon and every planet gets its way over
 * the whole day; without a city three hours either way. Nothing is guessed: what is not the same for
 * all of these hours counts as not known.
 *
 * Planet by planet, not through the chart that the counselors use: that one is kept in the cache for
 * thirty days under the birth date, and this page says that it doesn't keep the birthdays.
 */
export function readSky(input: NatalInput, known: { time: boolean; place: boolean }): Sky {
  const ends = !known.time
    ? [
        { ...input, hour: 0, minute: 0 },
        { ...input, hour: 23, minute: 59 },
      ]
    : !known.place
      ? [shifted(input, -NO_CITY_HOURS), shifted(input, NO_CITY_HOURS)]
      : []
  const sky = {} as Sky
  for (const name of PLANETS) {
    const longitude = bodyLongitudeAt(input, name)
    const edges = ends.map((at) => bodyLongitudeAt(at, name))
    sky[name] = {
      longitude,
      margin: Math.max(0, ...edges.map((edge) => apart(edge, longitude))),
      sign: signAt(longitude),
      signSure: edges.every((edge) => signAt(edge) === signAt(longitude)),
    }
  }
  return sky
}

/** same: the same place in the sky. easy: 60 or 120 degrees. tense: 90 or 180 degrees. */
export type MeetingKind = 'same' | 'easy' | 'tense'
export interface Meeting {
  kind: MeetingKind
  /** Degrees from exact in the worst of the hours we do not know. */
  off: number
}

const ANGLES: readonly [number, MeetingKind][] = [
  [0, 'same'],
  [60, 'easy'],
  [90, 'tense'],
  [120, 'easy'],
  [180, 'tense'],
]

/** The closest of the five main angles between two planets of two people. */
export function meeting(a: SkyPoint, b: SkyPoint): Meeting {
  const between = apart(a.longitude, b.longitude)
  let best: Meeting = { kind: 'same', off: Infinity }
  let closest = Infinity
  for (const [angle, kind] of ANGLES) {
    const off = Math.abs(between - angle)
    if (off < closest) {
      closest = off
      best = { kind, off: off + a.margin + b.margin }
    }
  }
  return best
}

/** How far the Moon had moved ahead of the Sun: 0 new, 180 full. */
export const moonAhead = (sky: Sky) => turn(sky.Moon.longitude - sky.Sun.longitude)
