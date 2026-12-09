/**
 * A7: profection years switch on the civil birthday in the birth zone (G1).
 *
 * Engine part (runs now): the calendar `astro-profection` extractor writes floating ISO
 * windows (local wall clock + 'Z'); the first 10 characters are the civil date. For each
 * age the window must open on the civil birthday, the activated sign must be the
 * Ascendant's sign advanced by the age (whole-sign profection), and the lord of the
 * year must be that sign's traditional ruler. Independent source: Intl civil birth date,
 * a fresh Ascendant sign from calculateNatalChart, and a ruler table.
 *
 * D (1990-12-31 23:59 Seoul) is the G1 trap: re-zoning the floating ISO as if it were UTC
 * moves the switch to 01-01. It must print age 36 from 2026-12-31 to 2027-12-30.
 * Feb 29 documents the engine rule: in common years the age turns on Mar 1
 * (currentManAge and periodPillars use the same rule).
 *
 * Render part (LEAN+): the TIMING `Profection:` line prints the current and next windows.
 *
 * @vitest-environment node
 */
import { it, expect, vi, describe } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const sky = await import('./lib/sky')
const gates = await import('./lib/gates')
const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
const { createCache } = await import('@/lib/calendar-engine/cache')
const { default: profection } = await import('@/lib/calendar-engine/extractors/astro-profection')
const { calculateNatalChart } = await import('@/lib/astrology/foundation/astrologyService')

const NOW = new Date('2026-12-07T03:00:00Z')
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

const BIRTHS = [
  {
    id: 'A',
    birthDate: '1990-05-15',
    birthTime: '14:30',
    gender: 'female' as const,
    latitude: 37.5665,
    longitude: 126.978,
    timeZone: 'Asia/Seoul',
  },
  {
    id: 'D',
    birthDate: '1990-12-31',
    birthTime: '23:59',
    gender: 'male' as const,
    latitude: 37.5665,
    longitude: 126.978,
    timeZone: 'Asia/Seoul',
  },
  {
    id: 'Feb29',
    birthDate: '1992-02-29',
    birthTime: '10:00',
    gender: 'female' as const,
    latitude: 37.5665,
    longitude: 126.978,
    timeZone: 'Asia/Seoul',
  },
]

async function windowsOf(b: (typeof BIRTHS)[number]) {
  const { id: _id, ...input } = b
  const natal = await buildNatalContext({ ...input, now: NOW })
  const range = {
    start: '2026-01-01T00:00:00.000Z',
    end: '2028-12-31T23:59:59.999Z',
    granularity: 'day' as const,
  }
  const signals = await profection.extract({ natal, range, cache: createCache() } as never)
  return signals.map((s) => ({
    age: (s.evidence?.detail as { age: number }).age,
    sign: (s.evidence?.detail as { activatedSign: string }).activatedSign,
    lord: s.evidence?.planets?.[0],
    startDate: s.active.start.slice(0, 10),
    endDate: s.active.end.slice(0, 10),
  }))
}

/** Civil birthday of age N: the anniversary of the civil birth date (Feb 29 → Mar 1 in common years). */
function civilBirthday(birthDate: string, age: number): string {
  const [y, m, d] = birthDate.split('-').map(Number)
  return new Date(Date.UTC(y + age, m - 1, d)).toISOString().slice(0, 10)
}

describeRealEphemeris('A7: profection windows open on the civil birthday', () => {
  for (const b of BIRTHS) {
    it(`${b.id}: window starts, activated signs and lords`, async () => {
      const [y, mo, d] = b.birthDate.split('-').map(Number)
      const [h, mi] = b.birthTime.split(':').map(Number)
      // the civil birth date is the date of the birth instant in the birth zone
      expect(sky.ymdIn(sky.wallToMs(b.birthDate, b.birthTime, b.timeZone), b.timeZone)).toBe(
        b.birthDate
      )
      const chart = await calculateNatalChart({
        year: y,
        month: mo,
        date: d,
        hour: h,
        minute: mi,
        latitude: b.latitude,
        longitude: b.longitude,
        timeZone: b.timeZone,
      })
      const ascIdx = sky.SIGNS.indexOf(
        sky.signOf(chart.ascendant.longitude) as (typeof sky.SIGNS)[number]
      )
      const ws = await windowsOf(b)
      expect(ws.length).toBeGreaterThanOrEqual(3)
      for (const w of ws) {
        expect(w.startDate, `${b.id} age ${w.age}`).toBe(civilBirthday(b.birthDate, w.age))
        expect(w.endDate, `${b.id} age ${w.age} end`).toBe(civilBirthday(b.birthDate, w.age + 1))
        expect(w.sign, `${b.id} age ${w.age}`).toBe(sky.SIGNS[(ascIdx + w.age) % 12])
        expect(w.lord, `${b.id} age ${w.age}`).toBe(RULER[w.sign])
      }
    })
  }

  it('D: age 36 (house 1, Libra, lord Venus) opens 2026-12-31, not 2027-01-01', async () => {
    const ws = await windowsOf(BIRTHS[1])
    const a36 = ws.find((w) => w.age === 36)!
    expect(a36).toMatchObject({ sign: 'Libra', lord: 'Venus', startDate: '2026-12-31' })
    // the age 35 year is in force on the viewer day 2026-12-07
    const a35 = ws.find((w) => w.age === 35)!
    expect(a35.startDate <= '2026-12-07' && '2026-12-07' < a36.startDate).toBe(true)
  })

  it('Feb 29: the common-year birthday is Mar 1 (engine rule, same as currentManAge)', async () => {
    const ws = await windowsOf(BIRTHS[2])
    expect(ws.find((w) => w.age === 35)!.startDate).toBe('2027-03-01')
    expect(ws.find((w) => w.age === 36)!.startDate).toBe('2028-02-29')
  })
})

// ─── render part: the TIMING `Profection:` line (LEAN+ format v16) ───
describe.skipIf(!gates.LEAN_PLUS_DESTINY)(
  'A7 render: the Profection line switches on the civil birthday',
  () => {
    it('D prints age 35 from 2025-12-31 and next age 36 H1 Libra from 2026-12-31 (never 01-01)', async () => {
      const { buildCaseContext } = await import('./lib/contexts')
      const { parseDestiny } = await import('./lib/parseLeanPlus')
      const ctx = await buildCaseContext('D_seoul_late_zi')
      const p = parseDestiny(ctx.stableContext, ctx.dailyContext).profection
      expect(p, 'Profection line').toBeTruthy()
      expect(p!.cur).toMatchObject({ age: 35, from: '2025-12-31' })
      expect(p!.next).toMatchObject({ age: 36, house: 1, sign: 'Libra', from: '2026-12-31' })
      expect(p!.raw).not.toContain('-01-01')
    })

    it('A prints age 36 from 2026-05-15 and next age 37 from 2027-05-15', async () => {
      const { buildCaseContext } = await import('./lib/contexts')
      const { parseDestiny } = await import('./lib/parseLeanPlus')
      const ctx = await buildCaseContext('A_seoul_known')
      const p = parseDestiny(ctx.stableContext, ctx.dailyContext).profection
      expect(p!.cur).toMatchObject({ age: 36, from: '2026-05-15' })
      expect(p!.next).toMatchObject({ age: 37, from: '2027-05-15' })
    })
  }
)
