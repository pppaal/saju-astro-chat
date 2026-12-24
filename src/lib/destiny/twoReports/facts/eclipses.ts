/**
 * The eclipses of the year and what they touch in one chart, each with its real angle. A quarter circle
 * away is not "close to": whoever names a point names the angle with it.
 */
import type { Bi } from '../types'
import { b, fill } from '../words'
import type { ReportContext } from './context'

export type HardAngle = 'conjunction' | 'square' | 'opposition'

/** The points a reader is told about, engine names. */
export const ECLIPSE_POINTS = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Ascendant',
  'MC',
] as const
export type EclipsePoint = (typeof ECLIPSE_POINTS)[number]

/** Further away than this, in degrees, an eclipse is not said to touch a point. */
const ORB = 2

export interface EclipseTouch {
  point: EclipsePoint
  angle: HardAngle
  /** Degrees from the exact angle. */
  orb: number
  /** No birth time: the point moves too much in a day to be sure. */
  varies: boolean
}

export interface EclipseFacts {
  date: string
  type: 'solar' | 'lunar'
  /** Whole-sign house, null without a rising point. */
  house: number | null
  /** What it touches, the nearest first. Often empty. */
  touches: EclipseTouch[]
}

const ANGLES: ReadonlySet<string> = new Set<HardAngle>(['conjunction', 'square', 'opposition'])

export const eclipsesOf = (c: ReportContext): EclipseFacts[] =>
  c.astro.eclipses
    .filter((e) => e.date >= c.span.from && e.date <= c.span.to)
    .map((e) => ({
      date: e.date,
      type: e.type,
      house: e.wsHouse,
      touches: e.contacts
        .filter(
          (x) =>
            ANGLES.has(x.aspect) &&
            x.orb <= ORB &&
            (ECLIPSE_POINTS as readonly string[]).includes(x.point)
        )
        .map(({ point, aspect, orb, varies }) => ({
          point: point as EclipsePoint,
          angle: aspect as HardAngle,
          orb,
          varies,
        }))
        .sort((a, z) => a.orb - z.orb),
    }))

const PLACE: Readonly<Record<HardAngle, Bi>> = {
  conjunction: b('exactly on {point}', '{point:과} 겹치는 자리'),
  square: b('at a hard angle to {point}', '{point:과} 부딪히는 각도'),
  opposition: b('directly opposite {point}', '{point}의 정반대 자리'),
}
/** "at a hard angle to your Saturn" / "태어날 때의 토성과 부딪히는 각도". `point` is the reader's name for it. */
export const anglePlace = (angle: HardAngle, point: Bi): Bi => fill(PLACE[angle], { point })
