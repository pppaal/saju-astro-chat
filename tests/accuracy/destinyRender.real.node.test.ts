/**
 * Destiny render checks (lean-plus PLAN section 7, A1/A2/A5-A11 render parts): the values
 * the LEAN+ destiny context prints for cases A, B3, C, D at the pinned instant equal an
 * independent recomputation.
 *
 *  A1  Annual / Monthly / MONTHS AHEAD start dates = civil date (birth zone) of the instant
 *      the Sun reaches the 節 longitude; pillars from the sexagenary year/month formula
 *      (甲子 year 1984, 丙寅 month of 1984); 11 months, the current month only in TIMING.
 *  A2  DAILY: 8 consecutive civil dates from today, weekday from Intl, pillar from the
 *      published day anchors; `void X` iff X is in the natal day pillar's void pair (旬空),
 *      in DAILY and in MONTHS AHEAD.
 *  A5  eclipses: the published 2027 canon, dated in the birth zone, sign/degree of the
 *      fresh Sun (lunar: opposite), every natal contact ≤ 3° printed with the masks.
 *  A6  solar return: the in-force and next return dates = the Sun's return to the natal Sun,
 *      in force before the next.
 *  A7  Profection: age by civil birthday, house/sign/lord, the lord's natal sign and house,
 *      from-dates on the civil birthdays (D 2026-12-31, A 2027-05-15).
 *  A8  C natal `Moon~` range endpoints = fresh Moon at local 00:00 / 23:59 / noon (1′).
 *  A9  progressions: P-Sun / P-Moon (C: the `~` ranges for 00:00 and 23:59 births) = the
 *      body at birth + (age in days / 365.2422) days, to 1°.
 *  A10 ZR Spirit: D next L2 Cancer from 2027-09-01, A next L2 Virgo from 2028-02-14.
 *  A11 C day pillar note `甲午 if born before 00:32`: the engine flips at that minute and
 *      23:00 local mean solar time falls there.
 * Plus the daeun line: from-dates = the precise turn (F4: birth instant + the distance to the
 * nearest 節 in the run direction at 3 days = 1 year, then + 10 tropical years per cycle), next
 * = the neighbour pillar in the direction set by year-stem polarity and sex.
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
const { CASES, DESTINY_IDS, PINNED_NOW } = await import('./lib/cases')
const { natalRef, destinySpec } = await import('./lib/natal')
const { parseDestiny, lonOfPoint, progressedRange, STEMS, BRANCHES } =
  await import('./lib/parseLeanPlus')
const saju = await import('./lib/sajuRef')
const { areaIssues, relationIssues } = await import('./lib/relationRef')

const RULER: Record<string, string> = {
  Aries: 'Mars',
  Taurus: 'Venus',
  Gemini: 'Mercury',
  Cancer: 'Moon',
  Leo: 'Sun',
  Virgo: 'Mercury',
  Libra: 'Venus',
  Scorpio: 'Mars',
  Sagittarius: 'Jupiter',
  Capricorn: 'Saturn',
  Aquarius: 'Saturn',
  Pisces: 'Jupiter',
}
const ARCMIN = 1 / 60

/** Published 2027 eclipses (NASA/GSFC canon, UT1 of greatest eclipse; see eclipses2027 test). */
const ECLIPSES_2027 = [
  { kind: 'annular solar', ut1: '2027-02-06T15:59:35Z' },
  { kind: 'penumbral lunar', ut1: '2027-02-20T23:12:53Z' },
  { kind: 'penumbral lunar', ut1: '2027-07-18T16:02:58Z' },
  { kind: 'total solar', ut1: '2027-08-02T10:06:37Z' },
  { kind: 'penumbral lunar', ut1: '2027-08-17T07:13:45Z' },
]

async function load(id: string) {
  const { buildCaseContext } = await import('./lib/contexts')
  const ctx = await buildCaseContext(id)
  const d = parseDestiny(ctx.stableContext, ctx.dailyContext)
  const body = CASES.destiny[id].body
  return {
    ctx,
    d,
    body,
    tz: body.timezone,
    today: d.today!,
    natal: await natalRef(destinySpec(id)),
  }
}

