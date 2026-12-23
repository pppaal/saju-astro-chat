/**
 * Compat render checks (lean-plus PLAN C1-C7 + A8 for P2-A): the values the LEAN+ compat
 * context prints for pairs P1 (Seoul + Busan, both times known) and P2 (LA time and city
 * unknown + London) at the pinned instant equal an independent recomputation.
 *
 *  C1  `== Natal core ==`: year/month pillars from the sexagenary formula with the 節 dates
 *      in each birth zone, day pillar from the published anchors, `hour unknown` iff the
 *      time is unknown; Sun / Moon / Mercury / Venus / Mars / ASC signs (no degrees) from a fresh ephemeris; P2-A
 *      `Moon~` endpoints = the fresh Moon at local 00:00 / 23:59 (1′), ASC `unknown`.
 *      P1-A is the destiny case A: the same four pillars on both surfaces.
 *  C2  `daeun:` from-dates on civil birthdays, next = +10 years, next pillar in the
 *      polarity/sex direction.
 *  C3  `annual`: pillar formula, from-dates = 立春 in the viewer clock; each relation line
 *      (current, next annual, current month) = textbook tables per person, hour tokens
 *      only for a person whose time is known.
 *  C4  `month`: 節 date in the viewer clock, `(began today)` iff it starts today.
 *  C5  eclipses: the 2027 canon dated in the viewer clock; per person every contact's orb
 *      vs the fresh eclipse point, no masked target, every contact ≤ 2.6° printed.
 *  C7  COUPLE MONTHS: 13 rows (this month + 12), consecutive month pillars, 節 dates in the
 *      viewer clock, what each month branch does to each spouse seat (union, clash, punishment,
 *      harm by the textbook tables) and `tie shaken`, six code summary lines.
 *  P2-A day pillar note `辛丑 if born 22:53 or later`: the engine flips at that minute.
 *
 * Gated on the compat builder (track B). The parser reads the PLAN grammar; when the
 * builder's rows differ, these checks fail rather than skip, so the two get reconciled.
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
const saju = await import('./lib/sajuRef')
const { CASES, COMPAT_IDS, PINNED_NOW } = await import('./lib/cases')
const { natalRef, compatSpec } = await import('./lib/natal')
const { parseCompat, parseDestiny, lonOfPoint, STEMS, BRANCHES } =
  await import('./lib/parseLeanPlus')
const rel = await import('./lib/relationRef')

const ARCMIN = 1 / 60
const SIDES = ['A', 'B'] as const
type Side = (typeof SIDES)[number]

const ECLIPSES_2027 = [
  { kind: 'annular solar', ut1: '2027-02-06T15:59:35Z' },
  { kind: 'penumbral lunar', ut1: '2027-02-20T23:12:53Z' },
  { kind: 'penumbral lunar', ut1: '2027-07-18T16:02:58Z' },
  { kind: 'total solar', ut1: '2027-08-02T10:06:37Z' },
  { kind: 'penumbral lunar', ut1: '2027-08-17T07:13:45Z' },
]

async function load(id: string) {
  const { buildPairContext } = await import('./lib/contexts')
  const ctx = await buildPairContext(id)
  const c = parseCompat(ctx.cachedUserContext)
  const persons = CASES.compat[id].persons
  return {
    ctx,
    c,
    tz: ctx.viewerTz,
    today: c.today!,
    person: (s: Side) => persons[s === 'A' ? 0 : 1],
    natal: (s: Side) => natalRef(compatSpec(id, s)),
  }
}

/** The natal pillars a side prints, as {year, month, day, hour}. */
function natalPillarsOf(c: ReturnType<typeof parseCompat>, s: Side) {
  const core = c.natalCore[s]!
  return {
    year: core.pillars[0],
    month: core.pillars[1],
    day: core.pillars[2],
    hour: core.hourUnknown ? null : (core.pillars[3] ?? null),
  }
}

/** Saju year/month pillars of a civil birth date (no birth date in P1/P2 sits on a 節 day). */
function birthYearMonth(date: string, tz: string) {
  const y = Number(date.slice(0, 4))
  const sajuYear = date >= saju.termDate(y, 315, tz) ? y : y - 1
  return { year: saju.yearPillar(sajuYear), month: saju.monthPillarOn(date, tz) }
}

const run = gates.LEAN_PLUS_COMPAT ? describeRealEphemeris : describe.skip

