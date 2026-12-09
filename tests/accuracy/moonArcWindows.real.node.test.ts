/**
 * F2: time-unknown `~Moon` range windows — every printed date is an astronomical event on
 * that civil day, and no window in the 12 months is missing.
 *
 * Rows (destiny case C; compat pair P2 side A): `Body(t) [asp] ~Moon: in range now · enters
 * range <d> · leaves range <d> · noon exact <d>[ R]`. "In range" = one of the body's aspect
 * points falls inside the birth-day Moon arc (local 00:00 → 23:59 in the birth zone); "noon
 * exact" = an exact aspect to the Moon's noon value (the time-unknown chart anchor).
 *
 * Independent source: the arc comes from fresh swe_calc_ut at local 00:00 / 23:59 / 12:00
 * (not the printed, minute-rounded endpoints); a 6 h grid with bisection finds every range
 * transition, and tests/accuracy/lib/scan.ts finds the noon exacts. Civil days from Intl in
 * the row clock (destiny: the birth zone in the # Today header; compat: the viewer clock).
 *
 * @vitest-environment node
 */
import { describe, it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const gates = await import('./lib/gates')
const sky = await import('./lib/sky')
const scan = await import('./lib/scan')
const { CASES } = await import('./lib/cases')
const { parseDestiny, parseCompat } = await import('./lib/parseLeanPlus')
type MoonArcRow = import('./lib/parseLeanPlus').MoonArcRow

const SLOW_PRINTED = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'Node']
const ASPECTS = Object.entries(scan.ASPECT_ANGLE)
const HOUR = 3_600_000

async function nodeBody(): Promise<string> {
  const { getPlanetList } = await import('@/lib/astrology/foundation/shared')
  return Object.keys(getPlanetList()).find((k) => k.endsWith('Node')) ?? 'True Node'
}

interface Arc {
  start: number
  end: number
  noon: number
}

const mod360 = (x: number) => ((x % 360) + 360) % 360

function arcOf(date: string, timeZone: string): Arc {
  const at = (hm: string) => sky.lonAt('Moon', sky.wallToMs(date, hm, timeZone))
  return { start: at('00:00'), end: at('23:59'), noon: at('12:00') }
}

/** Is a transit longitude at `angle` from some point of the arc? */
function inRange(lon: number, angle: number, arc: Arc): boolean {
  const span = mod360(arc.end - arc.start)
  const offsets = angle === 0 || angle === 180 ? [angle] : [angle, -angle]
  return offsets.some((o) => mod360(lon + o - arc.start) <= span)
}

interface Expected {
  inAtStart: boolean
  transitions: Array<{ kind: 'enter' | 'leave'; ms: number }>
  noonExacts: Array<{ ms: number; retro: boolean }>
}

function expectedFor(body: string, angle: number, arc: Arc, from: number, to: number): Expected {
  const f = (ms: number) => inRange(sky.lonAt(body, ms), angle, arc)
  const transitions: Expected['transitions'] = []
  let t0 = from
  let v0 = f(t0)
  while (t0 < to) {
    const t1 = Math.min(t0 + 6 * HOUR, to)
    const v1 = f(t1)
    if (v1 !== v0) {
      let lo = t0
      let hi = t1
      while (hi - lo > 1000) {
        const mid = (lo + hi) / 2
        if (f(mid) === v0) lo = mid
        else hi = mid
      }
      transitions.push({ kind: v1 ? 'enter' : 'leave', ms: (lo + hi) / 2 })
    }
    t0 = t1
    v0 = v1
  }
  const noonExacts = scan
    .exactInstants(body, arc.noon, angle, from, to, 6 * HOUR)
    .map((ms) => ({ ms, retro: sky.bodyAt(body, ms).speed < 0 }))
  return { inAtStart: f(from), transitions, noonExacts }
}

/** The civil day of an instant, or either neighbour when it sits on a local midnight. */
function daysOf(ms: number, tz: string): string[] {
  return [
    ...new Set([
      sky.ymdIn(ms, tz),
      sky.ymdIn(ms - scan.MIDNIGHT_SLACK_MS, tz),
      sky.ymdIn(ms + scan.MIDNIGHT_SLACK_MS, tz),
    ]),
  ]
}