const run = gates.LEAN_PLUS_DESTINY ? describeRealEphemeris : describe.skip

run('destiny render: saju timing (A1, A2, daeun)', () => {
  for (const id of DESTINY_IDS) {
    describe(id, () => {
      it('A1: Annual line — pillar formula, from-dates = 立春 (Sun 315°) in the birth zone', async () => {
        const { d, tz, today } = await load(id)
        expect(d.annual, 'Annual line').not.toBeNull()
        const a = d.annual!
        expect(a.pillar).toBe(saju.yearPillar(a.year))
        expect(a.from).toBe(saju.termDate(a.year, 315, tz))
        expect(a.from <= today).toBe(true)
        expect(a.next, 'next annual').not.toBeNull()
        expect(a.next!.year).toBe(a.year + 1)
        expect(a.next!.pillar).toBe(saju.yearPillar(a.year + 1))
        expect(a.next!.from).toBe(saju.termDate(a.year + 1, 315, tz))
        expect(today < a.next!.from).toBe(true)
        // D4: the next annual pillar carries its natal relations (or says there are none)
        expect(a.next!.relations, 'next annual relations').toBeTruthy()
      })

      it('A1: Monthly line and MONTHS AHEAD rows — 節 dates, month-pillar formula, 11 rows', async () => {
        const { d, tz, today } = await load(id)
        const m = d.monthly!
        expect(m, 'Monthly line').toBeTruthy()
        expect(m.pillar).toBe(saju.monthPillarOn(m.from, tz))
        expect(m.from).toBe(sky.ymdIn(saju.termInstantFor(m.pillar[1], m.from), tz))
        expect(m.from <= today).toBe(true)
        // '(began today)' follows the viewer's date like the DAILY tags (H4 follow-up).
        expect(m.beganToday).toBe(m.from === (d.viewer?.ymd ?? today))
        const rows = d.monthsAhead
        expect(rows.length).toBe(11)
        expect(rows[0].ymd).toBe(m.next!.from)
        expect(rows[0].pillar).toBe(m.next!.pillar)
        let prev = m.pillar
        for (const r of rows) {
          expect(r.pillar, r.raw).toBe(sky.pillarOfIndex(sky.sexagenaryIndex(prev) + 1))
          expect(r.pillar, r.raw).toBe(saju.monthPillarOn(r.ymd, tz))
          expect(r.ymd, r.raw).toBe(sky.ymdIn(saju.termInstantFor(r.pillar[1], r.ymd), tz))
          expect(r.ymd > today).toBe(true)
          // each row also gives its last day: the day before the next 節
          const nextTerm = BRANCHES[(BRANCHES.indexOf(r.pillar[1]) + 1) % 12]
          const turn = sky.ymdIn(saju.termInstantFor(nextTerm, sky.addDaysYmd(r.ymd, 30)), tz)
          expect(r.through, r.raw).toBe(sky.addDaysYmd(turn, -1))
          expect(r.tenGods, `${r.raw}: ten gods`).toBeTruthy()
          expect(
            r.relations.trim().length,
            `${r.raw}: relations or 'no natal relation'`
          ).toBeGreaterThan(0)
          prev = r.pillar
        }
        // the 12th month (the one after the last row) opens on or after today + 365
        const last = rows[rows.length - 1]
        const nextBranch = BRANCHES[(BRANCHES.indexOf(last.pillar[1]) + 1) % 12]
        const after = sky.ymdIn(saju.termInstantFor(nextBranch, sky.addDaysYmd(last.ymd, 30)), tz)
        expect(after >= sky.addDaysYmd(today, 365)).toBe(true)
        // the current month is not repeated as a row (R8)
        expect(rows.some((r) => r.ymd === m.from)).toBe(false)
      })

      it('A2: DAILY — 14 consecutive days from today (from the viewer date when earlier), Intl weekday, anchored day pillars', async () => {
        const { d, today, tz } = await load(id)
        // One clock: today = the birth-tz civil date of the pinned instant; the viewer's date is
        // printed beside it only when it differs.
        expect(today).toBe(sky.ymdIn(PINNED_NOW.getTime(), CASES.destiny[id].body.timezone))
        const viewerYmd = sky.ymdIn(PINNED_NOW.getTime(), CASES.destiny[id].body.userTimezone)
        expect(d.viewer?.ymd ?? today).toBe(viewerYmd)
        const start = viewerYmd < today ? viewerYmd : today
        const lead = (Date.parse(today) - Date.parse(start)) / 86_400_000
        expect(d.daily.length).toBe(14 + lead)
        d.daily.forEach((r, i) => {
          const ymd = sky.addDaysYmd(start, i)
          expect(r.ymd, r.raw).toBe(ymd)
          expect(r.weekday, r.raw).toBe(saju.weekdayOf(ymd))
          // H4: the (today)/(tomorrow) tags follow the user's (viewer's) local date.
          expect(r.today, r.raw).toBe(ymd === viewerYmd)
          expect(r.tomorrow, r.raw).toBe(ymd === sky.addDaysYmd(viewerYmd, 1))
          expect(r.pillar, r.raw).toBe(sky.dayPillarByAnchor(ymd))
        })
        expect(tz).toBe(d.clockTz)
      })

      it('void flags (旬空) on DAILY and MONTHS AHEAD rows follow the natal day pillar', async () => {
        const { d } = await load(id)
        const day = d.natalPillars.day!
        expect(day, 'natal day pillar').toMatch(
          /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/
        )
        const voids = saju.voidPair(day)
        const nextAnnualRel = d.annual?.next?.relations ?? ''
        for (const r of [...d.daily, ...d.monthsAhead]) {
          const want = voids.includes(r.pillar[1]) ? [r.pillar[1]] : []
          // R8 pointer row: the void flag lives on the next-annual row it points to.
          const got = r.sameAsAnnual
            ? [...nextAnnualRel.matchAll(/\bvoid (\S)/g)].map((v) => v[1])
            : r.voids
          expect(got, r.raw).toEqual(want)
        }
      })

      it('D4/D5/D8: relation tokens (next annual, MONTHS AHEAD, DAILY) = textbook tables, complete', async () => {
        const { d } = await load(id)
        const natal = {
          year: d.natalPillars.year,
          month: d.natalPillars.month,
          day: d.natalPillars.day,
          hour: d.natalPillars.hour ?? null,
        }
        expect(natal.year && natal.month && natal.day, 'natal year/month/day pillars').toBeTruthy()
        const a = d.annual!
        // R8: a month row whose pillar equals the next annual pillar points at that row (whose
        // tokens are checked below) instead of repeating them; it must point at the right pillar.
        const pointers = d.monthsAhead.filter((r) => r.sameAsAnnual)
        for (const r of pointers) {
          expect(r.sameAsAnnual, r.raw).toBe(r.pillar)
          expect(r.pillar, r.raw).toBe(a.next!.pillar)
        }
        expect(
          d.monthsAhead.filter((r) => !r.sameAsAnnual && r.pillar === a.next!.pillar),
          'a month equal to the next annual pillar is printed as a pointer row'
        ).toEqual([])
        const rows: Array<[string, string, string]> = [
          [a.next!.pillar, a.next!.relations ?? '', a.raw],
          ...d.monthsAhead
            .filter((r) => !r.sameAsAnnual)
            .map((r) => [r.pillar, r.relations, r.raw] as [string, string, string]),
          ...d.daily.map((r) => [r.pillar, r.relations, r.raw] as [string, string, string]),
        ]
        const issues = rows.flatMap(([luck, tail, raw]) =>
          relationIssues(luck, natal, tail).map((i) => `${i}  <- ${raw}`)
        )
        for (const r of [...d.monthsAhead.filter((x) => !x.sameAsAnnual), ...d.daily])
          issues.push(...areaIssues(r.pillar, natal, r.areas).map((i) => `${i}  <- ${r.raw}`))
        expect(issues).toEqual([])
      })

      it('daeun now: precise-turn from-dates (F4), next pillar in the polarity/sex direction', async () => {
        const { d, body, today } = await load(id)
        const dn = d.daeunNow!
        expect(dn, 'daeun now line').toBeTruthy()
        const yearStem = d.natalPillars.year![0]
        const forward = (STEMS.indexOf(yearStem) % 2 === 0) === (body.gender === 'male')
        // time unknown: the noon anchor (SSOT TIME_UNKNOWN_ANCHOR), as the engine computes it
        const birthMs = sky.wallToMs(body.birthDate, body.birthTime ?? '12:00', body.timezone)
        const startMs = saju.daeunStartMs(birthMs, forward)
        const cycleMs = 10 * saju.TROPICAL_YEAR_DAYS * sky.DAY_MS
        const turns = Array.from({ length: 13 }, (_, k) =>
          sky.ymdIn(startMs + k * cycleMs, body.timezone)
        )
        // ±1 day: the 節 instant here and in the engine may straddle a civil midnight
        const nearTurn = (ymd: string) =>
          turns.find((t) => Math.abs(Date.parse(t) - Date.parse(ymd)) <= sky.DAY_MS) ?? null
        const turn = dn.exactTurn ?? dn.from
        expect(nearTurn(turn), `${turn} vs ${turns.join(', ')}`).not.toBeNull()
        if (dn.exactTurn) {
          // the gap: the whole-age date passed, the precise turn not yet
          expect(dn.around).toBe(false)
          expect(dn.from <= today && today < dn.exactTurn).toBe(true)
        } else {
          expect(dn.around).toBe(true)
          expect(dn.from <= today).toBe(true)
        }
        expect(nearTurn(dn.next!.from), `next ${dn.next!.from}`).not.toBeNull()
        expect(
          Math.abs(Date.parse(dn.next!.from) - Date.parse(turn) - cycleMs),
          'next turn = 10 tropical years later'
        ).toBeLessThanOrEqual(sky.DAY_MS)
        expect(today < dn.next!.from).toBe(true)
        expect(dn.next!.pillar).toBe(
          sky.pillarOfIndex(sky.sexagenaryIndex(dn.pillar) + (forward ? 1 : -1))
        )
      })
    })
  }
})

