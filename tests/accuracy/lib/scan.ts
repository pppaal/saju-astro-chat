/**
 * Independent transit scans for A3 (exact dates), A4 (stations) and the leaves-orb exits.
 *
 * Everything here samples fresh Swiss Ephemeris positions (tests/accuracy/lib/sky.ts) on
 * a fixed grid and bisects sign changes with fresh calls; civil days come from Intl. It
 * shares no code with the engine's sky scan (src/lib/destiny/skyScan.ts) or its window
 * scanner, so an engine value that agrees with it is checked, not echoed.
 */
import * as sky from './sky'

export const MIN_MS = 60_000
const HOUR_MS = 3_600_000
/** A sign change this close to a civil midnight may fall on either day at minute precision. */
export const MIDNIGHT_SLACK_MS = 2 * MIN_MS

export const ASPECT_ANGLE: Record<string, number> = {
  conjunction: 0,
  sextile: 60,
  square: 90,
  trine: 120,
  opposition: 180,
}

/** Engine body for a printed transit name ('Node' → the engine's node). */
export const transitBody = (printed: string, nodeBody: string): string =>
  printed === 'Node' ? nodeBody : printed

/** The aspect points of a natal longitude for an aspect (one for 0°/180°, two otherwise). */
export function aspectPoints(natalLon: number, angle: number): number[] {
  const a = (((natalLon + angle) % 360) + 360) % 360
  const b = (((natalLon - angle) % 360) + 360) % 360
  return angle === 0 || angle === 180 ? [a] : [a, b]
}

/** [start, end) of a civil day in a zone (Intl-resolved local midnights). */
export function civilDay(ymd: string, timeZone: string): [number, number] {
  return [
    sky.wallToMs(ymd, '00:00', timeZone),
    sky.wallToMs(sky.addDaysYmd(ymd, 1), '00:00', timeZone),
  ]
}

