/**
 * 신년 리포트 v2 — 두 시계 한 줄(CrossTimeline) 고정.
 *
 * 합성 입력 세 개(실존 인물 아님), 보는 날은 2027-01-20 로 고정:
 *  A  1994-03-12 14:20 시카고 여
 *  B  1988-11-02 LA 남, 출생시각 미상
 *  C  2000-07-21 08:05 뉴욕, 성별 기타(대운 방향 규약 없음)
 *
 * 사주 쪽(astro: false)은 천체력 없이 돈다. 수렴·분기·주요 날짜는 describeRealEphemeris —
 * native swisseph 가 없으면 로컬에선 skip, CI·release 게이트에선 실패.
 *
 * @vitest-environment node
 */
import { describe, it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildYearReportFacts, ageSegments } = await import('@/lib/destiny/yearReport/facts')
const { formatYearReportFacts } = await import('@/lib/destiny/yearReport/format')
const { buildCrossTimeline, sunAtMonthStart, seasonOfMonth } =
  await import('@/lib/destiny/yearReport/crossTimeline')
const { clearSkySeriesMemo } = await import('@/lib/destiny/skyScan')

type Input = Parameters<typeof buildYearReportFacts>[0]
type Cross = ReturnType<typeof buildCrossTimeline>

const NOW = new Date('2027-01-20T17:00:00Z')

const A: Input = {
  birthDate: '1994-03-12',
  birthTime: '14:20',
  gender: 'female',
  latitude: 41.8781,
  longitude: -87.6298,
  timezone: 'America/Chicago',
  userTimezone: 'America/Chicago',
}
const B: Input = {
  birthDate: '1988-11-02',
  birthTimeUnknown: true,
  gender: 'male',
  latitude: 34.0522,
  longitude: -118.2437,
  timezone: 'America/Los_Angeles',
  userTimezone: 'America/Los_Angeles',
}
const C: Input = {
  birthDate: '2000-07-21',
  birthTime: '08:05',
  gender: 'other',
  latitude: 40.7128,
  longitude: -74.006,
  timezone: 'America/New_York',
  userTimezone: 'America/New_York',
}

const cvRow = (c: Cross) =>
  c.meetings.convergences.map(
    (x) =>
      `${x.id} ${x.area} M${x.saju.month} ${x.from}→${x.to} @${x.anchorDate} ${x.sky.eventId} same=${x.sameTexture}`
  )

