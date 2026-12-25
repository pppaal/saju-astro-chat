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
 *  C2  `daeun:` from-dates = the precise turn (birth instant + the distance to the nearest 節 in
 *      the run direction, 3 days = 1 year), next = 10 tropical years later, next pillar in the
 *      polarity/sex direction.
 *  C3  `annual`: pillar formula, from-dates = 立春 in the viewer clock; each relation line
 *      (current, next annual, current month) = textbook tables per person, hour tokens
 *      only for a person whose time is known.
 *  C4  `month`: 節 date in the viewer clock, `(began today)` iff it starts today.
 *  C5  eclipses: the 2027 canon dated in the viewer clock; per person every contact's orb
 *      vs the fresh eclipse point, no masked target, every contact ≤ 2.6° printed.
 *  C7  COUPLE MONTHS: 13 rows (this month + 12), consecutive month pillars, 節 dates in the
 *      viewer clock; per person the ten gods, the elements with their role (the balancing one =
 *      the yongsin the Synastry block names) and every natal relation by the textbook tables;
 *      `pair` = a clash on the tie between the two day branches, or a trine with both.
 *  C8  COUPLE YEARS: 41 saju years (ten back to thirty ahead), the same checks per row, ages by
 *      year; each person's ten-year cycles run on without a gap in the polarity/sex direction,
 *      turn on the precise dates and say what they do to the partner's day pillar.
 *  C9  the `at a glance` lines list exactly the rows where the fact holds, per person and for both.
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
const { parseCompat, parseDestiny, elementPair, lonOfPoint, STEMS, BRANCHES } =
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

/** The pillar one step on in the run direction. */
const step = (pillar: string, forward: boolean) =>
  sky.pillarOfIndex(sky.sexagenaryIndex(pillar) + (forward ? 1 : -1))

/** One person's daeun turns: run direction (year stem polarity × sex) and the precise turn dates. */
function turnsOf(
  c: ReturnType<typeof parseCompat>,
  s: Side,
  p: { date: string; time: string; timeUnknown: boolean; timeZone: string; gender: string }
) {
  const forward = (STEMS.indexOf(c.natalCore[s]!.pillars[0][0]) % 2 === 0) === (p.gender === 'M')
  // time unknown: the noon anchor (SSOT TIME_UNKNOWN_ANCHOR), as the engine computes it
  const birthMs = sky.wallToMs(p.date, p.timeUnknown ? '12:00' : p.time, p.timeZone)
  const startMs = saju.daeunStartMs(birthMs, forward)
  const turns = Array.from({ length: 13 }, (_, k) =>
    sky.ymdIn(startMs + k * 10 * saju.TROPICAL_YEAR_DAYS * sky.DAY_MS, p.timeZone)
  )
  // ±1 day: the 節 instant here and in the engine may straddle a civil midnight
  const nearTurn = (ymd: string) =>
    turns.some((t) => Math.abs(Date.parse(t) - Date.parse(ymd)) <= sky.DAY_MS)
  return { forward, nearTurn }
}

/** The yongsin and gisin the Synastry block names for each person — `A·Ann yongsin Water / gisin Fire`. */
function namedElements(text: string, s: Side): { balancing: string; burdening: string } {
  const m = new RegExp(`^${s}(?:·\\S+)? yongsin (\\w+) / gisin (\\w+)`, 'm').exec(text)
  expect(m, `${s} yongsin line`).toBeTruthy()
  return { balancing: m![1], burdening: m![2] }
}

/** Ten gods of a pillar for a day master, stem then branch (its main hidden stem). */
const MAIN_STEM: Record<string, string> = {
  子: '癸',
  丑: '己',
  寅: '甲',
  卯: '乙',
  辰: '戊',
  巳: '丙',
  午: '丁',
  未: '己',
  申: '庚',
  酉: '辛',
  戌: '戊',
  亥: '壬',
}
const TEN_GODS = [
  ['Companion', 'Rob Wealth'],
  ['Eating God', 'Hurting Officer'],
  ['Indirect Wealth', 'Direct Wealth'],
  ['Seven Killings', 'Direct Officer'],
  ['Indirect Resource', 'Direct Resource'],
]
function tenGods(dayStem: string, pillar: string): string {
  const god = (stem: string) => {
    const [a, b] = [STEMS.indexOf(dayStem), STEMS.indexOf(stem)]
    // steps along 木火土金水 from the day master, then same or other polarity
    return TEN_GODS[(Math.floor(b / 2) - Math.floor(a / 2) + 5) % 5][a % 2 === b % 2 ? 0 : 1]
  }
  return `${god(pillar[0])}/${god(MAIN_STEM[pillar[1]])}`
}