run('compat render: natal core and saju timing (C1-C4, C7)', () => {
  for (const id of COMPAT_IDS) {
    describe(id, () => {
      it('C1: natal core pillars, Sun/Moon/ASC per person, masks', async () => {
        const { c, person, natal } = await load(id)
        for (const s of SIDES) {
          const p = person(s)
          const core = c.natalCore[s]
          expect(core, `natal core ${s}`).toBeTruthy()
          const ym = birthYearMonth(p.date, p.timeZone)
          expect(core!.pillars[0], `${s} year`).toBe(ym.year)
          expect(core!.pillars[1], `${s} month`).toBe(ym.month)
          expect(core!.pillars[2], `${s} day`).toBe(sky.dayPillarByAnchor(p.date))
          expect(core!.hourUnknown, `${s} hour unknown`).toBe(p.timeUnknown)
          if (!p.timeUnknown)
            expect(core!.pillars[3], `${s} hour`).toMatch(new RegExp(`^[${STEMS}][${BRANCHES}]$`))
          const ref = await natal(s)
          const birthMs = sky.wallToMs(p.date, ref.anchorTime, p.timeZone)
          const sun = sky.lonAt('Sun', birthMs)
          expect(core!.sun?.sign, `${s} Sun sign`).toBe(sky.signOf(sun))
          if (p.timeUnknown) {
            expect(
              core!.sun?.deg ?? null,
              `${s}: no Sun degree when the time is unknown`
            ).toBeNull()
            expect(core!.moon.varies || core!.moon.deg === null, `${s}: no Moon degree`).toBe(true)
            if (core!.moon.range) {
              for (const [pt, hm] of [
                [core!.moon.range.start, '00:00'],
                [core!.moon.range.end, '23:59'],
              ] as const) {
                const fresh = sky.lonAt('Moon', sky.wallToMs(p.date, hm, p.timeZone))
                expect(
                  Math.abs(sky.signedArc(lonOfPoint(pt), fresh)),
                  `${s} Moon~ at ${hm}`
                ).toBeLessThanOrEqual(ARCMIN)
              }
            }
          } else {
            // Signs only — degrees are noise the answer never uses.
            expect(core!.sun?.deg ?? null, `${s}: no Sun degree`).toBeNull()
            const moon = sky.lonAt('Moon', birthMs)
            expect(core!.moon.sign, `${s} Moon sign`).toBe(sky.signOf(moon))
            expect(core!.moon.deg, `${s}: no Moon degree`).toBeNull()
          }
          for (const n of ['Mercury', 'Venus', 'Mars'] as const) {
            const got = core!.inner[n]
            expect(got, `${s} ${n} printed`).toBeTruthy()
            const lon = sky.lonAt(n, birthMs)
            if (p.timeUnknown)
              expect(got!.sign.split('/'), `${s} ${n} sign`).toContain(sky.signOf(lon))
            else expect(got!.sign, `${s} ${n} sign`).toBe(sky.signOf(lon))
            // Houses only when the time and place are both known.
            if (ref.placeUnreliable) expect(got!.house, `${s} ${n} house masked`).toBeNull()
            else expect(got!.house, `${s} ${n} house`).toBeGreaterThan(0)
          }
          if (ref.placeUnreliable) {
            expect(core!.asc, `${s} ASC masked`).toBe('unknown')
          } else {
            const asc = core!.asc
            expect(asc && asc !== 'unknown', `${s} ASC`).toBe(true)
            if (asc && asc !== 'unknown' && ref.ascendant !== null) {
              expect(asc.sign).toBe(sky.signOf(ref.ascendant))
              expect(asc.deg, `${s}: no ASC degree`).toBeNull()
            }
          }
        }
      })

      it('C2: daeun per person — civil-birthday from-dates, next pillar by polarity and sex', async () => {
        const { c, person, today } = await load(id)
        for (const s of SIDES) {
          const dn = c.daeun[s]
          expect(dn, `daeun ${s}`).toBeTruthy()
          const p = person(s)
          expect(dn!.from.slice(5), `${s} from = birthday`).toBe(p.date.slice(5))
          expect(dn!.from <= today).toBe(true)
          expect(dn!.next!.from).toBe(`${Number(dn!.from.slice(0, 4)) + 10}${dn!.from.slice(4)}`)
          expect(today < dn!.next!.from).toBe(true)
          const yearStem = c.natalCore[s]!.pillars[0][0]
          const forward = (STEMS.indexOf(yearStem) % 2 === 0) === (p.gender === 'M')
          expect(dn!.next!.pillar, `${s} next daeun`).toBe(
            sky.pillarOfIndex(sky.sexagenaryIndex(dn!.pillar) + (forward ? 1 : -1))
          )
        }
      })

      it('C3/C4: annual and month lines in the viewer clock; relation lines per person', async () => {
        const { c, tz, today } = await load(id)
        const a = c.annual!
        expect(a, 'annual line').toBeTruthy()
        expect(a.pillar).toBe(saju.yearPillar(a.year))
        expect(a.from).toBe(saju.termDate(a.year, 315, tz))
        expect(a.next).toEqual({
          year: a.year + 1,
          pillar: saju.yearPillar(a.year + 1),
          from: saju.termDate(a.year + 1, 315, tz),
        })
        const m = c.month!
        expect(m, 'month line').toBeTruthy()
        expect(m.pillar).toBe(saju.monthPillarOn(m.from, tz))
        expect(m.from).toBe(sky.ymdIn(saju.termInstantFor(m.pillar[1], m.from), tz))
        expect(m.beganToday).toBe(m.from === today)
        // one relation line each for the current annual, the next annual and the current month
        const want = [a.pillar, a.next!.pillar, m.pillar]
        expect(c.pillarRelations.map((r) => r.pillar)).toEqual(want)
        const issues: string[] = []
        for (const r of c.pillarRelations) {
          for (const s of SIDES) {
            // `daeun <干支>: <tokens>` is the annual-to-daeun sub-clause; check the natal part
            const natalTail = r[s].split(/ · daeun /)[0]
            for (const i of rel.relationIssues(r.pillar, natalPillarsOf(c, s), natalTail))
              issues.push(`${s}: ${i} <- ${r.raw}`)
          }
        }
        expect(issues).toEqual([])
      })

      it('C7: COUPLE MONTHS — this month + 12, 節 dates in the viewer clock, spouse-seat relations per person', async () => {
        const { c, tz, today } = await load(id)
        const rows = c.coupleMonths
        expect(rows.length).toBe(13)
        // 첫 줄 = 지금 달(== Timing == 의 month 줄과 같은 간지·시작일), 그 뒤 12개월.
        expect(rows[0].now).toBe(true)
        expect(rows.slice(1).every((r) => !r.now)).toBe(true)
        expect(rows[0].pillar).toBe(c.month!.pillar)
        expect(rows[0].ymd).toBe(c.month!.from)
        expect(rows[1].ymd).toBe(c.month!.next!.from)
        let prev = rows[0].pillar
        const issues: string[] = []
        for (const r of rows.slice(1)) {
          expect(r.pillar, r.raw).toBe(sky.pillarOfIndex(sky.sexagenaryIndex(prev) + 1))
          expect(r.ymd, r.raw).toBe(sky.ymdIn(saju.termInstantFor(r.pillar[1], r.ymd), tz))
          expect(r.ymd > today).toBe(true)
          prev = r.pillar
        }
        // 배우자 자리(일지) 관계 — 교과서 표로 다시 계산: 육합·충·형·해.
        const has = (pairs: string[], a: string, b: string) =>
          pairs.includes(a + b) || pairs.includes(b + a)
        for (const r of rows) {
          for (const s of SIDES) {
            const seat = natalPillarsOf(c, s).day[1]
            const want = [
              ...(has(rel.BRANCH_UNION, r.pillar[1], seat) ? ['union'] : []),
              ...(has(rel.BRANCH_CLASH, r.pillar[1], seat) ? ['clash'] : []),
              ...(rel.isPunishment(r.pillar[1], seat) ? ['punishment'] : []),
              ...(has(rel.BRANCH_HARM, r.pillar[1], seat) ? ['harm'] : []),
            ]
            if (want.join() !== r.seats[s].join())
              issues.push(`${s}: seat ${r.seats[s].join('+')} != ${want.join('+')} <- ${r.raw}`)
          }
          // 묶인 두 자리 흔들림 = 두 일지가 육합이고 그 달 지지가 그 하나를 충.
          const [da, db] = [natalPillarsOf(c, 'A').day[1], natalPillarsOf(c, 'B').day[1]]
          const tieShaken =
            has(rel.BRANCH_UNION, da, db) &&
            (has(rel.BRANCH_CLASH, r.pillar[1], da) || has(rel.BRANCH_CLASH, r.pillar[1], db))
          if (tieShaken !== r.pair.includes('tieShaken')) issues.push(`tie shaken <- ${r.raw}`)
        }
        expect(issues).toEqual([])
        // 요약 줄은 코드가 낸다 — 가장 예민·둘 다 눌림·자리 흔들림·한 사람·아무도·자리 잡기.
        const block = c.text.slice(c.text.indexOf('== COUPLE MONTHS'))
        expect(block.match(/^summary \(code\) · /gm)).toHaveLength(6)
      })
    })
  }

  it('P1-A is destiny case A: the same natal pillars on both surfaces', async () => {
    const { c } = await load('P1')
    const { buildCaseContext } = await import('./lib/contexts')
    const ctx = await buildCaseContext('A_seoul_known')
    const d = parseDestiny(ctx.stableContext, ctx.dailyContext)
    expect(c.natalCore.A!.pillars).toEqual([
      d.natalPillars.year,
      d.natalPillars.month,
      d.natalPillars.day,
      d.natalPillars.hour,
    ])
  })

  it('P2-A day pillar note: 庚子, 辛丑 if born 22:53 or later', async () => {
    const { c } = await load('P2')
    expect(c.meta.A ?? '').toMatch(/庚子 \(辛丑 if born 22:53 or later\)/)
  })
})

