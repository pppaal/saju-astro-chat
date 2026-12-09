/**
 * A3 + A4: every printed transit date is an astronomical event on that civil day, and no
 * event in the window is missing (lean-plus PLAN section 7).
 *
 * Rows checked (destiny cases A, B3, C, D; compat pairs P1, P2 per person):
 *  - in-orb rows `Body(t) [asp] Target 0.4° … exact <d> · station <d> … · leaves orb <d>`:
 *    today's orb at the counselor's sky instant (local noon of the viewer day), each exact
 *    is a zero crossing of the arc to the aspect point inside the printed civil day, each
 *    station a speed sign change, `leaves orb` the day the orb grows past 3°;
 *  - fast exacts (14 days, Sun/Mercury/Venus/Mars) and slow exacts (12 months, Jupiter..
 *    Pluto + Node): each date a zero crossing in that civil day, ` R` iff the body is
 *    retrograde at the crossing;
 *  - the stations line: each item a speed sign change in the printed direction.
 * Completeness: an independent grid scan (10 min for fast bodies, 6 h for slow bodies and
 * stations) with bisection finds every crossing and station in the window; each must be
 * printed once, either in an in-orb row or in a list (dedup R8). An exact that passed
 * earlier today is carried by its in-orb row without a date (the engine's rule). D1: every slow in-orb
 * contact of today (orb ≤ 3°) has a row, whatever the 10-row cap does to fast rows.
 *
 * Independent source: fresh swe_calc_ut on a fixed grid (tests/accuracy/lib/scan.ts),
 * civil days from Intl. The natal targets come from tests/accuracy/lib/natal.ts with the
 * PLAN R6 masks; targets marked `~` use the noon value (time unknown), as the legend says.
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
const { CASES, DESTINY_IDS, COMPAT_IDS } = await import('./lib/cases')
const { natalRef, destinySpec, compatSpec } = await import('./lib/natal')
const { parseDestiny, parseCompat, duplicates, exactKeys } = await import('./lib/parseLeanPlus')
type TransitItem = import('./lib/parseLeanPlus').TransitItem
type StationItem = import('./lib/parseLeanPlus').StationItem
type NatalRef = import('./lib/natal').NatalRef

const FAST = ['Sun', 'Mercury', 'Venus', 'Mars']
const SLOW_PRINTED = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'Node']
const STATION_BODIES = [
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
]
const MIN = scan.MIN_MS
const HOUR = 60 * MIN

/** The engine's node body ('True Node' or 'Mean Node' — a configuration, not a calculation). */
async function nodeBody(): Promise<string> {
  const { getPlanetList } = await import('@/lib/astrology/foundation/shared')
  return Object.keys(getPlanetList()).find((k) => k.endsWith('Node')) ?? 'True Node'
}

interface Problems {
  list: string[]
  add(msg: string): void
}
const problems = (): Problems => {
  const list: string[] = []
  return { list, add: (m) => list.push(m) }
}

/** Soundness of every printed transit item against a fresh ephemeris. */
function checkItems(
  items: TransitItem[],
  natal: NatalRef,
  tz: string,
  today: string,
  node: string,
  p: Problems
) {
  const noonMs = sky.wallToMs(today, '12:00', tz)
  for (const it of items) {
    const body = scan.transitBody(it.body, node)
    const angle = scan.ASPECT_ANGLE[it.aspect]
    const t = natal.all.get(it.target)
    const tag = `${it.raw}`
    if (!t) {
      p.add(`unknown target: ${tag}`)
      continue
    }
    if (!natal.targets.some((x) => x.printed === it.target)) p.add(`masked target printed: ${tag}`)
    if (t.varies !== it.targetVaries)
      p.add(`~ flag ${it.targetVaries} but varies=${t.varies}: ${tag}`)
    if (it.kind === 'inorb' && it.orb !== undefined) {
      const orb = scan.orbAt(body, t.lon, angle, noonMs)
      if (Math.abs(orb - it.orb) > 0.06)
        p.add(`orb today ${orb.toFixed(3)} vs printed ${it.orb}: ${tag}`)
      if (it.orb > 3.05) p.add(`orb over 3°: ${tag}`)
    }
    for (const e of it.exacts) {
      const [s, end] = scan.civilDay(e.ymd, tz)
      const hits = scan.exactInstants(
        body,
        t.lon,
        angle,
        s - scan.MIDNIGHT_SLACK_MS,
        end + scan.MIDNIGHT_SLACK_MS,
        10 * MIN
      )
      if (!hits.length) {
        p.add(`no exact on ${e.ymd}: ${tag}`)
        continue
      }
      if (it.kind !== 'inorb' && it.body !== 'Node') {
        const retro = hits.some((ms) => sky.bodyAt(body, ms).speed < 0)
        const direct = hits.some((ms) => sky.bodyAt(body, ms).speed >= 0)
        if (e.retro ? !retro : !direct) p.add(`R flag ${e.retro} wrong on ${e.ymd}: ${tag}`)
      }
      if (it.body === 'Node' && e.retro) p.add(`Node printed R: ${tag}`)
    }
    for (const d of it.stations) {
      if (!scan.stationInDay(body, d, tz)) p.add(`no station on ${d}: ${tag}`)
    }
    if (it.leavesOrb && !scan.exitsOrbInDay(body, t.lon, angle, it.leavesOrb, tz)) {
      p.add(`orb does not pass 3° on ${it.leavesOrb}: ${tag}`)
    }
  }
}

