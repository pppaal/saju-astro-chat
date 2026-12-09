/**
 * 식 창 가장자리 — 월 빌드와 하루 빌드가 같은 식 신호를 실어야 한다 (실제 Swiss Ephemeris).
 *
 * 식 창은 출생 tz 민용 날짜의 정점 ±14일인데 검색은 UTC 정점 instant 기준이다. 검색 여유가
 * 14일뿐이면 정점의 민용 날짜가 UTC 날짜와 하루 어긋나는 tz 에서 창 끝날이 하루 빌드
 * (getFocusDayCell·일 화면·/api/calendar/day)의 검색 밖으로 빠져, 월 셀엔 식 신호가 있고
 * 일 화면엔 없었다(calendar-fix 리뷰 1번).
 *  - 2027-02-06 금환일식 15:59:35Z → 서울·키리티마티(UTC+14) 02-07 → 창 끝 02-21.
 *  - 2028-01-12 부분월식 04:13Z → LA·뉴욕 01-11 → 창 시작 2027-12-28.
 *
 * findEclipseImpact 만 '모든 식이 본명 태양에 합'으로 바꿔 차트와 무관하게 창 논리만 본다.
 * 식 목록·정점은 실제 천체력이고, 그 정점은 NASA 캐넌과 대조한다(LEAN+ 정확도 A5 와 같은 값).
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

vi.mock('@/lib/astrology/foundation/eclipses', async (importOriginal) => {
  const orig = await importOriginal<typeof import('@/lib/astrology/foundation/eclipses')>()
  return {
    ...orig,
    findEclipseImpact: (
      _chart: unknown,
      eclipses: import('@/lib/astrology/foundation/eclipses').Eclipse[]
    ) =>
      eclipses.map((eclipse) => ({
        eclipse,
        affectedPoint: 'Sun',
        aspectType: 'conjunction',
        orb: 0.5,
        house: 1,
        interpretation: 'synthetic',
      })),
  }
})

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { default: astroEclipseExtractor } =
  await import('@/lib/calendar-engine/extractors/astro-eclipse')
const { getEclipsesBetween } = await import('@/lib/astrology/foundation/eclipses')
const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
const { buildCalendar } = await import('@/lib/calendar-engine')

type Ctx = import('@/lib/calendar-engine/types').ExtractorContext
type Signal = import('@/lib/calendar-engine/types').ActiveSignal

/** NASA/GSFC 캐넌(Espenak) 최대식 UT1 — LEAN+ tests/accuracy A5 와 같은 값. */
const CANON = [
  { type: 'solar', kind: 'annular', ut1: '2027-02-06T15:59:35Z' },
  { type: 'lunar', kind: 'penumbral', ut1: '2027-02-20T23:12:53Z' },
  { type: 'lunar', kind: 'penumbral', ut1: '2027-07-18T16:02:58Z' },
  { type: 'solar', kind: 'total', ut1: '2027-08-02T10:06:37Z' },
  { type: 'lunar', kind: 'penumbral', ut1: '2027-08-17T07:13:45Z' },
  { type: 'lunar', kind: 'partial', ut1: '2028-01-12T04:13:03Z' },
] as const
const TWO_MIN = 120_000

const PLACES = {
  'Asia/Seoul': { latitude: 37.5665, longitude: 126.978 },
  'Pacific/Kiritimati': { latitude: 1.87, longitude: -157.43 },
  'America/Los_Angeles': { latitude: 34.0522, longitude: -118.2437 },
  'America/New_York': { latitude: 40.7128, longitude: -74.006 },
} as const
type Tz = keyof typeof PLACES
const ZONES = Object.keys(PLACES) as Tz[]

/** 2027-01 .. 2028-01 (13개월) — 6개 식의 창 시작·끝이 모두 들어간다. */
const MONTHS = Array.from({ length: 13 }, (_, i) => {
  const first = new Date(Date.UTC(2027, i, 1))
  const last = new Date(Date.UTC(2027, i + 1, 0))
  return { first: first.toISOString().slice(0, 10), last: last.toISOString().slice(0, 10) }
})

const civilDay = (utc: string, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(utc))

const shift = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** 기대값 — 넓게 뽑은 식 목록에서 직접: 정점의 출생 tz 민용 날짜 ±14일이 그날을 덮는 식. */
function expectedIds(timeZone: string, day: string): string[] {
  return getEclipsesBetween(new Date('2026-11-01T00:00:00Z'), new Date('2028-03-01T00:00:00Z'))
    .filter((e) => {
      const peak = civilDay(e.peakUtc!, timeZone)
      return shift(peak, -14) <= day && day <= shift(peak, 14)
    })
    .map((e) => `astro.eclipse.${e.date}.Sun`)
    .sort()
}

function ctx(timeZone: string, start: string, end: string): Ctx {
  return {
    natal: { input: { timeZone }, astro: { chart: {} } } as unknown as Ctx['natal'],
    range: { start, end, granularity: 'day' },
    cache: { get: () => undefined, set: () => {} },
  } as unknown as Ctx
}

const covers = (s: Signal, day: string) =>
  s.active.start.slice(0, 10) <= day && day <= s.active.end.slice(0, 10)

