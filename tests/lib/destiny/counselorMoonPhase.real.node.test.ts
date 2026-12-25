/**
 * Counselor today's-sky moon word (calc fix 1) — on the viewer's local date of a new, first
 * quarter, full or last quarter moon the line names it with its time; every other date gets
 * waxing/waning crescent/gibbous. It must name the same dates as the calendar page.
 *
 * Instants: Meeus, Astronomical Algorithms ch. 49 (main terms), computed by a separate script with
 * no ephemeris library — not the engine's own output.
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { moonOnDate, phaseBoundaries } = await import('@/lib/calendar-engine/lunations')
const { formatTodaySkyLine } = await import('@/lib/destiny/counselorTiming')
const { buildWholeContext: buildDestinyContext } = await import('../../helpers/wholeContext')

/** N new · Q first quarter · F full · L last quarter, UTC. */
const MEEUS = `
  L 2026-12-01T06:09Z
  N 2026-12-09T00:52Z
  Q 2026-12-17T05:42Z
  F 2026-12-24T01:28Z
  L 2026-12-30T19:00Z
  N 2027-01-07T20:24Z
  Q 2027-01-15T20:34Z
  F 2027-01-22T12:17Z
  L 2027-01-29T10:56Z
  N 2027-02-06T15:56Z
  Q 2027-02-14T07:59Z
  F 2027-02-20T23:23Z
  L 2027-02-28T05:16Z
  N 2027-03-08T09:29Z
  Q 2027-03-15T16:25Z
  F 2027-03-22T10:43Z
  L 2027-03-30T00:53Z
  N 2027-04-06T23:51Z
  Q 2027-04-13T22:55Z
  F 2027-04-20T22:27Z
  L 2027-04-28T20:16Z
  N 2027-05-06T10:58Z
  Q 2027-05-13T04:42Z
  F 2027-05-20T10:59Z
  L 2027-05-28T13:57Z
  N 2027-06-04T19:40Z
  Q 2027-06-11T10:56Z
  F 2027-06-19T00:44Z
  L 2027-06-27T04:54Z
  N 2027-07-04T03:02Z
  Q 2027-07-10T18:39Z
  F 2027-07-18T15:45Z
  L 2027-07-26T16:54Z
  N 2027-08-02T10:05Z
  Q 2027-08-09T04:53Z
  F 2027-08-17T07:29Z
  L 2027-08-25T02:27Z
  N 2027-08-31T17:41Z
  Q 2027-09-07T18:30Z
  F 2027-09-15T23:03Z
  L 2027-09-23T10:21Z
  N 2027-09-30T02:36Z
  Q 2027-10-07T11:48Z
  F 2027-10-15T13:47Z
  L 2027-10-22T17:30Z
  N 2027-10-29T13:36Z
  Q 2027-11-06T08:02Z
  F 2027-11-14T03:26Z
  L 2027-11-21T00:48Z
  N 2027-11-28T03:24Z
  Q 2027-12-06T05:23Z
  F 2027-12-13T16:09Z
  L 2027-12-20T09:11Z
  N 2027-12-27T20:12Z
`
  .trim()
  .split('\n')
  .map((l) => {
    const [k, iso] = l.trim().split(' ')
    return { k: k as 'N' | 'Q' | 'F' | 'L', ms: Date.parse(iso) }
  })
const WORD = { N: 'new moon', Q: 'first quarter', F: 'full moon', L: 'last quarter' }
const BETWEEN = {
  N: 'waxing crescent',
  Q: 'waxing gibbous',
  F: 'waning gibbous',
  L: 'waning crescent',
}

// One formatter per zone: a new one per call (some 40,000 a zone) took more than 2 GB of memory.
const formats = new Map<string, Intl.DateTimeFormat>()
const localDate = (ms: number, timeZone: string) => {
  const format =
    formats.get(timeZone) ?? new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' })
  formats.set(timeZone, format)
  return format.format(ms)
}
const days = (from: string, n: number) =>
  Array.from({ length: n }, (_, i) =>
    new Date(Date.parse(`${from}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)
  )
const wordOf = (ymd: string, tz: string, locale: 'en' | 'ko' = 'en') =>
  formatTodaySkyLine({ day: ymd, moonLongitude: 0, moon: moonOnDate(ymd, tz), rows: [], locale })
    .split(', ')[1]
    .split(' · ')[0]

describeRealEphemeris('counselor moon phase word', () => {
  it.each(['America/New_York', 'Asia/Seoul', 'Pacific/Auckland'])(
    'names every principal phase on its own date and only there — %s, 13 months',
    (tz) => {
      for (const ymd of days('2026-12-02', 390)) {
        const hit = MEEUS.find((e) => localDate(e.ms, tz) === ymd)
        const got = wordOf(ymd, tz)
        if (hit)
          expect(`${ymd} ${got}`).toMatch(new RegExp(`^${ymd} ${WORD[hit.k]} at \\d\\d:\\d\\d`))
        else {
          const last = MEEUS.filter((e) => localDate(e.ms, tz) < ymd).at(-1)!
          expect(`${ymd} ${got}`).toBe(`${ymd} ${BETWEEN[last.k]}`)
        }
      }
    },
    120_000
  )

  it('the exact minute agrees with the calendar mark and with Meeus', () => {
    const tz = 'America/New_York'
    const marks = phaseBoundaries(Date.UTC(2026, 11, 1), Date.UTC(2028, 0, 1), tz).filter(
      (b) => b.phase === 'new_moon' || b.phase === 'full_moon'
    )
    expect(marks).toHaveLength(27)
    for (const b of marks) {
      expect(moonOnDate(b.date, tz)).toMatchObject({
        phase: b.phase,
        exact: { atMs: b.atMs, time: b.time },
      })
      expect(MEEUS.some((e) => Math.abs(e.ms - b.atMs) <= 3 * 60_000)).toBe(true)
    }
  })

  it('23 December 2026 in New York is a full moon, in both languages', async () => {
    const birth = {
      birthDate: '1990-05-15',
      birthTime: '14:30',
      gender: 'male' as const,
      timezone: 'America/New_York',
      latitude: 40.7128,
      longitude: -74.006,
    }
    const astro = { saju: false, astro: true }
    const line = async (d: number, lang: 'en' | 'ko', zone?: string, b = birth) => {
      const at = new Date(Date.UTC(2026, 11, d, 12))
      const { daily } = await buildDestinyContext(b, at, lang, zone, astro)
      return daily.split('\n').find((l) => /^(today's planets|오늘 행성)/.test(l)) ?? ''
    }
    expect(await line(23, 'en')).toMatch(/: Moon in Gemini, full moon at 20:28 in Cancer · /)
    expect(await line(23, 'ko')).toMatch(/: 달 쌍둥이자리, 20:28 게자리에서 보름달 · /)
    expect(await line(24, 'en')).toMatch(/: Moon in Cancer, waning gibbous · /)
    // Born in Seoul, reading in New York on the same date: the day is the viewer's, as on the calendar.
    const seoul = { ...birth, timezone: 'Asia/Seoul', latitude: 37.5665, longitude: 126.978 }
    expect(await line(23, 'en', 'America/New_York', seoul)).toMatch(
      /full moon at 20:28 \(America\/New_York\)/
    )
    expect(await line(23, 'en', 'Asia/Seoul', seoul)).toMatch(/waxing gibbous · /)
    expect(await line(24, 'en', undefined, seoul)).toMatch(/full moon at 10:28 /)
  }, 60_000)
})