function checkStations(stations: StationItem[], tz: string, today: string, p: Problems) {
  for (const s of stations) {
    if (!scan.stationInDay(s.body, s.ymd, tz, s.kind))
      p.add(`no ${s.kind} station of ${s.body} on ${s.ymd}`)
  }
  // completeness: every station in [today, today + 365) is printed
  const from = sky.wallToMs(today, '00:00', tz)
  const to = sky.wallToMs(sky.addDaysYmd(today, 365), '00:00', tz)
  const printed = new Set(stations.map((s) => `${s.body}|${s.kind}|${s.ymd}`))
  for (const body of STATION_BODIES) {
    for (const h of scan.stationInstants(body, from, to, 6 * HOUR)) {
      if (h.ms - from < scan.MIDNIGHT_SLACK_MS || to - h.ms < scan.MIDNIGHT_SLACK_MS) continue
      const ok = scan.acceptableDays(h.ms, tz).some((d) => printed.has(`${body}|${h.kind}|${d}`))
      if (!ok)
        p.add(
          `missing station ${body} ${h.kind} ${sky.ymdIn(h.ms, tz)} (${new Date(h.ms).toISOString()})`
        )
    }
  }
}

/**
 * Completeness of exact lists: every crossing of `bodies` to every target in
 * [today, today + days) must be printed (in an in-orb row or a list), once.
 */
function checkCompleteness(
  printed: TransitItem[],
  natal: NatalRef,
  bodies: string[],
  node: string,
  tz: string,
  today: string,
  days: number,
  stepMs: number,
  p: Problems
): number {
  const keys = new Set(exactKeys(printed))
  const from = sky.wallToMs(today, '00:00', tz)
  const to = sky.wallToMs(sky.addDaysYmd(today, days), '00:00', tz)
  // An exact that already passed earlier today (before the counselor's sky instant, local
  // noon) is carried by its in-orb row (`0.1° separating`) and not dated again
  // (counselorTiming.printedExactKeys). Only that case is excused.
  const noonMs = sky.wallToMs(today, '12:00', tz)
  const inOrbPairs = new Set(
    printed.filter((i) => i.kind === 'inorb').map((i) => `${i.body}|${i.aspect}|${i.target}`)
  )
  let found = 0
  for (const printedBody of bodies) {
    const body = scan.transitBody(printedBody, node)
    const series = scan.lonSeries(body, from, to, stepMs)
    for (const t of natal.targets) {
      for (const [aspect, angle] of Object.entries(scan.ASPECT_ANGLE)) {
        for (const point of scan.aspectPoints(t.lon, angle)) {
          for (const ms of scan.crossingsInSeries(series, point)) {
            if (ms < from + scan.MIDNIGHT_SLACK_MS || ms >= to - scan.MIDNIGHT_SLACK_MS) continue
            found++
            const pastToday = ms < noonMs && inOrbPairs.has(`${printedBody}|${aspect}|${t.printed}`)
            const ok =
              pastToday ||
              scan
                .acceptableDays(ms, tz)
                .some((d) => keys.has(`${printedBody}|${aspect}|${t.printed}|${d}`))
            if (!ok)
              p.add(
                `missing exact ${printedBody} ${aspect} ${t.printed} ${sky.ymdIn(ms, tz)} (${new Date(ms).toISOString()})`
              )
          }
        }
      }
    }
  }
  return found
}

