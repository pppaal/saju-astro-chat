/**
 * @vitest-environment node
 *
 * One list of days: the walk through the site calendar with the longer list, late in the year, under 19.
 * The rules of the list are checked on many people in ./many.
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { readYear, readYearWithCalendar } = await import('@/lib/destiny/twoReports')
const { eachDay } = await import('@/lib/destiny/twoReports/facts/dates')
const { extraPicksOf, namedDays, namedDaysOfText, picksOf } =
  await import('@/lib/destiny/twoReports/facts/picks')
const { A, B, births, NOW, YEAR, YOUNG } = await import('./people')

const options = { year: YEAR, now: NOW }
const ALL = eachDay({ from: '2027-01-01', to: '2027-12-31' })
/** Two days in eleven are easy days, others for every person. */
const easyOf = (seed: number) => new Set(ALL.filter((_, i) => (i * 7 + seed) % 11 < 2))

describeRealEphemeris('the site calendar, month by month', () => {
  it('leads to the same days as the whole year at once, and no good day is an easy day', async () => {
    for (const [seed, who] of [A, B, ...births(20261224, 4)].entries()) {
      const easy = easyOf(seed)
      const whole = await readYear(who, { ...options, easyDays: easy })
      const asked: string[] = []
      const lazy = await readYearWithCalendar(
        who,
        options,
        async (month) => {
          asked.push(month)
          return new Set([...easy].filter((d) => d.startsWith(month)))
        },
        namedDaysOfText
      )
      expect(new Set(asked).size).toBe(asked.length)
      expect(lazy.versions.map((v) => v.path)).toEqual(whole.versions.map((v) => v.path))
      expect(namedDaysOfText(lazy)).toEqual(namedDaysOfText(whole))
      expect(namedDaysOfText(lazy)).toEqual(expect.arrayContaining(namedDays(lazy)))
      expect(namedDaysOfText(lazy).filter((d) => easy.has(d))).toEqual([])
    }
  }, 60_000)
})

describeRealEphemeris('late in the year and under 19', () => {
  it('names no day that is over in a longer text', async () => {
    const now = new Date('2027-07-20T18:00:00Z')
    const f = await readYear(A, { year: YEAR, now })
    const extra = f.versions.flatMap((v) => extraPicksOf(f, v))
    expect(extra.length).toBeGreaterThan(0)
    expect(extra.filter((d) => d.date < f.context.today)).toEqual([])
  }, 30_000)

  it('has no day to meet somebody and no extra day under 19', async () => {
    const f = await readYear(YOUNG, options)
    const picks = picksOf(f, f.versions[0])
    expect(picks).toMatchObject({ main: null, meet: [] })
    expect(picks.mainAsk).not.toBeNull()
    expect(extraPicksOf(f, f.versions[0])).toEqual([])
  }, 30_000)
})
