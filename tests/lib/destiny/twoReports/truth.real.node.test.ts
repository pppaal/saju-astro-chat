/**
 * @vitest-environment node
 *
 * What the pages say about the sky, the year and the week must hold on the days they name. Every rule
 * is checked against the positions themselves, over many made-up births.
 */
import { beforeAll, expect, it, vi } from 'vitest'
import type { ReportFacts } from '@/lib/destiny/twoReports'
import type { YearlyReport } from '@/lib/destiny/twoReports/types'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { readYear, buildYearlyReport } = await import('@/lib/destiny/twoReports')
const { houseIn } = await import('@/lib/destiny/twoReports/facts/context')
const { addDays, eachDay, workDays } = await import('@/lib/destiny/twoReports/facts/dates')
const { sweLongitudeAt } = await import('@/lib/calendar-engine/exactContacts')
const { births, CITIES, NOW, person, YEAR } = await import('./people')

const options = { year: YEAR, now: NOW }
const houseOf = (f: ReportFacts, body: 'Venus' | 'Mercury', day: string) =>
  houseIn(f.context.asc, sweLongitudeAt(body, Date.parse(`${day}T18:00:00Z`)))
const part = (r: YearlyReport, id: string) =>
  Object.values(r.versions)[0]?.parts.find((p) => p.id === id)

describeRealEphemeris('what is said about the sky holds on the days that are named', () => {
  let all: Array<{ f: ReportFacts; report: YearlyReport }>
  beforeAll(async () => {
    all = []
    for (const one of births(4711, 60)) {
      const f = await readYear(one, options)
      all.push({ f, report: buildYearlyReport(f) })
    }
  }, 170_000)

  it('counts Jupiter for work only when it stands on the career point', () => {
    let seen = 0
    for (const { f } of all) {
      const exact = f.context.astro.transits
        .filter((t) => t.body === 'Jupiter' && t.target === 'MC' && t.aspect === 'conjunction')
        .flatMap((t) => t.events.filter((e) => e.kind === 'exact').map((e) => e.date))
        .filter((d) => d.startsWith(String(YEAR)))
      const { shape, ask } = f.work
      expect(shape.signs.includes('jupiterWork')).toBe(exact.length > 0)
      expect(shape.jupiterDate).toBe(exact[0] ?? null)
      if (exact.length) seen += 1
      for (const a of ask.filter((x) => x.sky === 'jupiterCareer'))
        expect(exact.some((d) => a.from <= addDays(d, 7) && a.to >= addDays(d, -7))).toBe(true)
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('names Venus only with the days it is really there', () => {
    let seen = 0
    for (const { f } of all)
      for (const w of f.windows)
        for (const s of w.sky) {
          if (s.id !== 'venusHouse') continue
          seen += 1
          expect(eachDay(s).every((d) => houseOf(f, 'Venus', d) === s.house)).toBe(true)
          expect(houseOf(f, 'Venus', addDays(s.from, -1))).not.toBe(s.house)
          expect(houseOf(f, 'Venus', addDays(s.to, 1))).not.toBe(s.house)
        }
    expect(seen).toBeGreaterThan(20)
  })

  it('picks a day on which one of the signs of its weeks is there', () => {
    for (const { f } of all)
      for (const v of f.versions)
        for (const d of v.dates) {
          const w = f.windows[d.window]
          if (w.strength !== 'strong') continue
          const holds = w.sky.some((s) =>
            s.id === 'venusHouse'
              ? d.day.date >= s.from && d.day.date <= s.to
              : Math.abs(Date.parse(s.date) - Date.parse(d.day.date)) <= 7 * 86_400_000
          )
          expect(holds).toBe(true)
        }
  })

  it('says when Mercury is in the part of the chart it speaks of', () => {
    let seen = 0
    for (const { f, report } of all)
      for (const r of f.returns.slice(0, 1)) {
        if (r.who === 'venus') continue
        const before = part(report, 'before')
        if (!before?.why) continue
        for (const d of eachDay(r.peak)) expect(houseOf(f, 'Mercury', d)).toBe(r.who)
        const whole = r.peak.from === r.from && r.peak.to === r.to
        if (!whole) expect(before.why.plain.en).toMatch(/(from|until) [A-Z][a-z]+ \d+/i)
        seen += 1
      }
    expect(seen).toBeGreaterThan(10)
  })

  it('does not call a stretch with gaps one stretch', () => {
    let seen = 0
    for (const { f, report } of all) {
      if (!f.heavy) continue
      const { pieces } = f.heavy
      expect(pieces[0].from).toBe(f.heavy.from)
      expect(pieces[pieces.length - 1].to).toBe(f.heavy.to)
      const hard = part(report, 'hard')
      if (pieces.length > 1) {
        seen += 1
        expect(hard?.headline.en).toMatch(/on and off/i)
      } else expect(hard?.headline.en).not.toMatch(/on and off/i)
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('leaves at least five working days for asking', () => {
    for (const { f } of all)
      for (const v of f.versions)
        for (const s of v.path) if (s.rule === 'ask') expect(workDays(s)).toBeGreaterThanOrEqual(5)
  })
})

describeRealEphemeris('a career year that is already running on January 1', () => {
  it('ends with the birthday and does not start on January 1', async () => {
    // 33 on January 1: the tenth house counts until the birthday in June.
    const f = await readYear(person('1993-06-27', '07:40', 'female', CITIES[2]), options)
    expect(f.work.shape.signs).toContain('careerYear')
    expect(f.work.shape).toMatchObject({ careerFrom: null, careerUntil: '2027-06-27' })
    const why = part(buildYearlyReport(f), 'work')?.why?.plain.en ?? ''
    expect(why).toContain('until your birthday on June 27')
    expect(why).not.toContain('January 1')
  })
})

describeRealEphemeris('a Pig day in a Goat year', () => {
  const yearWhy = async (birth: string) => {
    const f = await readYear(person(birth, '10:20', 'female', CITIES[2]), options)
    expect(f.context.natal.dayBranch).toBe('亥')
    return { f, why: buildYearlyReport(f).versions.single?.top.why }
  }

  it('is a tie with one animal missing', async () => {
    for (const birth of ['1990-01-10', '1990-02-03', '1990-02-27', '1990-06-15']) {
      const { f, why } = await yearWhy(birth)
      expect(f.year.seat).toBe('apart')
      expect(why?.plain.en).toContain('Rabbit')
      expect(why?.plain.en).not.toMatch(/nothing to do|leaves that spot alone/)
      expect(why?.exact.en).toContain('trio without its middle')
    }
  })

  it('is a full trio when the Rabbit stands in the chart', async () => {
    const { f, why } = await yearWhy('1990-03-11')
    expect(f.year.seat).toBe('half')
    expect(why?.exact.en).toContain('trio')
    expect(why?.exact.en).not.toContain('half trio')
  })
})
