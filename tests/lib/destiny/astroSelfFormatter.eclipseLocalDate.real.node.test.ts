/**
 * 상담사 '[Upcoming Eclipses]' 날짜 = 캘린더 식 셀의 정점 날짜 (실제 Swiss Ephemeris).
 *
 * 캘린더(astro-eclipse 추출기)는 식 정점을 출생 tz 민용 날짜에 둔다. 상담사 컨텍스트는
 * UTC 날짜(eclipse.date)를 적어, 서울 사용자에게 2027-02-06T15:59:35Z 금환일식을 캘린더는
 * 02-07, 상담사는 02-06 으로 말했다. 2027-07-18T16:02Z 반영월식도 서울은 07-19
 * (calendar-fix 리뷰 2번).
 *
 * 줄 형식은 보지 않고 날짜와 접촉만 본다 — LEAN+ 의 새 줄 형식(eclipseRows)에서도 그대로 통한다.
 *
 * 본명 차트는 골든 R16(1997-03-21 14:30 서울)에서 태양을 02-06 금환일식 경도에, 달을
 * 07-18 반영월식 경도에 옮긴 미끼 차트 — 두 식이 반드시 합으로 찍힌다.
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { calculateNatalChart, toChart } = await import('@/lib/astrology/foundation/astrologyService')
const { formatAstroSelf } = await import('@/lib/destiny/astroSelfFormatter')
const { getEclipsesBetween } = await import('@/lib/astrology/foundation/eclipses')
const { default: astroEclipseExtractor } =
  await import('@/lib/calendar-engine/extractors/astro-eclipse')

type Chart = import('@/lib/astrology/foundation/types').Chart
type Ctx = import('@/lib/calendar-engine/types').ExtractorContext

const R16 = {
  year: 1997,
  month: 3,
  date: 21,
  hour: 14,
  minute: 30,
  latitude: 37.5665,
  longitude: 126.978,
  timeZone: 'Asia/Seoul',
}
const NOW = new Date('2027-01-15T03:00:00.000Z')

async function baitChart(): Promise<Chart> {
  const chart = toChart(await calculateNatalChart(R16))
  const [annular] = getEclipsesBetween(
    new Date('2027-02-01T00:00:00Z'),
    new Date('2027-02-10T00:00:00Z')
  )
  const [lunar] = getEclipsesBetween(
    new Date('2027-07-15T00:00:00Z'),
    new Date('2027-07-25T00:00:00Z')
  )
  expect(annular.peakUtc?.slice(0, 16)).toBe('2027-02-06T15:59')
  expect(lunar.peakUtc?.slice(0, 16)).toBe('2027-07-18T16:02')
  return {
    ...chart,
    planets: chart.planets.map((p) =>
      p.name === 'Sun'
        ? { ...p, longitude: annular.longitude }
        : p.name === 'Moon'
          ? { ...p, longitude: lunar.longitude }
          : p
    ),
  }
}

function eclipseLines(out: string): string[] {
  const i = out.indexOf('[Upcoming Eclipses')
  return i < 0 ? [] : out.slice(i).split('\n\n')[0].split('\n').slice(1)
}

const CASES = [
  { tz: 'Asia/Seoul', sun: '2027-02-07', moon: '2027-07-19' },
  { tz: 'Pacific/Kiritimati', sun: '2027-02-07', moon: '2027-07-19' },
  { tz: 'America/Los_Angeles', sun: '2027-02-06', moon: '2027-07-18' },
  { tz: 'Europe/London', sun: '2027-02-06', moon: '2027-07-18' },
] as const

describeRealEphemeris('counselor eclipse dates follow the birth-tz civil date', () => {
  for (const { tz, sun, moon } of CASES) {
    it(`${tz}: counselor line date = calendar peak cell (${sun}, ${moon})`, async () => {
      const chart = await baitChart()
      const out = await formatAstroSelf({
        chart,
        latitude: R16.latitude,
        longitude: R16.longitude,
        timeZone: tz,
        now: NOW,
        includeLunarReturn: false,
      })
      const lines = eclipseLines(out)
      expect(lines).toContainEqual(
        expect.stringMatching(new RegExp(`^일식 ${sun} .*\\bconjunction Sun\\b`))
      )
      expect(lines).toContainEqual(
        expect.stringMatching(new RegExp(`^월식 ${moon} .*\\bconjunction Moon\\b`))
      )

      // 같은 차트·같은 tz 의 캘린더 추출기 정점 날짜와 같다.
      const signals = await astroEclipseExtractor.extract({
        natal: { input: { timeZone: tz }, astro: { chart } } as unknown as Ctx['natal'],
        range: {
          start: '2027-01-15T00:00:00.000Z',
          end: '2027-08-31T23:59:59.999Z',
          granularity: 'day',
        },
        cache: { get: () => undefined, set: () => {} },
      } as unknown as Ctx)
      const peakOf = (id: string) => signals.find((s) => s.id === id)?.active.peak.slice(0, 10)
      expect(peakOf('astro.eclipse.2027-02-06.Sun')).toBe(sun)
      expect(peakOf('astro.eclipse.2027-07-18.Moon')).toBe(moon)
      // KO 신호 문구도 같은 날짜로 시작한다(UTC 날짜 아님).
      expect(signals.find((s) => s.id === 'astro.eclipse.2027-02-06.Sun')?.korean).toMatch(
        new RegExp(`^${sun} 금환일식 — `)
      )
    })
  }
})
