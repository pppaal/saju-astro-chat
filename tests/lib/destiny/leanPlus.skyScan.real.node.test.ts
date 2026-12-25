/**
 * A2 skyScan — 실제 천체력으로 정확각·정지 순간(D6·D7)을 잠근다.
 *
 *  - 정확: 그 순간 트랜짓 경도가 목표점(본명 점 ± 각)과 분 단위로 일치하고, ±1일보다 오브가 작다
 *    (오브의 국소 최소 = 정확).
 *  - 정지: 그 순간 앞뒤로 속도 부호가 바뀐다(R = +→−, D = −→+).
 *  - 날짜는 순간의 tz 민용 날짜(서울/LA 가 다를 수 있다).
 *  - 하늘 표본은 메모 — 같은 입력이면 같은 답.
 *
 * 전역 setup 이 swisseph 를 모킹하므로 unmock 하고 node 에서 돈다.
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const sky = await import('@/lib/destiny/skyScan')
const { dayStartUtcMs, addDaysYmd } = await import('@/lib/destiny/fullDate')

const HOUR = 3_600_000
const DAY = 86_400_000

describeRealEphemeris('skyScan — exact and station instants (real ephemeris)', () => {
  // D 1990-12-31 23:59 KST = 14:59Z — 본명 목성 경도는 그 순간 표본.
  const birthJd = sky.msToJd(Date.UTC(1990, 11, 31, 14, 59))

  it('D: Mercury(t) trine natal Jupiter on 2026-12-14 (Seoul) is the orb minimum to the minute', () => {
    const jupiter = sky.bodyAt('Jupiter', birthJd)!
    const from = dayStartUtcMs('2026-12-07', 'Asia/Seoul')
    const to = dayStartUtcMs(addDaysYmd('2026-12-07', 14), 'Asia/Seoul')
    const hits = sky
      .findExacts(
        'Mercury',
        [{ name: 'Jupiter', lon: jupiter.lon, varies: false }],
        from,
        to,
        'Asia/Seoul'
      )
      .filter((h) => h.aspect === 'trine')
    expect(hits.map((h) => h.ymd)).toEqual(['2026-12-14'])
    const h = hits[0]
    const orbAt = (ms: number) => {
      const s = sky.bodyAt('Mercury', sky.msToJd(ms))!
      const d1 = Math.abs(sky.signedArc(s.lon, (jupiter.lon + 120) % 360))
      const d2 = Math.abs(sky.signedArc(s.lon, (jupiter.lon - 120 + 360) % 360))
      return Math.min(d1, d2)
    }
    // 수성 하루 ~1.5° → 1분 ≈ 0.001°.
    expect(orbAt(h.instantMs)).toBeLessThan(0.002)
    expect(orbAt(h.instantMs - DAY)).toBeGreaterThan(orbAt(h.instantMs))
    expect(orbAt(h.instantMs + DAY)).toBeGreaterThan(orbAt(h.instantMs))
    expect(h.retro).toBe(false)
  })

  it('the True Node can pass a degree twice within a day; the day is still listed, once', async () => {
    // Synthetic birth 1989-07-01 07:20 Busan. In 2027 the node wobbles over the point opposite its
    // Ascendant three times: once on 11-18 and twice on 11-21. One sample a day missed the pair.
    const { calculateNatalChart } = await import('@/lib/astrology/foundation/astrologyService')
    const natal = await calculateNatalChart({
      year: 1989,
      month: 7,
      date: 1,
      hour: 7,
      minute: 20,
      latitude: 35.1796,
      longitude: 129.0756,
      timeZone: 'Asia/Seoul',
    })
    const lon = natal.ascendant.longitude
    const from = dayStartUtcMs('2027-01-01', 'Asia/Seoul')
    const to = dayStartUtcMs('2028-01-01', 'Asia/Seoul')
    const hits = sky
      .findExacts(
        sky.nodeName(),
        [{ name: 'Ascendant', lon, varies: false }],
        from,
        to,
        'Asia/Seoul'
      )
      .filter((h) => h.aspect === 'opposition')
    expect(hits.map((h) => h.ymd)).toEqual(['2027-11-18', '2027-11-21'])
    // Half-hourly scan of the same body, written out here.
    const f = (ms: number) =>
      sky.signedArc(sky.bodyAt(sky.nodeName(), sky.msToJd(ms))!.lon, (lon + 180) % 360)
    const changes: number[] = []
    for (let t = Date.UTC(2027, 10, 10); t < Date.UTC(2027, 11, 1); t += HOUR / 2) {
      if (f(t) >= 0 !== f(t + HOUR / 2) >= 0) changes.push(t)
    }
    expect(changes).toHaveLength(3)
    hits.forEach((h, i) => {
      expect(h.instantMs).toBeGreaterThanOrEqual(changes[i] - 60_000)
      expect(h.instantMs).toBeLessThanOrEqual(changes[i] + HOUR / 2 + 60_000)
    })
  })

  it('stations: Saturn turns direct 2026-12-11 (Seoul) / 2026-12-10 (LA); speed changes sign at the instant', () => {
    const from = Date.UTC(2026, 11, 1)
    const to = Date.UTC(2027, 0, 1)
    const seoul = sky.findStations('Saturn', from, to, 'Asia/Seoul')
    expect(seoul.map((s) => `${s.kind} ${s.ymd}`)).toEqual(['D 2026-12-11'])
    const la = sky.findStations('Saturn', from, to, 'America/Los_Angeles')
    expect(la.map((s) => `${s.kind} ${s.ymd}`)).toEqual(['D 2026-12-10'])
    const t = seoul[0].instantMs
    expect(sky.bodyAt('Saturn', sky.msToJd(t - HOUR))!.speed).toBeLessThan(0)
    expect(sky.bodyAt('Saturn', sky.msToJd(t + HOUR))!.speed).toBeGreaterThan(0)
  })

  it('Jupiter turns retrograde 2026-12-13 and Mars 2027-01-10 (Seoul); nodes, Sun and Moon have no stations', () => {
    const from = dayStartUtcMs('2026-12-07', 'Asia/Seoul')
    const to = dayStartUtcMs('2027-12-07', 'Asia/Seoul')
    const ju = sky.findStations('Jupiter', from, to, 'Asia/Seoul')
    expect(ju[0]).toMatchObject({ kind: 'R', ymd: '2026-12-13' })
    const t = ju[0].instantMs
    expect(sky.bodyAt('Jupiter', sky.msToJd(t - HOUR))!.speed).toBeGreaterThan(0)
    expect(sky.bodyAt('Jupiter', sky.msToJd(t + HOUR))!.speed).toBeLessThan(0)
    expect(sky.findStations('Mars', from, to, 'Asia/Seoul')[0]).toMatchObject({
      kind: 'R',
      ymd: '2027-01-10',
    })
    for (const b of ['Sun', 'Moon', sky.nodeName()])
      expect(sky.findStations(b, from, to, 'Asia/Seoul')).toEqual([])
  })

  it('a hard contact runs from the first to the last day within 3°, and every exact day lies inside', async () => {
    const { calculateNatalChart, toChart } =
      await import('@/lib/astrology/foundation/astrologyService')
    const natal = await calculateNatalChart({
      year: 1987,
      month: 2,
      date: 26,
      hour: 20,
      minute: 10,
      latitude: 37.5665,
      longitude: 126.978,
      timeZone: 'Asia/Seoul',
    })
    const side = { chart: toChart(natal), placeUnreliable: false, timeUnknown: false }
    const year = [{ from: '2027-01-01', through: '2027-12-31' }]
    const runs = sky.slowHardRunsIn(side, year, 'Asia/Seoul')
    expect(runs.map((r) => r.body)).toContain('Saturn')
    expect(runs.every((r) => r.body !== 'Jupiter')).toBe(true)
    // 이름의 각이 아니라 하늘에서 다시 잰다: 구간의 날마다 3° 안, 구간 밖의 앞뒤 이틀은 3° 밖.
    const lonOf = new Map(sky.keyTargets(side).map((t) => [t.name, t.lon]))
    const ANGLE = { conjunction: 0, square: 90, opposition: 180 } as Record<string, number>
    for (const r of runs) {
      const gap = (ymd: string) => {
        const noon = dayStartUtcMs(ymd, 'Asia/Seoul') + 12 * HOUR
        const away = Math.abs(
          sky.signedArc(sky.bodyAt(r.body, sky.msToJd(noon))!.lon, lonOf.get(r.target)!)
        )
        return Math.abs(away - ANGLE[r.aspect])
      }
      const name = `${r.body} ${r.aspect} ${r.target}`
      for (let d = addDaysYmd(r.from, 1); d < r.through; d = addDaysYmd(d, 1))
        expect(gap(d), `${name} ${d}`).toBeLessThanOrEqual(3)
      if (r.from > year[0].from) expect(gap(addDaysYmd(r.from, -2)), name).toBeGreaterThan(3)
      if (r.through < year[0].through)
        expect(gap(addDaysYmd(r.through, 2)), name).toBeGreaterThan(3)
    }
    const hard = sky
      .slowExactsIn(side, year, 'Asia/Seoul')
      .filter((h) => h.body !== 'Jupiter' && h.aspect in ANGLE)
    expect(hard.length).toBeGreaterThan(0)
    for (const h of hard)
      expect(
        runs.filter(
          (r) =>
            r.body === h.body &&
            r.aspect === h.aspect &&
            r.target === h.target &&
            r.from <= h.ymd &&
            h.ymd <= r.through
        ),
        `${h.body} ${h.aspect} ${h.target} ${h.ymd}`
      ).toHaveLength(1)
  })

  it('is deterministic (memoized series give the same hits)', () => {
    const jupiter = sky.bodyAt('Jupiter', birthJd)!
    const from = dayStartUtcMs('2026-12-07', 'Asia/Seoul')
    const to = dayStartUtcMs('2027-12-07', 'Asia/Seoul')
    const run = () =>
      sky.findExacts(
        'Saturn',
        [{ name: 'Jupiter', lon: jupiter.lon, varies: false }],
        from,
        to,
        'Asia/Seoul'
      )
    const a = run()
    sky.clearSkySeriesMemo()
    expect(run()).toEqual(a)
  })
})