async function checkWindows(
  rows: MoonArcRow[],
  birthDate: string,
  birthTz: string,
  clockTz: string,
  today: string
): Promise<string[]> {
  const node = await nodeBody()
  const arc = arcOf(birthDate, birthTz)
  const [from] = scan.civilDay(today, clockTz)
  const [to] = scan.civilDay(sky.addDaysYmd(today, 365), clockTz)
  const issues: string[] = []
  const seen = new Set<string>()
  for (const printed of SLOW_PRINTED) {
    const body = scan.transitBody(printed, node)
    for (const [aspect, angle] of ASPECTS) {
      const want = expectedFor(body, angle, arc, from, to)
      const row = rows.find((r) => r.body === printed && r.aspect === aspect)
      const key = `${printed} [${aspect}]`
      if (row) seen.add(row.raw)
      const due = want.inAtStart || want.transitions.length > 0 || want.noonExacts.length > 0
      if (!row) {
        if (due) issues.push(`${key}: missing row (want ${JSON.stringify(want)})`)
        continue
      }
      if (!due) {
        issues.push(`${key}: printed but never in range <- ${row.raw}`)
        continue
      }
      if (row.inAtStart !== want.inAtStart)
        issues.push(`${key}: in range now ${row.inAtStart}, want ${want.inAtStart} <- ${row.raw}`)
      const tr = row.events.filter((e) => e.kind !== 'noonExact')
      if (tr.length !== want.transitions.length)
        issues.push(
          `${key}: ${tr.length} enter/leave, want ${want.transitions.length} <- ${row.raw}`
        )
      want.transitions.forEach((w, i) => {
        const p = tr[i]
        if (!p) return
        if (p.kind !== w.kind || !daysOf(w.ms, clockTz).includes(p.ymd))
          issues.push(
            `${key}: ${p.kind} ${p.ymd}, want ${w.kind} ${sky.ymdIn(w.ms, clockTz)} <- ${row.raw}`
          )
      })
      const nx = row.events.filter((e) => e.kind === 'noonExact')
      if (nx.length !== want.noonExacts.length)
        issues.push(
          `${key}: ${nx.length} noon exacts, want ${want.noonExacts.length} <- ${row.raw}`
        )
      want.noonExacts.forEach((w, i) => {
        const p = nx[i]
        if (!p) return
        if (!daysOf(w.ms, clockTz).includes(p.ymd) || p.retro !== w.retro)
          issues.push(
            `${key}: noon exact ${p.ymd}${p.retro ? ' R' : ''}, want ${sky.ymdIn(w.ms, clockTz)}${w.retro ? ' R' : ''} <- ${row.raw}`
          )
      })
    }
  }
  for (const r of rows) if (!seen.has(r.raw)) issues.push(`unexpected row <- ${r.raw}`)
  return issues
}

const runD = gates.LEAN_PLUS_DESTINY ? describeRealEphemeris : describe.skip
const runC = gates.LEAN_PLUS_COMPAT ? describeRealEphemeris : describe.skip

runD('F2 destiny: ~Moon range windows (case C, time unknown)', () => {
  it('every row and date matches the ephemeris; nothing missing; dates in the # Today clock', async () => {
    const { buildCaseContext } = await import('./lib/contexts')
    const id = 'C_seoul_time_unknown'
    const ctx = await buildCaseContext(id)
    const d = parseDestiny(ctx.stableContext, ctx.dailyContext)
    const body = CASES.destiny[id].body
    expect(d.moonArc.length, 'C has ~Moon window rows').toBeGreaterThan(0)
    expect(d.clockTz).toBe(body.timezone)
    expect(
      await checkWindows(d.moonArc, body.birthDate, body.timezone, d.clockTz!, d.today!)
    ).toEqual([])
  })

  it('time-known cases print no ~Moon window rows', async () => {
    const { buildCaseContext } = await import('./lib/contexts')
    for (const id of ['A_seoul_known', 'D_seoul_late_zi']) {
      const ctx = await buildCaseContext(id)
      expect(parseDestiny(ctx.stableContext, ctx.dailyContext).moonArc, id).toEqual([])
      expect(ctx.dailyContext, id).not.toContain('~Moon')
    }
  })
})

runC('F2 compat: ~Moon range windows (pair P2, side A time unknown)', () => {
  it('side A rows match the ephemeris in the viewer clock; side B (time known) has none', async () => {
    const { buildPairContext } = await import('./lib/contexts')
    const pair = await buildPairContext('P2')
    const c = parseCompat(pair.cachedUserContext)
    const [a] = CASES.compat.P2.persons
    expect(a.timeUnknown).toBe(true)
    expect(c.moonArc.A.length, 'A has ~Moon window rows').toBeGreaterThan(0)
    expect(c.moonArc.B).toEqual([])
    expect(c.clockTz).toBe(pair.viewerTz)
    expect(await checkWindows(c.moonArc.A, a.date, a.timeZone, c.clockTz!, c.today!)).toEqual([])
  })
})