/** D1: every slow-body contact within orb today (local noon) has an in-orb row. */
function checkSlowInOrbRows(
  rows: TransitItem[],
  natal: NatalRef,
  node: string,
  tz: string,
  today: string,
  p: Problems
) {
  const noonMs = sky.wallToMs(today, '12:00', tz)
  const have = new Set(rows.map((r) => `${r.body}|${r.aspect}|${r.target}`))
  for (const printedBody of SLOW_PRINTED) {
    const body = scan.transitBody(printedBody, node)
    for (const t of natal.targets) {
      for (const [aspect, angle] of Object.entries(scan.ASPECT_ANGLE)) {
        const orb = scan.orbAt(body, t.lon, angle, noonMs)
        // 0.1° margin: the row rule is orb ≤ 3.0 at the engine's own sky sample
        if (orb <= 2.9 && !have.has(`${printedBody}|${aspect}|${t.printed}`))
          p.add(`slow in-orb row missing: ${printedBody} ${aspect} ${t.printed} ${orb.toFixed(2)}°`)
      }
    }
  }
}

const describeIf = (gate: boolean) => (gate ? describeRealEphemeris : describe.skip)

describeIf(gates.LEAN_PLUS_DESTINY && gates.SKY_SCAN)(
  'A3/A4 destiny: exact, station and orb-exit dates',
  () => {
    for (const id of DESTINY_IDS) {
      describe(id, () => {
        const load = async () => {
          const { buildCaseContext } = await import('./lib/contexts')
          const ctx = await buildCaseContext(id)
          const d = parseDestiny(ctx.stableContext, ctx.dailyContext)
          const natal = await natalRef(destinySpec(id))
          const tz = CASES.destiny[id].body.timezone
          return { d, natal, tz, today: d.today!, node: await nodeBody() }
        }

        it('one clock: the header names the birth zone and the viewer day', async () => {
          const { d, tz } = await load()
          expect(d.clockTz).toBe(tz)
          expect(d.today).toBe(
            sky.ymdIn(Date.parse(CASES.pinnedNow), CASES.destiny[id].body.userTimezone)
          )
        })

        it('every printed exact / station / leaves-orb date is that event on that civil day', async () => {
          const { d, natal, tz, today, node } = await load()
          expect(d.transits.length, 'in-orb rows').toBeGreaterThan(0)
          expect(d.fastExacts.length, 'fast exacts').toBeGreaterThan(0)
          expect(d.slowExacts.length, 'slow exacts').toBeGreaterThan(0)
          const p = problems()
          checkItems([...d.transits, ...d.fastExacts, ...d.slowExacts], natal, tz, today, node, p)
          expect(p.list).toEqual([])
        })

        it('the stations line: every station printed once on its civil day, none missing', async () => {
          const { d, tz, today } = await load()
          expect(d.stationLines).toBe(1)
          const p = problems()
          checkStations(d.stations, tz, today, p)
          expect(p.list).toEqual([])
          expect(duplicates(d.stations.map((s) => `${s.body}|${s.kind}|${s.ymd}`))).toEqual([])
        })

        it('fast exacts are complete for 14 days and slow exacts for 12 months (dedup-aware)', async () => {
          const { d, natal, tz, today, node } = await load()
          const p = problems()
          const all = [...d.transits, ...d.fastExacts, ...d.slowExacts]
          const nFast = checkCompleteness(all, natal, FAST, node, tz, today, 14, 10 * MIN, p)
          const nSlow = checkCompleteness(
            all,
            natal,
            SLOW_PRINTED,
            node,
            tz,
            today,
            365,
            6 * HOUR,
            p
          )
          expect(p.list).toEqual([])
          expect(nFast + nSlow).toBeGreaterThan(5)
          // R8: an exact is printed once (in-orb row or list, never both)
          expect(duplicates(exactKeys(all))).toEqual([])
        })

        it('D1: every slow in-orb contact has a row (the 10-row cap binds only fast rows)', async () => {
          const { d, natal, tz, today, node } = await load()
          const p = problems()
          checkSlowInOrbRows(d.transits, natal, node, tz, today, p)
          expect(p.list).toEqual([])
          const fast = d.transits.filter((t) => !SLOW_PRINTED.includes(t.body))
          expect(fast.length).toBeLessThanOrEqual(10)
        })
      })
    }
  }
)