function daysOf(first: string, last: string): string[] {
  const out: string[] = []
  for (
    let t = Date.parse(`${first}T00:00:00Z`);
    t <= Date.parse(`${last}T00:00:00Z`);
    t += 86_400_000
  ) {
    out.push(new Date(t).toISOString().slice(0, 10))
  }
  return out
}

async function idsOn(tz: string, start: string, end: string, day: string): Promise<string[]> {
  const signals = await astroEclipseExtractor.extract(ctx(tz, start, end))
  return signals
    .filter((s) => covers(s, day))
    .map((s) => s.id)
    .sort()
}

describeRealEphemeris('astro-eclipse window edge on the real sky', () => {
  it('eclipse kinds and peaks match the NASA canon (2027 and the 2028-01-12 lunar eclipse)', () => {
    const got = getEclipsesBetween(
      new Date('2027-01-01T00:00:00Z'),
      new Date('2028-01-20T00:00:00Z')
    )
    expect(got.map((e) => `${e.type}/${e.kind}`)).toEqual(CANON.map((c) => `${c.type}/${c.kind}`))
    got.forEach((e, i) => {
      expect(e.date).toBe(CANON[i].ut1.slice(0, 10))
      expect(
        Math.abs(Date.parse(e.peakUtc!) - Date.parse(CANON[i].ut1)),
        e.date
      ).toBeLessThanOrEqual(TWO_MIN)
    })
  })

  it('the edge days the review named carry the eclipse in a single-day build', async () => {
    for (const tz of ['Asia/Seoul', 'Pacific/Kiritimati'] as const) {
      const day = '2027-02-21'
      const ids = await idsOn(tz, `${day}T00:00:00.000Z`, `${day}T23:59:59.999Z`, day)
      expect(ids, tz).toEqual(['astro.eclipse.2027-02-06.Sun', 'astro.eclipse.2027-02-20.Sun'])
    }
    for (const tz of ['America/Los_Angeles', 'America/New_York'] as const) {
      const day = '2027-12-28'
      const ids = await idsOn(tz, `${day}T00:00:00.000Z`, `${day}T23:59:59.999Z`, day)
      expect(ids, tz).toEqual(['astro.eclipse.2028-01-12.Sun'])
    }
  })

  it('every day of 2027-01..2028-01, 4 zones: month and single-day builds both match the truth', async () => {
    let edgeDays = 0
    for (const tz of ZONES) {
      for (const { first, last } of MONTHS) {
        const month = await astroEclipseExtractor.extract(
          ctx(tz, `${first}T00:00:00.000Z`, `${last}T23:59:59.999Z`)
        )
        for (const day of daysOf(first, last)) {
          const truth = expectedIds(tz, day)
          const m = month
            .filter((s) => covers(s, day))
            .map((s) => s.id)
            .sort()
          const d = await idsOn(tz, `${day}T00:00:00.000Z`, `${day}T23:59:59.999Z`, day)
          expect(m, `${tz} ${day} month`).toEqual(truth)
          expect(d, `${tz} ${day} day`).toEqual(truth)
          if (truth.length > 0 && expectedIds(tz, shift(day, 1)).length !== truth.length) edgeDays++
        }
      }
    }
    // 창 가장자리가 실제로 검사 범위 안에 있었는지(6개 식 × 4 zone 의 창 끝).
    expect(edgeDays).toBeGreaterThanOrEqual(12)
  })

  it('buildCalendar: the focus-day cell and the month cell agree on the edge days', async () => {
    const edges: Array<[Tz, string, string, string]> = [
      ['Asia/Seoul', '2027-02-21', '2027-02-01', '2027-02-28'],
      ['Pacific/Kiritimati', '2027-02-21', '2027-02-01', '2027-02-28'],
      ['America/Los_Angeles', '2027-12-28', '2027-12-01', '2027-12-31'],
      ['America/New_York', '2027-12-28', '2027-12-01', '2027-12-31'],
    ]
    for (const [tz, day, first, last] of edges) {
      const natal = await buildNatalContext({
        birthDate: '1990-05-15',
        birthTime: '06:40',
        gender: 'female',
        ...PLACES[tz],
        timeZone: tz,
        now: new Date(`${day}T12:00:00Z`),
      })
      const eclipseIds = (cells: Awaited<ReturnType<typeof buildCalendar>>) =>
        (cells.find((c) => c.datetime.slice(0, 10) === day)?.signals ?? [])
          .filter((s) => s.kind === 'eclipse')
          .map((s) => s.id)
          .sort()
      const month = await buildCalendar(
        natal,
        { start: `${first}T00:00:00.000Z`, end: `${last}T23:59:59.999Z`, granularity: 'day' },
        { includeEvidence: true }
      )
      const single = await buildCalendar(
        natal,
        { start: `${day}T00:00:00.000Z`, end: `${day}T23:59:59.999Z`, granularity: 'day' },
        { includeEvidence: true }
      )
      const m = eclipseIds(month)
      expect(m.length, `${tz} ${day} month`).toBeGreaterThan(0)
      expect(eclipseIds(single), `${tz} ${day}`).toEqual(m)
    }
  }, 240_000)
})