/** Bisect a sign change of f between lo and hi to ~1 s. */
function bisect(f: (ms: number) => number, lo: number, hi: number): number {
  const sLo = f(lo) >= 0
  for (let i = 0; i < 40 && hi - lo > 1000; i++) {
    const mid = (lo + hi) / 2
    if (f(mid) >= 0 === sLo) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/**
 * Instants in [fromMs, toMs) where `body` is exactly at `angle` from `natalLon`
 * (zero crossings of the signed arc to each aspect point), sampled every `stepMs`.
 */
export function exactInstants(
  body: string,
  natalLon: number,
  angle: number,
  fromMs: number,
  toMs: number,
  stepMs: number
): number[] {
  const out: number[] = []
  for (const p of aspectPoints(natalLon, angle)) {
    const f = (ms: number) => sky.signedArc(sky.lonAt(body, ms), p)
    let t0 = fromMs
    let f0 = f(t0)
    while (t0 < toMs) {
      const t1 = Math.min(t0 + stepMs, toMs)
      const f1 = f(t1)
      if (f0 >= 0 !== f1 >= 0 && Math.abs(f0) < 90 && Math.abs(f1) < 90) out.push(bisect(f, t0, t1))
      t0 = t1
      f0 = f1
    }
  }
  return out.sort((a, b) => a - b)
}

/** A body's longitude sampled once on a grid, reused for many aspect points. */
export interface LonSeries {
  body: string
  t: number[]
  lon: number[]
}

export function lonSeries(body: string, fromMs: number, toMs: number, stepMs: number): LonSeries {
  const t: number[] = []
  const lon: number[] = []
  for (let ms = fromMs; ms <= toMs; ms += stepMs) {
    t.push(ms)
    lon.push(sky.lonAt(body, ms))
  }
  return { body, t, lon }
}

/** Zero crossings of the signed arc to `point` on a sampled series, bisected with fresh calls. */
export function crossingsInSeries(s: LonSeries, point: number): number[] {
  const out: number[] = []
  const f = (ms: number) => sky.signedArc(sky.lonAt(s.body, ms), point)
  for (let i = 0; i + 1 < s.t.length; i++) {
    const a = sky.signedArc(s.lon[i], point)
    const b = sky.signedArc(s.lon[i + 1], point)
    if (a >= 0 !== b >= 0 && Math.abs(a) < 90 && Math.abs(b) < 90)
      out.push(bisect(f, s.t[i], s.t[i + 1]))
  }
  return out
}

/** Does the exact happen inside the printed civil day (± MIDNIGHT_SLACK_MS)? */
export function exactInDay(
  body: string,
  natalLon: number,
  angle: number,
  ymd: string,
  timeZone: string
): boolean {
  const [s, e] = civilDay(ymd, timeZone)
  return (
    exactInstants(body, natalLon, angle, s - MIDNIGHT_SLACK_MS, e + MIDNIGHT_SLACK_MS, 10 * MIN_MS)
      .length > 0
  )
}

/** Speed sign changes (stations) of a body in [fromMs, toMs). */
export function stationInstants(
  body: string,
  fromMs: number,
  toMs: number,
  stepMs: number
): Array<{ ms: number; kind: 'R' | 'D' }> {
  const f = (ms: number) => sky.bodyAt(body, ms).speed
  const out: Array<{ ms: number; kind: 'R' | 'D' }> = []
  let t0 = fromMs
  let f0 = f(t0)
  while (t0 < toMs) {
    const t1 = Math.min(t0 + stepMs, toMs)
    const f1 = f(t1)
    if (f0 >= 0 !== f1 >= 0) out.push({ ms: bisect(f, t0, t1), kind: f1 < 0 ? 'R' : 'D' })
    t0 = t1
    f0 = f1
  }
  return out
}

/** Does the body's speed change sign (in the printed direction) inside the printed civil day? */
export function stationInDay(
  body: string,
  ymd: string,
  timeZone: string,
  kind?: 'R' | 'D'
): boolean {
  const [s, e] = civilDay(ymd, timeZone)
  const hits = stationInstants(body, s - MIDNIGHT_SLACK_MS, e + MIDNIGHT_SLACK_MS, HOUR_MS)
  return hits.some((h) => !kind || h.kind === kind)
}

/** Smallest orb (deg) of a body to a natal point for an aspect at an instant. */
export function orbAt(body: string, natalLon: number, angle: number, ms: number): number {
  const lon = sky.lonAt(body, ms)
  return Math.min(...aspectPoints(natalLon, angle).map((p) => Math.abs(sky.signedArc(lon, p))))
}

/** Does the orb cross `limit` outward (≤ limit → > limit) inside the printed civil day? */
export function exitsOrbInDay(
  body: string,
  natalLon: number,
  angle: number,
  ymd: string,
  timeZone: string,
  limit = 3
): boolean {
  const [s, e] = civilDay(ymd, timeZone)
  let prev = orbAt(body, natalLon, angle, s - MIDNIGHT_SLACK_MS)
  for (let t = s - MIDNIGHT_SLACK_MS + 10 * MIN_MS; t <= e + MIDNIGHT_SLACK_MS; t += 10 * MIN_MS) {
    const cur = orbAt(body, natalLon, angle, t)
    if (prev <= limit && cur > limit) return true
    prev = cur
  }
  return false
}

/** Civil dates an instant may print as: its own, plus the neighbour when it sits on midnight. */
export function acceptableDays(ms: number, timeZone: string): string[] {
  const d = sky.ymdIn(ms, timeZone)
  const out = [d]
  const before = sky.ymdIn(ms - MIDNIGHT_SLACK_MS, timeZone)
  const after = sky.ymdIn(ms + MIDNIGHT_SLACK_MS, timeZone)
  if (before !== d) out.push(before)
  if (after !== d) out.push(after)
  return out
}

/** The instant a body (moving forward, e.g. the Sun) returns to `lon` near `nearMs`. */
export const returnInstant = (body: string, lon: number, nearMs: number): number =>
  sky.crossingMs(body, lon, nearMs, 3)

/** Secondary progression: the body at birth + (elapsed days / 365.2422) days. */
export function progressedLon(body: string, birthMs: number, targetMs: number): number {
  return sky.lonAt(body, birthMs + (targetMs - birthMs) / 365.2422)
}
