/**
 * Born in one zone, living in another. Expected dates by hand from published UTC instants:
 * Ipchun 2027 is 2027-02-04 01:46 UTC, so the evening of 3 February in New York and the morning of the 4th in Seoul.
 *
 * @vitest-environment node
 */
import { beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { buildRawExtras } = await import('@/lib/destiny/rawTables/extras')
const { loadRawPerson } = await import('@/lib/destiny/rawTables/load')
type RawPerson = import('@/lib/destiny/rawTables/load').RawPerson

// A made-up person, born in Seoul.
const PERSON = {
  ...{ birthDate: '1996-10-08', birthTime: '15:05', birthTimeUnknown: false },
  ...{ birthCityUnknown: false, sex: 'female' as const },
  ...{ timeZone: 'Asia/Seoul', latitude: 37.57, longitude: 126.98 },
}
const SOURCES = { saju: true, astro: true }
const AFTER = new Date('2027-01-01T05:01:00Z') // 00:01 in New York, 14:01 in Seoul
const BEFORE = new Date('2027-01-01T04:59:00Z') // 23:59 on New Year's Eve in New York

const load = (now: Date, viewerTimeZone: string, evidence?: 0) =>
  loadRawPerson(PERSON, { now, viewerTimeZone, sources: SOURCES, evidence })
const months = (r: RawPerson) => r.months.map((m) => m.startDate)

describeRealEphemeris('the zone where the person is now', () => {
  let away: RawPerson
  let home: RawPerson
  let today: RawPerson
  beforeAll(async () => {
    ;[away, home, today] = await Promise.all([
      load(BEFORE, 'America/New_York', 0),
      load(BEFORE, 'Asia/Seoul', 0),
      load(BEFORE, 'America/New_York'),
    ])
  }, 60_000)

  it('today and the days change at midnight there', async () => {
    expect([away.view.today, away.days[0]]).toEqual(['2026-12-31', '2026-12-31'])
    expect([home.view.today, home.days[0]]).toEqual(['2027-01-01', '2027-01-01'])
    expect((await load(AFTER, 'America/New_York', 0)).view.today).toBe('2027-01-01')
  }, 60_000)
  it('the months start on the date it is there', () => {
    expect(months(away)).toContain('2027-02-03')
    expect(months(home)).toContain('2027-02-04')
  })
  it('exact days of the slow planets are at most one day apart, and never later there', () => {
    const [a, h] = [away, home].map((r) => (r.contacts ?? []).filter((c) => c.ymd > '2027-01-05'))
    const gaps = a
      .slice(0, 30)
      .map((c, i) => (Date.parse(h[i].ymd) - Date.parse(c.ymd)) / 86_400_000)
    expect(new Set(gaps)).toEqual(new Set([0, 1]))
  })
  it('today’s version stays with the birth zone', () => {
    expect(months(today)).toContain('2027-02-04')
  })
  it('the rows a question brings follow the same clock', async () => {
    const ask = (evidence?: 0) =>
      buildRawExtras(PERSON, {
        ...{ now: BEFORE, viewerTimeZone: 'America/New_York', sources: SOURCES, evidence },
        ...{ lang: 'en' as const, texts: ['How is 2031 for me?'] },
      })
    // Ipchun 2031 is 2031-02-04 00:58 UTC.
    expect((await ask(0)).text).toContain('2031-02-03~')
    expect((await ask()).text).toContain('2031-02-04~')
  }, 60_000)
  it('and so do the exact days and the eclipses it brings', async () => {
    const at = async (place: object) =>
      (
        await buildRawExtras(PERSON, {
          ...{ now: BEFORE, sources: SOURCES, evidence: 0, lang: 'en' },
          ...{ texts: ['How is 2031 for me, and the next eclipse?'], ...place },
        })
      ).text
    const there = await at({ viewerTimeZone: 'America/New_York' })
    expect(there).toBe(
      await at({ viewerTimeZone: 'America/New_York', timeZone: 'America/New_York' })
    )
    // Greatest eclipse 2027-07-18 16:03 UTC: the 18th in New York, the 19th in Seoul.
    expect(there).toContain('2027-07-18 | penumbral lunar eclipse')
    expect(await at({ viewerTimeZone: 'Asia/Seoul' })).toContain('2027-07-19 | penumbral')
  }, 60_000)
})
