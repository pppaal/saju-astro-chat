/**
 * The Western side of the sheet: the slow planets over three years, the fast ones in the year of the report,
 * and in which part of the chart each of them stands. A day is always a day where the reader is.
 */
import { transitWeight } from '@/lib/destiny/yearReport/signals'
import {
  exactFastContacts,
  sweLongitudeAt,
  type ExactContact,
  type FastBody,
} from '@/lib/calendar-engine/exactContacts'
import { utcOffsetMinutesAt } from '@/lib/datetime/resolveBirthInstant'
import type { Bi, Span } from '../../types'
import { signIndex, type ReportContext } from '../../facts/context'
import { addDays, dayGap, eachDay, overlap } from '../../facts/dates'
import { HARD } from '../../facts/heavy'
import { b, josa, PLANET } from '../../words'
import { row, type Pen } from './pen'
import { ANGLE, NATAL, PART, STANDS_FOR } from './words'

export const SLOW_BODIES = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'] as const
export type SlowBody = (typeof SLOW_BODIES)[number]
const NATAL_BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'] as const

/** Each way to stand at an angle, as degrees ahead of the point. */
const STEPS: ReadonlyArray<readonly [number, string]> = [
  [0, 'conjunction'],
  [60, 'sextile'],
  [90, 'square'],
  [120, 'trine'],
  [180, 'opposition'],
  [240, 'trine'],
  [270, 'square'],
  [300, 'sextile'],
]

export interface Contact {
  body: string
  aspect: string
  /** A point of the birth chart, engine name. */
  target: string
  /** Further points the same planet meets on the same day at the same angle. */
  more?: string[]
}

export interface Meeting extends Contact {
  date: string
  weight: number
}

/** A slow planet, exact in the year of the report. */
export interface SlowMeeting extends Meeting {
  /** Which of the `of` times in this year. */
  nth: number
  of: number
  /** No birth time: between these two days, by the hour of birth. */
  between: Span | null
}

/** A planet in one sign, with the part of the chart when the rising sign is known. */
export interface SignSpan extends Span {
  sign: number
  house: number | null
}

export interface NatalPoint {
  name: string
  longitude: number
}

export interface Sky {
  points: NatalPoint[]
  /** In order of time. */
  slow: SlowMeeting[]
  /** Every exact slow meeting of the year before, the year and the year after. */
  around: Meeting[]
  /** Without the Moon, and without the Sun on its own place. */
  fast: ExactContact[]
  /** Jupiter and Saturn over three years, Sun, Mercury, Venus and Mars over the year. */
  signs: Readonly<Record<string, SignSpan[]>>
  houseOf: (name: string) => number | null
  /** Sign of a planet at both ends of the birth day. */
  signsOfBirthDay: (name: string) => [number, number]
}

const turn = (x: number) => ((((x + 180) % 360) + 360) % 360) - 180
/** The same reader of the ephemeris takes the slow planets too. */
const longitudeAt = (body: string, ms: number) => sweLongitudeAt(body as FastBody, ms)

/** An hour of a day on the clock of a time zone. */
export function clockAt(date: string, hour: number, timeZone: string): number {
  const wall = Date.parse(`${date}T00:00:00Z`) + hour * 3_600_000
  const guess = wall - utcOffsetMinutesAt(wall, timeZone) * 60_000
  return wall - utcOffsetMinutesAt(guess, timeZone) * 60_000
}

