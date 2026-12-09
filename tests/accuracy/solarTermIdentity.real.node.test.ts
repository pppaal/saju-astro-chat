/**
 * A1 + X1 (engine part): the saju 節 and the astrology Sun are one sky.
 *
 * Saju months and years open at a 節 (立春 opens the year). The counselor prints the start
 * date of every monthly and annual pillar, and the astrology side prints Sun sign
 * ingresses (中氣). The model crosses the two systems by date, so both must come from
 * the same instant: the moment the apparent Sun reaches 285° + 30°k.
 *
 * Independent source: a fresh Swiss Ephemeris Sun longitude bisected to the second
 * (tests/accuracy/lib/sky.ts), and civil dates from Intl. Nothing here parses context text.
 *
 *  1. Every row of the KASI_SOLAR_TERMS table (1899-2051) is within 1 minute of the
 *     Swiss Ephemeris crossing.
 *  2. The windows the counselor reads (periodPillars.monthWindows / yearWindows) open at
 *     those instants, and their first civil day is the civil date of the crossing in the
 *     person's clock zone (Seoul, Los Angeles, London: the zones of cases A-D, P1, P2).
 *  3. pillarsForLocalDate (the day line) agrees with the window that contains the day.
 *  4. After the table (2052+) the engine extrapolates with a mean tropical year. The
 *     drift is measured and bounded; PLAN A1 requires the renderer to mark those dates
 *     `approx` (checked in crossAlignment once P3 lands).
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const sky = await import('./lib/sky')
const { KASI_SOLAR_TERMS, getSolarTermKST } = await import('@/lib/saju/constants')
const { monthWindows, yearWindows, pillarsForLocalDateString } =
  await import('@/lib/calendar-engine/periodPillars')

const MIN_MS = 60_000
const ZONES = ['Asia/Seoul', 'America/Los_Angeles', 'Europe/London']
/** Viewer day at the pinned instant and the counselor horizons (PLAN 3.3: month 12, year 10). */
const TODAY = '2026-12-07'
const MONTH_HORIZON = { start: TODAY, end: '2027-12-07' }
const YEAR_HORIZON = { start: TODAY, end: '2036-12-31' }