/** 어떤 사람에게나 성립해야 하는 짜임새. */
function expectWellFormed(c: Cross) {
  const months = new Map(c.saju.months.map((m) => [m.n, m]))
  const events = new Map(c.sky.events.map((e) => [e.id, e]))
  // 수렴: 같은 영역 + 사주 달 안의 날짜 + 같은 영역의 사주 관계
  for (const cv of c.meetings.convergences) {
    const m = months.get(cv.saju.month)!
    expect(cv.from >= m.from && cv.to <= m.to).toBe(true)
    expect(cv.anchorDate >= cv.from && cv.anchorDate <= cv.to).toBe(true)
    expect(cv.from >= c.asOf || cv.to >= c.asOf).toBe(true)
    expect(events.get(cv.sky.eventId)?.area).toBe(cv.area)
    expect(cv.saju.touches.length).toBeGreaterThan(0)
    for (const t of cv.saju.touches) expect(t.area).toBe(cv.area)
    expect(seasonOfMonth(cv.saju.month)).toBe(cv.season)
  }
  // 수렴 id 는 날짜 순 cv1.., 한 달·한 영역에 하나
  expect(c.meetings.convergences.map((x) => x.id)).toEqual(
    c.meetings.convergences.map((_, i) => `cv${i + 1}`)
  )
  const keys = c.meetings.convergences.map((x) => `${x.saju.month}:${x.area}`)
  expect(new Set(keys).size).toBe(keys.length)
  // 분기: rank 는 1..n 한 번씩, 지난 달 없음
  const ranks = c.meetings.divergences.map((d) => d.rank).sort((x, y) => x - y)
  expect(ranks).toEqual(ranks.map((_, i) => i + 1))
  for (const d of c.meetings.divergences) expect(d.to >= c.asOf).toBe(true)
  // 계절: 문턱 + 넷, 사주 달 셋씩, 하늘 id 는 셋 이하이고 실제 사건
  expect(c.seasons.map((s) => s.key)).toEqual(['threshold', 'spring', 'summer', 'autumn', 'winter'])
  expect(c.seasons.map((s) => s.months)).toEqual([
    [],
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
    [10, 11, 12],
  ])
  for (const s of c.seasons) {
    expect(s.skyIds.length).toBeLessThanOrEqual(3)
    for (const id of s.skyIds) expect(events.has(id)).toBe(true)
  }
  // 주요 날짜 후보: 날짜 순, 날짜당 하나, 지난 날짜 없음, kd01..
  const dates = c.keyDates.map((k) => k.date)
  expect([...dates].sort()).toEqual(dates)
  expect(new Set(dates).size).toBe(dates.length)
  for (const d of dates) expect(d >= c.asOf).toBe(true)
  expect(c.keyDates.map((k) => k.id)).toEqual(
    c.keyDates.map((_, i) => `kd${String(i + 1).padStart(2, '0')}`)
  )
  for (const k of c.keyDates)
    if (k.convergenceId)
      expect(c.meetings.convergences.some((x) => x.id === k.convergenceId)).toBe(true)
}

describe('cross-timeline helpers', () => {
  it('each saju month opens at 15° of a sign, Ipchun = 15° Aquarius', () => {
    expect(sunAtMonthStart(1)).toBe('15° Aquarius')
    expect(sunAtMonthStart(2)).toBe('15° Pisces')
    expect(sunAtMonthStart(6)).toBe('15° Cancer')
    expect(sunAtMonthStart(12)).toBe('15° Capricorn')
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(seasonOfMonth)).toEqual([
      'spring',
      'spring',
      'spring',
      'summer',
      'summer',
      'summer',
      'autumn',
      'autumn',
      'autumn',
      'winter',
      'winter',
      'winter',
    ])
  })

  it('ageSegments splits the sky window at the civil birthday', () => {
    expect(ageSegments({ y: 1994, m: 3, d: 12 }, 2027, '2027-01-01', '2028-02-05')).toEqual([
      { from: '2027-01-01', to: '2027-03-11', age: 32 },
      { from: '2027-03-12', to: '2028-02-04', age: 33 },
    ])
    // 창 안에 생일이 두 번(1월 생): 2027-01-20 과 2028-01-20
    expect(ageSegments({ y: 2000, m: 1, d: 20 }, 2027, '2027-01-01', '2028-02-05')).toEqual([
      { from: '2027-01-01', to: '2027-01-19', age: 26 },
      { from: '2027-01-20', to: '2028-01-19', age: 27 },
      { from: '2028-01-20', to: '2028-02-04', age: 28 },
    ])
  })
})