export function skyOf(c: ReportContext, timed: boolean): Sky {
  const { year, span } = c
  const years: Span = { from: `${year - 1}-01-01`, to: `${year + 1}-12-31` }
  const days = eachDay({ from: years.from, to: addDays(years.to, 1) })
  const midnights = days.map((d) => clockAt(d, 0, c.tz))
  const paths = new Map(SLOW_BODIES.map((x) => [x, midnights.map((ms) => longitudeAt(x, ms))]))

  const points: NatalPoint[] = NATAL_BODIES.filter((name) => timed || name !== 'Moon').map(
    (name) => ({ name, longitude: c.longitudes[name] })
  )
  if (timed && c.asc !== null) points.push({ name: 'Ascendant', longitude: c.asc })
  if (timed && c.mc !== null) points.push({ name: 'MC', longitude: c.mc })
  const longitudeOf = (name: string) =>
    points.find((p) => p.name === name)?.longitude ?? c.longitudes[name]

  /** The days on which a slow planet passes an angle to a longitude. */
  const crossings = (body: SlowBody, longitude: number, aspect: string): string[] => {
    const path = paths.get(body) as number[]
    const out: string[] = []
    for (const [step, name] of STEPS) {
      if (name !== aspect) continue
      for (let k = 0; k + 1 < path.length; k++) {
        const [a, z] = [turn(path[k] - longitude - step), turn(path[k + 1] - longitude - step)]
        if (Math.abs(a) < 5 && Math.abs(z) < 5 && a !== 0 && a * z <= 0) out.push(days[k])
      }
    }
    return out.sort()
  }
  /** Where a planet comes closest to an angle within some weeks, when it turns back before it. */
  const closest = (body: SlowBody, longitude: number, aspect: string, near: string): string => {
    const path = paths.get(body) as number[]
    const steps = STEPS.filter(([, name]) => name === aspect).map(([step]) => step)
    const off = (k: number) =>
      Math.min(...steps.map((step) => Math.abs(turn(path[k] - longitude - step))))
    const around = days.flatMap((d, k) => (dayGap(d, near) <= 40 ? [k] : []))
    return days[around.reduce((best, k) => (off(k) < off(best) ? k : best), around[0])]
  }

  const { birthDate, birthTz } = c.facts.meta
  const atBirthDay = (name: string, hour: number) =>
    longitudeAt(name, clockAt(birthDate, hour, birthTz))
  const between = (body: SlowBody, target: string, aspect: string, date: string): Span | null => {
    if (timed) return null
    const [from, to] = [0, 24]
      .map((hour) => {
        const longitude = atBirthDay(target, hour)
        const near = crossings(body, longitude, aspect).filter((d) => dayGap(d, date) <= 40)
        return (
          near.sort((a, z) => dayGap(a, date) - dayGap(z, date))[0] ??
          closest(body, longitude, aspect, date)
        )
      })
      .sort()
    return from === to ? null : { from, to }
  }

  const named = new Set(points.map((p) => p.name))
  const slow = c.astro.transits
    .flatMap((t): SlowMeeting[] => {
      const body = SLOW_BODIES.find((x) => x === t.body)
      if (!body || !named.has(t.target)) return []
      // The two slowest stand at a kind angle to something for years.
      if ((body === 'Neptune' || body === 'Pluto') && !HARD.has(t.aspect)) return []
      const exact = t.events.filter(
        (e) => e.kind === 'exact' && e.date >= span.from && e.date <= span.to
      )
      return exact.map((e, k) => ({
        date: e.date,
        body,
        aspect: t.aspect,
        target: t.target,
        weight: transitWeight(body, t.target, t.aspect),
        nth: k + 1,
        of: exact.length,
        between: between(body, t.target, t.aspect, e.date),
      }))
    })
    .sort((a, z) => a.date.localeCompare(z.date))

  const around = SLOW_BODIES.flatMap((body) =>
    points.flatMap(({ name, longitude }) =>
      [...new Set(STEPS.map(([, aspect]) => aspect))].flatMap((aspect) =>
        crossings(body, longitude, aspect).map((date) => ({
          date,
          body,
          aspect,
          target: name,
          weight: transitWeight(body, name, aspect),
        }))
      )
    )
  ).sort((a, z) => a.date.localeCompare(z.date))

  const house = (sign: number) =>
    timed && c.asc !== null ? ((sign - signIndex(c.asc) + 12) % 12) + 1 : null
  /** A day belongs to the sign in which it ends: a change is written on the day it happens. */
  const signSpans = (body: string, within: Span): SignSpan[] => {
    const path = paths.get(body as SlowBody)
    const out: SignSpan[] = []
    days.slice(0, -1).forEach((d, k) => {
      if (d < within.from || d > within.to) return
      const sign = signIndex(path ? path[k + 1] : longitudeAt(body, midnights[k + 1]))
      const last = out[out.length - 1]
      if (last && last.sign === sign) last.to = d
      else out.push({ sign, house: house(sign), from: d, to: d })
    })
    return out
  }
  const wide = { from: `${year - 1}-11-15`, to: `${year + 1}-01-31` }

  return {
    points,
    slow,
    around,
    // The Sun comes back to its own place on the birthday: the sheet does not say when that is.
    fast: exactFastContacts({
      points,
      ascLongitude: timed ? c.asc : null,
      timeZone: c.tz,
      firstDate: span.from,
      lastDate: span.to,
    }).filter((x) => x.body !== 'Moon' && !(x.body === 'Sun' && x.target === 'Sun')),
    signs: {
      Jupiter: signSpans('Jupiter', years),
      Saturn: signSpans('Saturn', years),
      ...Object.fromEntries(
        (['Sun', 'Mercury', 'Venus', 'Mars'] as const).map((x) => [x, signSpans(x, wide)])
      ),
    },
    houseOf: (name) =>
      name === 'Ascendant' || name === 'MC' ? null : house(signIndex(longitudeOf(name))),
    signsOfBirthDay: (name) => [signIndex(atBirthDay(name, 0)), signIndex(atBirthDay(name, 24))],
  }
}