type Row = ReturnType<typeof parseCompat>['coupleMonths']['rows'][number]

/** Every fact on the couple rows recomputed: ten gods, elements with their role, natal relations, pair. */
function rowIssues(c: ReturnType<typeof parseCompat>, rows: readonly Row[]): string[] {
  const issues: string[] = []
  const natal = { A: natalPillarsOf(c, 'A'), B: natalPillarsOf(c, 'B') }
  for (const s of SIDES) {
    const named = namedElements(c.text, s)
    const roles = new Map<string, Set<string>>()
    for (const r of rows) {
      const half = r[s]
      const gods = tenGods(natal[s].day[0], r.pillar)
      if (half.tenGods !== gods)
        issues.push(`${s}: ten gods ${half.tenGods}, want ${gods} <- ${r.raw}`)
      for (const i of [
        // the 41 year rows say the relations only in words, by part of life
        ...(r.through ? rel.relationIssues(r.pillar, natal[s], half.relations) : []),
        ...rel.areaIssues(r.pillar, natal[s], half.areas),
      ])
        issues.push(`${s}: ${i} <- ${r.raw}`)
      if (!half.elements) {
        issues.push(`${s}: no elements <- ${r.raw}`)
        continue
      }
      const pair = elementPair(half.elements)
      const want = [saju.ELEMENT_OF_STEM[r.pillar[0]], saju.ELEMENT_OF_BRANCH[r.pillar[1]]]
      if (pair.map((x) => x.element).join() !== want.join())
        issues.push(`${s}: elements ${half.elements}, want ${want.join('/')} <- ${r.raw}`)
      for (const x of pair) roles.set(x.element, (roles.get(x.element) ?? new Set()).add(x.role))
    }
    for (const [element, seen] of roles) {
      if (seen.size !== 1) issues.push(`${s}: ${element} has roles ${[...seen].join(', ')}`)
      for (const role of ['balancing', 'burdening'] as const)
        if (seen.has(role) !== (element === named[role]))
          issues.push(`${s}: ${element} is ${[...seen].join()}, ${role} is ${named[role]}`)
    }
  }
  // 두 일지에 함께 하는 일 — 육합으로 묶인 두 일지 중 하나를 충, 또는 두 일지와 삼합.
  const [da, db] = [natal.A.day[1], natal.B.day[1]]
  const has = (pairs: string[], a: string, b: string) =>
    pairs.includes(a + b) || pairs.includes(b + a)
  for (const r of rows) {
    const b = r.pillar[1]
    const trio = rel.TRINES.find(
      (t) => new Set([b, da, db]).size === 3 && [b, da, db].every((x) => t.group.includes(x))
    )
    const hit = has(rel.BRANCH_UNION, da, db)
      ? [da, db].find((x) => has(rel.BRANCH_CLASH, b, x))
      : undefined
    const want = [
      ...(trio ? [`${trio.group} trine (${trio.element})`] : []),
      ...(hit ? [`${b}${hit} clash on the ${da}${db} union`] : []),
    ].join(' · ')
    if ((r.pair ?? '') !== want) issues.push(`pair "${r.pair ?? ''}", want "${want}" <- ${r.raw}`)
  }
  return issues
}

/** The rows a glance fact holds for, as spans `first~last` (one row = `first`), from the parsed rows. */
const GLANCE_FACTS: Record<string, (half: Row['A']) => boolean> = {
  'with the balancing element (anything opposed in that stretch is in its row)': (h) =>
    elementPair(h.elements!).some((x) => x.role === 'balancing'),
  'with the burdening element': (h) => elementPair(h.elements!).some((x) => x.role === 'burdening'),
  'day branch joined (union or trine)': (h) => /close ties: joined/.test(h.areas),
  'day branch clashed': (h) => /close ties: (?:(?:lightly )?joined \+ )?opposed/.test(h.areas),
}
function glanceSpans(rows: readonly Row[], test: (r: Row) => boolean): string[][] {
  const out: Row[][] = []
  rows.forEach((r, i) => {
    if (!test(r)) return
    if (i > 0 && test(rows[i - 1])) out[out.length - 1].push(r)
    else out.push([r])
  })
  return out.map((g) => g.map((r) => r.key))
}