describeIf(gates.LEAN_PLUS_DESTINY && gates.SKY_SCAN)(
  'A3/A4 self-test: the checks are not vacuous',
  () => {
    it('a shifted exact, a dropped exact, a flipped R flag and a shifted station are all caught (case A)', async () => {
      const { buildCaseContext } = await import('./lib/contexts')
      const ctx = await buildCaseContext('A_seoul_known')
      const d = parseDestiny(ctx.stableContext, ctx.dailyContext)
      const natal = await natalRef(destinySpec('A_seoul_known'))
      const tz = CASES.destiny.A_seoul_known.body.timezone
      const node = await nodeBody()
      const clone = (xs: TransitItem[]) =>
        xs.map((x) => ({ ...x, exacts: x.exacts.map((e) => ({ ...e })) }))

      // shifted date (+2 days) on a slow exact
      const shifted = clone(d.slowExacts)
      shifted[0].exacts[0].ymd = sky.addDaysYmd(shifted[0].exacts[0].ymd, 2)
      const p1 = problems()
      checkItems(shifted, natal, tz, d.today!, node, p1)
      expect(p1.list.some((m) => m.startsWith('no exact on'))).toBe(true)

      // flipped R flag on a slow exact that is not the Node
      const flipped = clone(d.slowExacts)
      const target = flipped.find((x) => x.body !== 'Node')!
      target.exacts[0].retro = !target.exacts[0].retro
      const p2 = problems()
      checkItems(flipped, natal, tz, d.today!, node, p2)
      expect(p2.list.some((m) => m.startsWith('R flag'))).toBe(true)

      // dropped exact: completeness reports it
      const all = [...d.transits, ...d.fastExacts, ...clone(d.slowExacts).slice(1)]
      const p3 = problems()
      checkCompleteness(all, natal, SLOW_PRINTED, node, tz, d.today!, 365, 6 * HOUR, p3)
      expect(p3.list.some((m) => m.startsWith(`missing exact ${d.slowExacts[0].body}`))).toBe(true)

      // shifted station (+1 day): soundness and completeness both report it
      const st = d.stations.map((s, i) => (i === 0 ? { ...s, ymd: sky.addDaysYmd(s.ymd, 1) } : s))
      const p4 = problems()
      checkStations(st, tz, d.today!, p4)
      expect(p4.list.some((m) => m.startsWith('no ') && m.includes(d.stations[0].body))).toBe(true)
      expect(p4.list.some((m) => m.startsWith(`missing station ${d.stations[0].body}`))).toBe(true)
    })
  }
)

describeIf(gates.LEAN_PLUS_COMPAT && gates.SKY_SCAN)(
  'A3/A4 compat: slow transits and stations per person, one clock',
  () => {
    for (const id of COMPAT_IDS) {
      describe(id, () => {
        const load = async () => {
          const { buildPairContext } = await import('./lib/contexts')
          const ctx = await buildPairContext(id)
          const c = parseCompat(ctx.cachedUserContext)
          return {
            c,
            viewerTz: ctx.viewerTz,
            A: await natalRef(compatSpec(id, 'A')),
            B: await natalRef(compatSpec(id, 'B')),
            node: await nodeBody(),
          }
        }

        it('the Timing header names the viewer clock and the viewer day', async () => {
          const { c, viewerTz } = await load()
          expect(c.clockTz).toBe(viewerTz)
          expect(c.today).toBe(sky.ymdIn(Date.parse(CASES.pinnedNow), viewerTz))
        })

        it('each side: printed slow exacts / stations / orb exits are true on their civil day', async () => {
          const { c, viewerTz, A, B, node } = await load()
          const p = problems()
          for (const [side, natal] of [
            ['A', A],
            ['B', B],
          ] as const) {
            const items = c.slow[side]
            expect(items.length, `${side} slow transit items`).toBeGreaterThan(0)
            for (const it of items)
              if (!SLOW_PRINTED.includes(it.body)) p.add(`${side}: non-slow body ${it.raw}`)
            checkItems(items, natal, viewerTz, c.today!, node, p)
          }
          expect(p.list).toEqual([])
        })

        it('each side: slow exacts complete for 12 months; stations printed once and complete', async () => {
          const { c, viewerTz, A, B, node } = await load()
          const p = problems()
          for (const [side, natal] of [
            ['A', A],
            ['B', B],
          ] as const) {
            const items = c.slow[side]
            checkCompleteness(
              items,
              natal,
              SLOW_PRINTED,
              node,
              viewerTz,
              c.today!,
              365,
              6 * HOUR,
              p
            )
            checkSlowInOrbRows(
              items.filter((i) => i.kind === 'inorb'),
              natal,
              node,
              viewerTz,
              c.today!,
              p
            )
            expect(duplicates(exactKeys(items)), `${side} duplicate exacts`).toEqual([])
          }
          expect(c.stationLines, 'one shared stations line').toBe(1)
          checkStations(c.stations, viewerTz, c.today!, p)
          expect(p.list).toEqual([])
        })
      })
    }
  }
)