/** The stays of a planet in the parts of the chart that reach into the year. Empty without a rising sign. */
export const staysOf = (sky: Sky, body: string, year: Span): Array<SignSpan & { house: number }> =>
  (sky.signs[body] ?? []).filter(
    (s): s is SignSpan & { house: number } => s.house !== null && !!overlap(s, year)
  )

export interface SkyWords {
  /** "Saturn at a hard angle to your Sun (...) = duties, limits, patience, and it takes effort" */
  contact: (x: Contact, meaning?: boolean) => string
  /** " (second of 3 times this year)" */
  turnOf: (x: SlowMeeting) => string
  /** " (without a birth time: between ... and ...)" */
  spread: (x: SlowMeeting) => string
  /** When the same meeting was exact in the year before and comes back in the year after. */
  before: (x: Contact) => string
  /** A day outside the year of the report: only its month when the birth time is missing. */
  far: (date: string) => string
}

/** One slow meeting is one story when its dates lie closer than this. */
const SAME_STORY = 330

/** Without a rising sign either the birth time is missing, or only the birth place. */
export const missingOf = (c: ReportContext): Bi =>
  c.facts.meta.birthTime ? b('birth place', '태어난 곳') : b('birth time', '태어난 시간')

export function skyWords(sky: Sky, c: ReportContext, timed: boolean, pen: Pen): SkyWords {
  const { t, l, short, about } = pen
  const missing = missingOf(c)
  const side = (aspect: string) => {
    if (aspect === 'square' || aspect === 'opposition')
      return l(', and it takes effort', ', 힘이 듦')
    return aspect === 'conjunction' ? '' : l(', and it comes easily', ', 수월함')
  }
  const far = (d: string) => (timed ? short(d) : about(d))
  return {
    far,
    contact: ({ body, aspect, target, more = [] }, meaning = true) => {
      // Only a reason for a good day comes here with the Sun and its own place: the angle would tell the birthday.
      if (body === 'Sun' && target === 'Sun')
        return l(
          'the Sun at a helpful angle = attention on you',
          '태양이 좋은 각도 = 나에게 눈길이 가는 일'
        )
      const to = [target, ...more].map((x) => t(NATAL[x])).join(l(' and ', '과 '))
      const means = meaning ? ` = ${t(STANDS_FOR[body])}${side(aspect)}` : ''
      return l(
        `${PLANET[body].en} ${ANGLE[aspect].en} ${to}${means}`,
        `${josa(PLANET[body].ko, '이')} ${josa(to, '과')} ${ANGLE[aspect].ko}${means}`
      )
    },
    turnOf: ({ nth, of }) =>
      of > 1
        ? l(
            ` (${['first', 'second', 'third'][nth - 1] ?? `${nth}th`} of ${of} times this year)`,
            ` (올해 ${of}번 중 ${nth}번째)`
          )
        : '',
    spread: ({ between }) =>
      between
        ? l(
            ` (without a ${missing.en}: between ${short(between.from)} and ${short(between.to)})`,
            ` (${josa(missing.ko, '을')} 몰라 ${short(between.from)}~${short(between.to)} 사이)`
          )
        : '',
    before: ({ body, aspect, target }) => {
      const same = sky.around.filter(
        (x) => x.body === body && x.aspect === aspect && x.target === target
      )
      const now = same.filter((x) => x.date >= c.span.from && x.date <= c.span.to)
      if (!now.length) return ''
      const first = now[0].date
      const last = now[now.length - 1].date
      const old = same.filter((x) => x.date < c.span.from && dayGap(x.date, first) < SAME_STORY)
      const next = same.filter((x) => x.date > c.span.to && dayGap(x.date, last) < SAME_STORY)
      const list = (xs: readonly Meeting[]) =>
        [...new Set(xs.map((x) => far(x.date)))].join(l(' and ', ', '))
      return row(
        [
          old.length ? l(`; it was exact before on ${list(old)}`, `; 그 전에는 ${list(old)}`) : '',
          next.length
            ? l(`; it comes back on ${list(next)}`, `; 다음은 ${list(next)}`)
            : old.length
              ? l(`; ${c.year} is the last time`, `; ${c.year}년이 마지막`)
              : '',
        ],
        ''
      )
    },
  }
}

/** "your part for home and family" */
export const partWords = (house: number, { t, l }: Pen): string =>
  l(`your part for ${t(PART[house])}`, `${t(PART[house])} 자리`)