run('destiny render: astro timing (A5-A10)', () => {
  for (const id of DESTINY_IDS) {
    describe(id, () => {
      it('A5: eclipses = the 2027 canon in the birth zone, fresh sign/degree, every contact ≤ 3°', async () => {
        const { d, tz, natal } = await load(id)
        expect(d.eclipses.map((e) => `${e.ymd} ${e.kind}`)).toEqual(
          ECLIPSES_2027.map((e) => `${sky.ymdIn(Date.parse(e.ut1), tz)} ${e.kind}`)
        )
        for (let i = 0; i < d.eclipses.length; i++) {
          const row = d.eclipses[i]
          const peak = Date.parse(ECLIPSES_2027[i].ut1)
          const lon = (sky.lonAt('Sun', peak) + (row.kind.endsWith('lunar') ? 180 : 0)) % 360
          expect(row.sign, row.raw).toBe(sky.signOf(lon))
          expect(Math.abs(row.deg - Math.floor(lon % 30)), row.raw).toBeLessThanOrEqual(1)
          // house tag only when the place is trusted
          expect(row.house === undefined, `${row.raw}: house tag`).toBe(natal.placeUnreliable)
          const printed = new Map(row.contacts.map((c) => [`${c.target}|${c.aspect}`, c]))
          for (const c of row.contacts) {
            const t = natal.targets.find((x) => x.printed === c.target)
            expect(t, `${row.raw}: ${c.target} is not a target here`).toBeDefined()
            expect(c.targetVaries, `${row.raw}: ~${c.target}`).toBe(t!.varies)
            const orb = Math.min(
              ...scan
                .aspectPoints(t!.lon, scan.ASPECT_ANGLE[c.aspect])
                .map((p) => Math.abs(sky.signedArc(lon, p)))
            )
            expect(Math.abs(orb - c.orb), `${row.raw}: ${c.target} orb`).toBeLessThanOrEqual(0.35)
          }
          for (const t of natal.targets) {
            for (const asp of ['conjunction', 'square', 'opposition']) {
              const orb = Math.min(
                ...scan
                  .aspectPoints(t.lon, scan.ASPECT_ANGLE[asp])
                  .map((p) => Math.abs(sky.signedArc(lon, p)))
              )
              if (orb <= 2.6)
                expect(
                  printed.has(`${t.printed}|${asp}`),
                  `${row.raw}: missing ${t.printed} ${asp} ${orb.toFixed(2)}°`
                ).toBe(true)
            }
          }
        }
      })

      it('A6: solar return in force and next = the Sun back on the natal Sun (birth zone dates)', async () => {
        const { d, body, tz, natal } = await load(id)
        if (body.birthTimeUnknown) {
          expect(d.solarReturn, 'no SR line for a time-unknown birth').toBeNull()
          return
        }
        const sr = d.solarReturn!
        expect(sr, 'solar return line').toBeTruthy()
        const natalSun = sky.lonAt('Sun', sky.wallToMs(body.birthDate, natal.anchorTime, tz))
        const returnIn = (year: number) =>
          scan.returnInstant(
            'Sun',
            natalSun,
            Date.parse(`${year}${body.birthDate.slice(4)}T12:00:00Z`)
          )
        const y0 = Number(sr.inForce.slice(0, 4))
        const r0 = returnIn(y0)
        const r1 = returnIn(y0 + 1)
        expect(sr.inForce).toBe(sky.ymdIn(r0, tz))
        expect(sr.next).toBe(sky.ymdIn(r1, tz))
        expect(r0 <= PINNED_NOW.getTime() && PINNED_NOW.getTime() < r1).toBe(true)
        expect(sr.raw.indexOf('next return')).toBeGreaterThan(sr.raw.indexOf('(in force'))
        if (natal.placeUnreliable) expect(sr.raw).not.toMatch(/\bH\d+\b|ASC/)
      })

      it('A7: Profection — civil-birthday ages, whole-sign house/sign/lord, lord placement', async () => {
        const { d, body, natal, today } = await load(id)
        if (natal.placeUnreliable) {
          expect(d.profection, 'no profection when the place is unreliable').toBeNull()
          return
        }
        const p = d.profection!
        expect(p, 'Profection line').toBeTruthy()
        const age = saju.ageOn(body.birthDate, today)
        const ascIdx = sky.SIGNS.indexOf(sky.signOf(natal.ascendant!) as (typeof sky.SIGNS)[number])
        for (const [part, a] of [
          [p.cur, age],
          [p.next, age + 1],
        ] as const) {
          expect(part, `age ${a}`).toBeTruthy()
          const sign = sky.SIGNS[(ascIdx + a) % 12]
          const lord = RULER[sign]
          const lordRef = natal.all.get(lord)!
          expect(part!).toEqual({
            age: a,
            house: (a % 12) + 1,
            sign,
            lord,
            lordSign: sky.signOf(lordRef.lon),
            lordHouse: natal.houses.get(lord),
            from: saju.civilBirthday(body.birthDate, a),
          })
        }
      })

      it('A8/A9: natal Moon~ range and progressed P-Sun / P-Moon (ranges when time unknown)', async () => {
        const { d, body, tz, natal } = await load(id)
        if (body.birthTimeUnknown) {
          const m = d.natalMoon!
          expect(m, 'Moon~ range').toBeTruthy()
          for (const [p, hm] of [
            [m.start, '00:00'],
            [m.end, '23:59'],
            [m.noon!, '12:00'],
          ] as const) {
            const fresh = sky.lonAt('Moon', sky.wallToMs(body.birthDate, hm, tz))
            expect(
              Math.abs(sky.signedArc(lonOfPoint(p), fresh)),
              `Moon at ${hm}`
            ).toBeLessThanOrEqual(ARCMIN)
          }
          for (const b of ['Sun', 'Moon'] as const) {
            const r = progressedRange(d.progression ?? '', b)
            expect(r, `P-${b}~ range`).toBeTruthy()
            for (const [p, hm] of [
              [r!.start, '00:00'],
              [r!.end, '23:59'],
            ] as const) {
              const pr = scan.progressedLon(
                b,
                sky.wallToMs(body.birthDate, hm, tz),
                PINNED_NOW.getTime()
              )
              expect(
                Math.abs(sky.signedArc(lonOfPoint(p), pr)),
                `P-${b} for ${hm}`
              ).toBeLessThanOrEqual(1)
            }
          }
          expect(d.progression).not.toMatch(/P-(Sun|Moon) [A-Z]/)
        } else {
          for (const b of ['Sun', 'Moon'] as const) {
            const m = new RegExp(`P-${b} (\\w+) (\\d+)°`).exec(d.progression ?? '')
            expect(m, `P-${b}`).toBeTruthy()
            const pr = scan.progressedLon(
              b,
              sky.wallToMs(body.birthDate, natal.anchorTime, tz),
              PINNED_NOW.getTime()
            )
            expect(
              Math.abs(sky.signedArc(lonOfPoint({ sign: m![1], deg: Number(m![2]), min: 30 }), pr)),
              `P-${b}`
            ).toBeLessThanOrEqual(1)
          }
        }
      })

      it('A10: ZR Spirit — next L2 dates (D Cancer 2027-09-01, A Virgo 2028-02-14); masked otherwise', async () => {
        const { d, natal } = await load(id)
        if (natal.placeUnreliable) {
          expect(d.zr).toBeNull()
          return
        }
        const l2 = d.zr!.parts.find((p) => p.level === 2)!
        expect(l2, 'L2').toBeTruthy()
        const want: Record<string, { sign: string; from: string }> = {
          D_seoul_late_zi: { sign: 'Cancer', from: '2027-09-01' },
          A_seoul_known: { sign: 'Virgo', from: '2028-02-14' },
        }
        if (want[id]) expect(l2.next).toEqual(want[id])
        expect(d.zr!.raw).not.toMatch(/~\d{4}|\d{4}-\d{2}-\d{2}~/)
      })
    })
  }
})