describe('buildCrossTimeline — saju only (no ephemeris)', () => {
  it('A: clocks, year frame and no made-up sky side', async () => {
    const f = await buildYearReportFacts(A, { now: NOW, astro: false })
    const c = buildCrossTimeline(f)
    expect(c.version).toBe(1)
    expect(c.asOf).toBe('2027-01-20')
    expect(c.datesTz).toBe('America/Chicago')
    expect(c.clocks).toMatchObject({
      ipchun: { date: '2027-02-03', time: '19:46' },
      lunarNewYearUs: '2027-02-06',
      seollal: '2027-02-07',
      birthday: '2027-03-12',
      solarReturn: null,
    })
    expect(c.saju.year).toMatchObject({ stem: '丁', branch: '未' })
    expect(c.saju.year.previous).toMatchObject({ stem: '丙', branch: '午' })
    expect(
      c.saju.months.map((m) => `M${m.n} ${m.stem}${m.branch} ${m.sunFrom}`).slice(0, 2)
    ).toEqual(['M1 壬寅 15° Aquarius', 'M2 癸卯 15° Pisces'])
    expect(c.lost).toEqual(['sky'])
    expect(c.meetings.convergences).toEqual([])
    expect(c.meetings.divergences).toEqual([])
    expect(c.keyDates.map((k) => [k.date, k.time ?? null, k.alsoDate ?? null])).toEqual([
      ['2027-02-03', '19:46', null],
      ['2027-02-06', null, '2027-02-07'],
    ])
    expectWellFormed(c)
  })

  it('is pure: the same facts give the same timeline', async () => {
    const f = await buildYearReportFacts(A, { now: NOW, astro: false })
    expect(JSON.stringify(buildCrossTimeline(f))).toBe(JSON.stringify(buildCrossTimeline(f)))
  })

  it('C (gender other): no single luck-cycle direction, both alternatives kept apart', async () => {
    const f = await buildYearReportFacts(C, { now: NOW, astro: false })
    const c = buildCrossTimeline(f)
    expect(c.saju.decade).toBeNull()
    expect(c.saju.decadeAlt?.length).toBe(2)
    expect(c.lost).toContain('luckCycle')
    expect(formatYearReportFacts(f, 'en', c)).not.toContain('luck cycle (background')
  })
})