describeRealEphemeris('A1: saju 節 instants = Swiss Ephemeris Sun crossings', () => {
  it('every KASI_SOLAR_TERMS row 1899-2051 is within 1 minute of the Sun crossing', () => {
    let checked = 0
    let worst = { minutes: 0, at: '' }
    for (const year of Object.keys(KASI_SOLAR_TERMS).map(Number)) {
      for (let term = 1; term <= 12; term++) {
        const at = getSolarTermKST(year, term)
        if (!at) continue
        const c = sky.crossingMs('Sun', sky.termLongitude(term), at.getTime())
        const minutes = Math.abs(at.getTime() - c) / MIN_MS
        if (minutes > worst.minutes) worst = { minutes, at: `${year} term ${term}` }
        expect(
          minutes,
          `${year} term ${term}: table ${at.toISOString()} vs Sun ${new Date(c).toISOString()}`
        ).toBeLessThanOrEqual(1)
        checked++
      }
    }
    // 1899 and 2051 are partial boundary rows; everything in between has 12 terms.
    expect(checked).toBeGreaterThan(150 * 12)
    expect(worst.minutes).toBeLessThanOrEqual(1)
  })

  for (const tz of ZONES) {
    it(`${tz}: monthly windows open at the Sun crossing and start on its civil date`, () => {
      const ws = monthWindows(MONTH_HORIZON, tz)
      expect(ws.length).toBeGreaterThanOrEqual(13)
      for (let i = 0; i < ws.length; i++) {
        const w = ws[i]
        const opens = Date.parse(w.opensAt)
        const c = sky.crossingMs('Sun', sky.termLongitude(w.termIndex), opens)
        expect(Math.abs(opens - c), `${w.stem}${w.branch} ${w.opensAt}`).toBeLessThanOrEqual(MIN_MS)
        // The first civil day of the saju month is the civil date of the crossing in the
        // person's clock. A crossing within 1 minute of local midnight cannot be decided
        // at the table's minute precision; none falls there in this horizon.
        const local = sky.hmIn(c, tz)
        expect(local === '00:00' || local === '23:59', `${w.opensAt} at local midnight`).toBe(false)
        expect(w.startDate, `${w.stem}${w.branch} start in ${tz}`).toBe(sky.ymdIn(c, tz))
        if (i > 0) {
          // contiguous: one window ends the day before the next starts
          expect(sky.addDaysYmd(ws[i - 1].endDate, 1)).toBe(w.startDate)
          // the monthly pillar advances one place in the sexagenary cycle
          expect(sky.sexagenaryIndex(`${w.stem}${w.branch}`)).toBe(
            (sky.sexagenaryIndex(`${ws[i - 1].stem}${ws[i - 1].branch}`) + 1) % 60
          )
        }
      }
    })

    it(`${tz}: annual windows open at 立春 (315°) and advance one pillar a year`, () => {
      const ws = yearWindows(YEAR_HORIZON, tz)
      expect(ws.length).toBeGreaterThanOrEqual(10)
      for (let i = 0; i < ws.length; i++) {
        const w = ws[i]
        expect(w.termIndex).toBe(2)
        const opens = Date.parse(w.opensAt)
        const c = sky.crossingMs('Sun', 315, opens)
        expect(Math.abs(opens - c), `${w.stem}${w.branch} ${w.opensAt}`).toBeLessThanOrEqual(MIN_MS)
        expect(w.startDate).toBe(sky.ymdIn(c, tz))
        if (i > 0) {
          expect(sky.addDaysYmd(ws[i - 1].endDate, 1)).toBe(w.startDate)
          expect(sky.sexagenaryIndex(`${w.stem}${w.branch}`)).toBe(
            (sky.sexagenaryIndex(`${ws[i - 1].stem}${ws[i - 1].branch}`) + 1) % 60
          )
        }
      }
    })

    it(`${tz}: the day lookup agrees with the window holding the day (every day of the horizon)`, () => {
      const months = monthWindows(MONTH_HORIZON, tz)
      const years = yearWindows(MONTH_HORIZON, tz)
      for (let d = TODAY; d <= MONTH_HORIZON.end; d = sky.addDaysYmd(d, 1)) {
        const p = pillarsForLocalDateString(d, tz)
        const m = months.find((w) => w.startDate <= d && d <= w.endDate)
        const y = years.find((w) => w.startDate <= d && d <= w.endDate)
        expect(m, d).toBeDefined()
        expect(y, d).toBeDefined()
        expect(`${p.month.stem}${p.month.branch}`, `${d} month`).toBe(`${m!.stem}${m!.branch}`)
        expect(`${p.year.stem}${p.year.branch}`, `${d} year`).toBe(`${y!.stem}${y!.branch}`)
      }
    })
  }

  it('the same 節 lands on different civil dates in different zones (X1: one clock per person)', () => {
    // 大雪 2026-12-07T02:52Z is Dec 7 in Seoul and London but Dec 6 in Los Angeles.
    const seoul = monthWindows(MONTH_HORIZON, 'Asia/Seoul')[0]
    const la = monthWindows(MONTH_HORIZON, 'America/Los_Angeles')[0]
    expect(seoul.opensAt).toBe(la.opensAt)
    expect(`${seoul.stem}${seoul.branch}`).toBe('庚子')
    expect(seoul.startDate).toBe('2026-12-07')
    expect(la.startDate).toBe('2026-12-06')
  })

  it('after the table (2052-2100) the extrapolated 節 drift is measured and bounded', () => {
    // periodPillars.termInstantMs extrapolates from the 2051 row with a mean tropical year.
    // Measured on this engine: worst 2.6 min (2052), 14.8 (2060), 26.4 (2075), 39.9 (2100).
    // The bound guards against a worse extrapolation; the renderer must label any 節 after
    // 2051 as approximate (PLAN A1), which crossAlignment checks once P3 lands.
    const worstByYear: Record<number, number> = {}
    for (const y of [2052, 2060, 2075, 2100]) {
      let worst = 0
      for (const w of monthWindows({ start: `${y}-01-01`, end: `${y}-12-31` }, 'Asia/Seoul')) {
        if (Number(w.opensAt.slice(0, 4)) !== y) continue
        const opens = Date.parse(w.opensAt)
        const c = sky.crossingMs('Sun', sky.termLongitude(w.termIndex), opens)
        worst = Math.max(worst, Math.abs(opens - c) / MIN_MS)
      }
      worstByYear[y] = worst
    }
    expect(worstByYear[2052]).toBeLessThanOrEqual(5)
    expect(worstByYear[2100]).toBeLessThanOrEqual(60)
  })
})