run('destiny render: A11 time-unknown day pillar switch (case C)', () => {
  it('C prints 乙未 with 甲午 if born before 00:32, and the engine flips at that minute', async () => {
    const { d, ctx } = await load('C_seoul_time_unknown')
    expect(d.natalPillars.day).toBe('乙未')
    expect(d.dayAlt).toEqual([{ alt: '甲午', hm: '00:32', before: true }])
    expect(ctx.stableContext).toMatch(/甲午 if born before 00:32/)
    const { calculateSajuData } = await import('@/lib/saju/saju')
    const at = (t: string) => {
      const r = calculateSajuData(
        '1988-08-08',
        t,
        'female',
        'solar',
        'Asia/Seoul',
        false,
        126.978,
        PINNED_NOW
      )
      return `${r.dayPillar.heavenlyStem.name}${r.dayPillar.earthlyBranch.name}`
    }
    expect(at('00:31')).toBe('甲午')
    expect(at('00:32')).toBe('乙未')
    // 23:00 local mean solar time at 126.978°E on 1988-08-07, in Seoul summer time (UTC+10)
    const turn = saju.meanSolarDayTurn('1988-08-08', 126.978, 'Asia/Seoul')
    expect(Math.abs(saju.minutesOf(turn) - saju.minutesOf('00:32'))).toBeLessThanOrEqual(1)
  })

  it('A, B3 and D print no pillar alternative (their birth time is known)', async () => {
    for (const id of ['A_seoul_known', 'B3_la_city_unknown', 'D_seoul_late_zi']) {
      const { d } = await load(id)
      expect(d.dayAlt, id).toEqual([])
    }
  })
})