describeRealEphemeris(
  'P2-A engine day turn (A11 for compat; runs without the compat builder)',
  () => {
    it('a 1995-03-10 Los Angeles birth (city unknown) is 庚子 until 22:52 and 辛丑 from 22:53', async () => {
      const { calculateSajuData } = await import('@/lib/saju/saju')
      const p = CASES.compat.P2.persons[0]
      // city unknown: the engine's default longitude for the zone (the same one natalRef uses)
      const lon = (await natalRef(compatSpec('P2', 'A'))).longitude
      const at = (hm: string) => {
        const r = calculateSajuData(
          p.date,
          hm,
          'female',
          'solar',
          p.timeZone,
          false,
          lon,
          PINNED_NOW
        )
        return `${r.dayPillar.heavenlyStem.name}${r.dayPillar.earthlyBranch.name}`
      }
      expect(at('22:52')).toBe('庚子')
      expect(at('22:53')).toBe('辛丑')
      // 23:00 local mean solar time at that longitude falls on 22:53 PST
      const turn = saju.meanSolarDayTurn(p.date, lon, p.timeZone)
      expect(Math.abs(saju.minutesOf(turn) - saju.minutesOf('22:53'))).toBeLessThanOrEqual(1)
    })
  }
)

run('compat render: eclipses (C5)', () => {
  for (const id of COMPAT_IDS) {
    it(`${id}: the 2027 canon in the viewer clock; per-person contacts vs a fresh eclipse point`, async () => {
      const { c, tz, natal } = await load(id)
      expect(c.eclipses.map((e) => `${e.ymd} ${e.kind}`)).toEqual(
        ECLIPSES_2027.map((e) => `${sky.ymdIn(Date.parse(e.ut1), tz)} ${e.kind}`)
      )
      const refs = { A: await natal('A'), B: await natal('B') }
      for (let i = 0; i < c.eclipses.length; i++) {
        const row = c.eclipses[i]
        const peak = Date.parse(ECLIPSES_2027[i].ut1)
        const lon = (sky.lonAt('Sun', peak) + (row.kind.endsWith('lunar') ? 180 : 0)) % 360
        expect(row.sign, row.raw).toBe(sky.signOf(lon))
        expect(Math.abs(row.deg - Math.floor(lon % 30)), row.raw).toBeLessThanOrEqual(1)
        expect(row.sides, `${row.raw}: A | B sides`).toBeTruthy()
        for (const s of SIDES) {
          const ref = refs[s]
          const contacts = row.sides![s]
          if (ref.placeUnreliable)
            expect(
              row.sides![s === 'A' ? 'Araw' : 'Braw'],
              `${row.raw}: ${s} house tag`
            ).not.toMatch(/eclipse@H/)
          const printed = new Set(contacts.map((x) => `${x.target}|${x.aspect}`))
          for (const x of contacts) {
            const t = ref.targets.find((y) => y.printed === x.target)
            expect(t, `${row.raw}: ${s} ${x.target} is not a target`).toBeDefined()
            expect(x.targetVaries, `${row.raw}: ${s} ~${x.target}`).toBe(t!.varies)
            const orb = Math.min(
              ...scan
                .aspectPoints(t!.lon, scan.ASPECT_ANGLE[x.aspect])
                .map((q) => Math.abs(sky.signedArc(lon, q)))
            )
            expect(Math.abs(orb - x.orb), `${row.raw}: ${s} ${x.target} orb`).toBeLessThanOrEqual(
              0.35
            )
          }
          for (const t of ref.targets) {
            for (const asp of ['conjunction', 'square', 'opposition']) {
              const orb = Math.min(
                ...scan
                  .aspectPoints(t.lon, scan.ASPECT_ANGLE[asp])
                  .map((q) => Math.abs(sky.signedArc(lon, q)))
              )
              if (orb <= 2.6)
                expect(
                  printed.has(`${t.printed}|${asp}`),
                  `${row.raw}: ${s} missing ${t.printed} ${asp} ${orb.toFixed(2)}°`
                ).toBe(true)
            }
          }
        }
      }
    })
  }
})