describeRealEphemeris('buildCrossTimeline — 2027 (real ephemeris)', () => {
  it('A: five convergences, the profection turn and the signature', async () => {
    clearSkySeriesMemo()
    const f = await buildYearReportFacts(A, { now: NOW })
    const c = buildCrossTimeline(f)
    expect(c.lost).toEqual([])
    expect(cvRow(c)).toEqual([
      'cv1 you M1 2027-02-03→2027-03-04 @2027-02-13 tr:Saturn|trine|Ascendant same=true',
      'cv2 people M3 2027-04-04→2027-05-04 @2027-04-26 tr:Neptune|conjunction|Venus same=null',
      'cv3 making M5 2027-06-14→2027-07-06 @2027-07-01 tr:Jupiter|opposition|Mercury#2 same=false',
      'cv4 work M6 2027-07-09→2027-08-06 @2027-07-24 tr:Jupiter|trine|MC same=true',
      'cv5 work M7 2027-08-07→2027-09-02 @2027-08-19 tr:Jupiter|opposition|Saturn same=true',
    ])
    expect(
      c.sky.profection?.map((p) => `${p.from} ${p.age} H${p.house} ${p.sign} ${p.lord} ${p.area}`)
    ).toEqual(['2027-01-01 32 H9 Aries Mars making', '2027-03-12 33 H10 Taurus Venus work'])
    expect(c.clocks.solarReturn).toMatchObject({ date: '2027-03-12', time: '14:17' })
    expect(c.clocks.flags).toEqual({
      lnyNewMoonIsEclipse: true,
      eclipseInYearPillarMonth: ['2027-07-18', '2027-08-02'],
    })
    expect(c.signature.dominant).toEqual({ saju: 'fire', sky: 'water' })
    expect(c.signature.shared).toBeNull()
    // 생일(솔라 리턴)이 든 M2 는 "하늘이 조용한 달"이 아니다
    expect(c.meetings.divergences.map((d) => d.month)).not.toContain(2)
    expectWellFormed(c)

    const txt = formatYearReportFacts(f, 'en', c)
    expect(txt).toContain('## CROSS-TIMELINE')
    expect(txt).toMatch(
      /^ {2}\[cv1\] You · 2027-02-03→2027-03-04 · anchor 2027-02-13 · spring · saju M1 壬寅 pulls-together: 壬丁 combine day stem · sky \[tr:Saturn\|trine\|Ascendant\] .* sameTexture yes$/m
    )
    expect(txt).toMatch(/^ {2}\[kd01\] 2027-02-03 19:46 · saju M1 · saju: Ipchun/m)
    expect(txt).toContain('Mercury turns retrograde (still retrograde at the window end)')
    expect(txt).toContain('CANNOT SEE: nothing listed')
  })

  it('B (time unknown): no angles, houses, profection or hour pillar anywhere in the timeline', async () => {
    clearSkySeriesMemo()
    const f = await buildYearReportFacts(B, { now: NOW })
    const c = buildCrossTimeline(f)
    expect(c.lost).toEqual([
      'hourPillar',
      'ascendant',
      'mc',
      'houses',
      'profection',
      'solarReturnMoment',
      'moonExact',
      'dayPillarCertain',
    ])
    expect(c.sky.profection).toBeNull()
    expect(c.sky.slowHouses).toBeNull()
    expect(c.clocks.solarReturn).toBeNull()
    for (const e of c.sky.events) expect(['Ascendant', 'MC']).not.toContain(e.target)
    for (const e of c.sky.background.eclipses) expect(e.wsHouse).toBeNull()
    for (const m of c.saju.months) for (const t of m.touches) expect(t.pillar).not.toBe('hour')
    expect(cvRow(c)).toEqual([
      'cv1 people M3 2027-04-04→2027-05-04 @2027-04-09 tr:Neptune|opposition|Venus same=false',
      'cv2 people M4 2027-05-05→2027-06-04 @2027-05-07 tr:Uranus|trine|Venus same=true',
      'cv3 work M6 2027-07-07→2027-08-04 @2027-07-21 tr:Jupiter|trine|Saturn same=null',
      'cv4 home M8 2027-09-07→2027-10-07 @2027-09-26 tr:Saturn|trine|Moon same=true',
    ])
    // 출생 시각을 모르면 달 접촉은 근사(~)
    expect(c.sky.events.find((e) => e.id === 'tr:Saturn|trine|Moon')?.approx).toBe(true)
    expectWellFormed(c)
  })

  it('C: convergences and the birthday profection turn', async () => {
    clearSkySeriesMemo()
    const f = await buildYearReportFacts(C, { now: NOW })
    const c = buildCrossTimeline(f)
    expect(c.lost).toEqual(['luckCycle'])
    expect(cvRow(c)).toEqual([
      'cv1 work M2 2027-03-05→2027-04-03 @2027-03-05 tr:Jupiter|square|MC same=false',
      'cv2 making M3 2027-04-04→2027-05-04 @2027-04-28 tr:Uranus|conjunction|Jupiter same=null',
      'cv3 you M4 2027-05-05→2027-06-04 @2027-05-23 tr:Saturn|square|Mars same=false',
      'cv4 work M9 2027-10-10→2027-11-06 @2027-10-26 tr:Jupiter|trine|MC same=false',
      'cv5 home M10 2027-11-07→2027-12-06 @2027-11-22 tr:Jupiter|opposition|Moon same=true',
    ])
    expect(c.sky.profection?.map((p) => `${p.from} ${p.age} H${p.house} ${p.lord}`)).toEqual([
      '2027-01-01 26 H3 Venus',
      '2027-07-21 27 H4 Mars',
    ])
    expectWellFormed(c)
  })

  it('a later "now" drops past windows and past key dates', async () => {
    clearSkySeriesMemo()
    const later = new Date('2027-06-20T17:00:00Z')
    const f = await buildYearReportFacts(A, { now: later })
    const c = buildCrossTimeline(f)
    expect(c.asOf).toBe('2027-06-20')
    expect(c.meetings.convergences.every((x) => x.to >= '2027-06-20')).toBe(true)
    expect(c.keyDates.every((k) => k.date >= '2027-06-20')).toBe(true)
    expectWellFormed(c)
  })
})