/** Saju year/month pillars of a civil birth date (no birth date in P1/P2 sits on a 節 day). */
function birthYearMonth(date: string, tz: string) {
  const y = Number(date.slice(0, 4))
  const sajuYear = date >= saju.termDate(y, 315, tz) ? y : y - 1
  return { year: saju.yearPillar(sajuYear), month: saju.monthPillarOn(date, tz) }
}

const run = gates.LEAN_PLUS_COMPAT ? describeRealEphemeris : describe.skip

run('compat render: natal core and saju timing (C1-C4, C7-C9)', () => {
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

      it('C2: daeun per person — precise-turn from-dates, next pillar by polarity and sex', async () => {
        const { c, person, today } = await load(id)
        for (const s of SIDES) {
          const dn = c.daeun[s]!
          expect(dn, `daeun ${s}`).toBeTruthy()
          const { forward, nearTurn } = turnsOf(c, s, person(s))
          const turn = dn.exactTurn ?? dn.from
          expect(nearTurn(turn), `${s} ${turn}`).toBe(true)
          expect(dn.around, `${s}: the whole-age date is named only before the precise turn`).toBe(
            !dn.exactTurn
          )
          if (dn.exactTurn) expect(today < dn.exactTurn).toBe(true)
          expect(dn.from <= today && today < dn.next!.from).toBe(true)
          expect(nearTurn(dn.next!.from), `${s} next ${dn.next!.from}`).toBe(true)
          expect(dn.next!.pillar, `${s} next daeun`).toBe(step(dn.pillar, forward))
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

      it('C7: COUPLE MONTHS — this month + 12, 節 dates in the viewer clock, facts per person', async () => {
        const { c, tz, today } = await load(id)
        const { rows } = c.coupleMonths
        expect(rows.length).toBe(13)
        // 첫 줄 = 지금 달(== Timing == 의 month 줄과 같은 간지·시작일), 그 뒤 12개월.
        expect(rows[0].now).toBe(true)
        expect(rows.slice(1).every((r) => !r.now)).toBe(true)
        expect(rows[0].pillar).toBe(c.month!.pillar)
        expect(rows[0].key).toBe(c.month!.from)
        expect(rows[1].key).toBe(c.month!.next!.from)
        let prev = rows[0].pillar
        for (const r of rows.slice(1)) {
          expect(r.pillar, r.raw).toBe(step(prev, true))
          expect(r.key, r.raw).toBe(sky.ymdIn(saju.termInstantFor(r.pillar[1], r.key), tz))
          expect(r.key > today).toBe(true)
          prev = r.pillar
        }
        // 줄마다 끝날도 적는다 — 다음 달이 드는 날의 전날.
        for (const [k, r] of rows.entries())
          if (rows[k + 1]) expect(r.through, r.raw).toBe(sky.addDaysYmd(rows[k + 1].key, -1))
        expect(rowIssues(c, rows)).toEqual([])
        // 느린 행성의 정확각은 그달 안의 날짜다.
        for (const r of rows)
          for (const s of SIDES)
            for (const x of r[s].sky) {
              const d = /\d{4}-\d{2}-\d{2}/.exec(x)![0]
              expect(r.key <= d && d <= r.through!, `${x} <- ${r.raw}`).toBe(true)
            }
      })

      it('C8: COUPLE YEARS — ten years back to fifteen ahead and both ten-year cycles, facts per person', async () => {
        const { c, person } = await load(id)
        const { rows, cycles } = c.coupleYears
        const now = c.annual!.year
        expect(rows.map((r) => Number(r.key))).toEqual(
          Array.from({ length: 26 }, (_, k) => now - 10 + k)
        )
        for (const r of rows) {
          expect(r.pillar, r.raw).toBe(saju.yearPillar(Number(r.key)))
          for (const s of SIDES)
            expect(r[s].age, r.raw).toBe(Number(r.key) - Number(person(s).date.slice(0, 4)))
        }
        expect(rowIssues(c, rows)).toEqual([])

        const issues: string[] = []
        for (const s of SIDES) {
          const mine = cycles.filter((x) => x.who === s)
          expect(mine.length, `${s} cycles`).toBeGreaterThanOrEqual(4)
          const { forward, nearTurn } = turnsOf(c, s, person(s))
          const natal = natalPillarsOf(c, s)
          const partner = natalPillarsOf(c, s === 'A' ? 'B' : 'A')
          // 지금 대운 = == Timing == 의 daeun 줄과 같은 간지·같은 날.
          const dn = c.daeun[s]!
          expect(mine.find((x) => x.pillar === dn.pillar)?.from).toBe(dn.exactTurn ?? dn.from)
          mine.forEach((x, k) => {
            if (!nearTurn(x.from)) issues.push(`${s}: ${x.from} is no daeun turn <- ${x.raw}`)
            if (x.endAge !== x.startAge + 9) issues.push(`${s}: ages <- ${x.raw}`)
            const next = mine[k + 1]
            if (next) {
              if (next.pillar !== step(x.pillar, forward)) issues.push(`${s}: order <- ${next.raw}`)
              if (next.from !== sky.addDaysYmd(x.through, 1))
                issues.push(`${s}: gap <- ${next.raw}`)
              if (next.startAge !== x.startAge + 10) issues.push(`${s}: ages <- ${next.raw}`)
            }
            if (x.tenGods !== tenGods(natal.day[0], x.pillar)) issues.push(`${s}: gods <- ${x.raw}`)
            for (const i of [
              ...rel.relationIssues(x.pillar, natal, x.facts.relations),
              ...rel.areaIssues(x.pillar, natal, x.facts.areas),
            ])
              issues.push(`${s}: ${i} <- ${x.raw}`)
            // 상대의 일주와 맺는 관계 — 일지까지 삼합을 다 이루면 그 삼합의 기둥을 모두 적는다.
            const [trines, pairs] = [true, false].map((want) =>
              x.toPartner.filter((t) => / trine /.test(t) === want).join(' · ')
            )
            for (const i of [
              ...rel.relationIssues(x.pillar, { day: partner.day }, pairs),
              ...rel.trineIssues(x.pillar, partner, trines),
            ])
              issues.push(`${s} to partner: ${i} <- ${x.raw}`)
          })
        }
        expect(issues).toEqual([])
      })

      it('C9: the at-a-glance lines list exactly the rows where the fact holds', async () => {
        const { c } = await load(id)
        for (const { rows, glance } of [c.coupleYears, c.coupleMonths]) {
          const line = (fact: string) => glance.find((g) => g.fact === fact)
          expect(glance.map((g) => g.fact).filter((f) => !GLANCE_FACTS[f])).toEqual([])
          for (const [fact, test] of Object.entries(GLANCE_FACTS)) {
            const g = line(fact)
            const want = {
              A: glanceSpans(rows, (r) => test(r.A)),
              B: glanceSpans(rows, (r) => test(r.B)),
              both: glanceSpans(rows, (r) => test(r.A) && test(r.B)),
            }
            expect(!!g, fact).toBe(want.A.length + want.B.length > 0)
            for (const who of ['A', 'B', 'both'] as const) {
              const got = g?.[who] ?? []
              expect(
                got.map((x) => x.split('~')[0]),
                `${fact} · ${who}`
              ).toEqual(want[who].map((x) => x[0]))
              got.forEach((x, k) => {
                const span = want[who][k]
                const next = rows[rows.findIndex((r) => r.key === span.at(-1)) + 1]
                // 해는 마지막 해까지, 달은 다음 달이 시작하기 전날까지(마지막 줄의 끝은 표에 없다).
                const end = x.split('~')[1] ?? x
                if (/^\d{4}$/.test(span[0])) expect(end, x).toBe(span.at(-1))
                else if (next) expect(end, x).toBe(sky.addDaysYmd(next.key, -1))
              })
            }
          }
        }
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
