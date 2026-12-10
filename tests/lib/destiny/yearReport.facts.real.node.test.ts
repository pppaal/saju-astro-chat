/**
 * 신년 리포트(2027 丁未) 사실 — 실제 천체력으로 본 핵심 값 고정 + 결정론.
 *
 * 합성 입력 두 개(실존 인물 아님), 보는 날은 2027-01-20 로 고정:
 *  A  1994-03-12 14:20 시카고 여
 *  B  1988-11-02 LA 남, 출생시각 미상 (시주·ASC·MC·하우스·솔라 리턴 가림, 달은 출생일 범위)
 *
 * 사주 부분(astro: false)은 천체력이 필요 없어 그냥 돈다. 점성 부분과 TZ 결정론은
 * describeRealEphemeris — native swisseph 가 없으면 로컬에선 skip, CI·release 게이트에선 실패.
 *
 * @vitest-environment node
 */
import { describe, it, expect, vi, afterEach } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildYearReportFacts } = await import('@/lib/destiny/yearReport/facts')
const { formatYearReportFacts } = await import('@/lib/destiny/yearReport/format')
const { clearSkySeriesMemo } = await import('@/lib/destiny/skyScan')

type Input = Parameters<typeof buildYearReportFacts>[0]
type Facts = Awaited<ReturnType<typeof buildYearReportFacts>>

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

const pillars = (f: Facts) => f.saju.pillars.map((p) => `${p.key}:${p.stem}${p.branch}`)
const months = (f: Facts) => f.months.map((m) => `M${m.n} ${m.stem}${m.branch} ${m.startDate}`)

const savedTz = process.env.TZ
afterEach(() => {
  if (savedTz === undefined) delete process.env.TZ
  else process.env.TZ = savedTz
  vi.useRealTimers()
})

describe('buildYearReportFacts — saju (no ephemeris)', () => {
  it('A: natal pillars, the 丁未 year and its Ipchun boundaries in the reader tz', async () => {
    const f = await buildYearReportFacts(A, { now: NOW, astro: false })
    expect(f.targetYear).toBe(2027)
    expect(f.asOf).toBe('2027-01-20')
    expect(f.datesTz).toBe('America/Chicago')
    expect(f.astro).toBeNull()
    expect(f.degraded).toBe(false)
    expect(pillars(f)).toEqual(['year:甲戌', 'month:丁卯', 'day:丁酉', 'time:丁未'])
    expect(f.saju.dayMaster.stem).toBe('丁')
    expect(f.saju.voidPair).toEqual(['辰', '巳'])
    expect(f.asOfPillars.year).toMatchObject({ stem: '丙', branch: '午', sajuYear: 2026 })

    expect(f.year).toMatchObject({ sajuYear: 2027, stem: '丁', branch: '未' })
    expect(f.year.hiddenStems).toEqual(['丁', '乙', '己'])
    // 2027 입춘 = 2027-02-04 01:46 UTC → 시카고는 2월 3일 저녁.
    expect(f.year.start).toEqual({ utc: '2027-02-04T01:46:00Z', date: '2027-02-03', time: '19:46' })
    expect(f.year.end).toMatchObject({ date: '2028-02-04', time: '01:31' })
    expect(f.year.next).toEqual({ stem: '戊', branch: '申' })
    expect(f.year.previous).toEqual({ stem: '丙', branch: '午', startDate: '2026-02-03' })
    expect(f.year.lunarNewYear).toBe('2027-02-07')

    expect(f.age).toEqual({ onJan1: 32, turns: 33, birthday: '2027-03-12' })
    expect(f.luck.inForce.map((d) => `${d.stem}${d.branch} ${d.startDate}`)).toEqual([
      '癸亥 2026-03-12',
    ])
    expect(f.luck.startsInYear).toBeNull()
    expect(f.luck.nextAfter).toMatchObject({ stem: '壬', branch: '戌', startDate: '2036-03-12' })

    expect(months(f)).toEqual([
      'M1 壬寅 2027-02-03',
      'M2 癸卯 2027-03-05',
      'M3 甲辰 2027-04-04',
      'M4 乙巳 2027-05-05',
      'M5 丙午 2027-06-05',
      'M6 丁未 2027-07-07',
      'M7 戊申 2027-08-07',
      'M8 己酉 2027-09-07',
      'M9 庚戌 2027-10-08',
      'M10 辛亥 2027-11-07',
      'M11 壬子 2027-12-07',
      'M12 癸丑 2028-01-05',
    ])
    expect(f.months[11].lastDay).toBe('2028-02-03')
    for (let i = 1; i < 12; i++) {
      expect(f.months[i - 1].lastDay < f.months[i].startDate).toBe(true)
    }

    const txt = formatYearReportFacts(f, 'en')
    expect(txt).toContain(
      'starts at Ipchun (立春, Start of Spring): 2027-02-03 19:46 (UTC 2027-02-04T01:46:00Z)'
    )
    expect(txt).toContain(
      '丁未 to natal: 未戌 punishment,break year · 未卯 half-trine month (亥 absent)'
    )
    // v2: 사랑과 사람 영역은 일지(배우자궁)로 읽는다 — 성별 규약의 배우자 별 줄은 없앴다.
    expect(txt).not.toContain('partner star')
  })

  it('B (time unknown): three pillars, no hour, the day-pillar alternative, LA dates', async () => {
    const f = await buildYearReportFacts(B, { now: NOW, astro: false })
    expect(f.meta).toMatchObject({ timeUnknown: true, birthTime: null, gender: 'male' })
    expect(pillars(f)).toEqual(['year:戊辰', 'month:壬戌', 'day:辛酉'])
    const day = f.saju.pillars.find((p) => p.key === 'day')
    expect(day?.alt).toMatchObject({
      noon: '辛酉',
      alt: '壬戌',
      switchHm: '22:53',
      altBefore: false,
    })

    expect(f.year.start).toMatchObject({ date: '2027-02-03', time: '17:46' })
    // 2028 입춘은 LA 에선 2월 3일 밤 — 12번째 달의 마지막 날이 하루 당겨진다.
    expect(f.year.end).toMatchObject({ date: '2028-02-03', time: '23:31' })
    expect(f.months[11].lastDay).toBe('2028-02-02')
    expect(f.luck.inForce.map((d) => `${d.stem}${d.branch} ${d.startDate}`)).toEqual([
      '丙寅 2019-11-02',
    ])
    expect(f.luck.nextAfter).toMatchObject({ stem: '丁', branch: '卯', startDate: '2029-11-02' })

    const txt = formatYearReportFacts(f, 'en')
    expect(txt).toContain('hour unknown (three-pillar reading)')
    expect(txt).toContain('丁未 to natal: 丁壬 combine month · 未戌 punishment,break month')
    expect(txt).not.toMatch(/\bhour\b.*(combine|clash|union|punishment|harm|break)/)
  })

  it('gender other: both luck conventions are listed (the pillars differ, not only the dates)', async () => {
    const C: Input = {
      birthDate: '2000-07-21',
      birthTime: '08:05',
      gender: 'other',
      latitude: 40.7128,
      longitude: -74.006,
      timezone: 'America/New_York',
      userTimezone: 'America/New_York',
    }
    const f = await buildYearReportFacts(C, { now: NOW, astro: false })
    expect(f.meta.gender).toBe('other')
    expect(f.meta.luckConvention).toBe('male')
    expect(f.luck.inForce.map((d) => `${d.stem}${d.branch}`)).toEqual(['丙戌'])
    expect(f.luckAlt?.convention).toBe('female')
    expect(f.luckAlt?.inForce.map((d) => `${d.stem}${d.branch}`)).toEqual(['庚辰'])
    const txt = formatYearReportFacts(f, 'en')
    expect(txt).toContain('# Gender other/not given')
    expect(txt).toContain('changes the luck-cycle pillars themselves')
    expect(txt).toContain("reading A — the app's default (male) convention:")
    expect(txt).toContain('reading B — female convention:')
    expect(txt).toMatch(/daeun in force on 2027-01-01: 丙戌 ages 25~34/)
    expect(txt).toMatch(/daeun in force on 2027-01-01: 庚辰 ages 24~33/)
    expect(txt).not.toContain('partner star')
    const ko = formatYearReportFacts(f, 'ko')
    expect(ko).toContain('# 성별 기타/미입력')
    expect(ko).toContain('읽기 B — 여성 규약:')
    // 성별을 알면 다른 규약은 계산하지 않는다.
    expect((await buildYearReportFacts(A, { now: NOW, astro: false })).luckAlt).toBeNull()
  })

  it('luck-cycle timing is printed as an age and a year range, never as an exact day', async () => {
    const f = await buildYearReportFacts(A, { now: NOW, astro: false })
    const txt = formatYearReportFacts(f, 'en')
    expect(txt).toContain('daeun in force on 2027-01-01: 癸亥 ages 32~41 (since ≈2026–2027)')
    expect(txt).toContain('next 壬戌 from age 42 (≈2036–2037)')
    expect(txt).not.toContain('2026-03-12')
    expect(txt).not.toContain('2036-03-12')
  })

  it('time unknown and the start age depends on it → luck timing is marked conditional', async () => {
    const f = await buildYearReportFacts(
      {
        birthDate: '1966-04-05',
        birthTimeUnknown: true,
        gender: 'female',
        latitude: 40.7128,
        longitude: -74.006,
        timezone: 'America/New_York',
        userTimezone: 'America/New_York',
      },
      { now: NOW, astro: false }
    )
    expect(f.saju.daeunStartAlt).not.toBeNull()
    const en = formatYearReportFacts(f, 'en')
    expect(en).toContain('# luck-cycle timing depends on the birth time')
    expect(en).toMatch(/new daeun around now: 乙酉 from age 61 \(≈2027–2028 — may open/)
    expect(en).not.toMatch(/new daeun[^\n]*2027-04-05/)
    expect(formatYearReportFacts(f, 'ko')).toContain('# 대운의 때가 출생 시각에 달림')
  })

  it('both Lunar New Year dates (US calendars and Korean Seollal) and the yongsin roles of the year', async () => {
    const f = await buildYearReportFacts(A, { now: NOW, astro: false })
    expect(f.year.lunarNewYearUs).toBe('2027-02-06')
    const txt = formatYearReportFacts(f, 'en')
    expect(txt).toContain(
      'not the saju new year: calendar 2027-01-01; Lunar New Year on most US calendars (Chinese lunar calendar) 2027-02-06; Seollal (Korean Lunar New Year) 2027-02-07'
    )
    expect(txt).toMatch(
      /丁未 elements vs the yongsin line: stem 丁 Fire → [^·]+ · branch 未 Earth → /
    )
  })

  it('each month carries saju signal counts; v2 drops the lean-in / go-slow picks for the cross-timeline', async () => {
    const f = await buildYearReportFacts(A, { now: NOW, astro: false })
    const txt = formatYearReportFacts(f, 'en')
    expect(txt.match(/^ {4}signals: saju friction \d+ · cooperative \d+$/gm)).toHaveLength(12)
    expect(txt).not.toMatch(/^engine picks:/m)
    expect(txt).not.toMatch(/^saju-quiet months/m)
    // 하늘이 없으면 두 시계 절은 사주 쪽만 — 수렴은 없고, 못 보는 것에 점성 전체가 든다.
    expect(txt).toContain('## CROSS-TIMELINE')
    expect(txt).toMatch(/^CONVERGENCES .*\n {2}none — the sky side is not available this time$/m)
    expect(txt).toMatch(/^DIVERGENCES .*\n {2}none$/m)
    expect(txt).not.toContain('PERSONAL SKY EVENTS')
    expect(txt).toMatch(/^CANNOT SEE: .*the whole sky side/m)
  })

  it('targetYear moves the whole frame (2028 = 戊申)', async () => {
    const f = await buildYearReportFacts(A, { now: NOW, astro: false, targetYear: 2028 })
    expect(f.year).toMatchObject({ sajuYear: 2028, stem: '戊', branch: '申' })
    expect(f.months).toHaveLength(12)
    expect(f.months[0]).toMatchObject({ stem: '甲', branch: '寅' })
  })

  it('formats in Korean too, with no English-only section headers', async () => {
    const f = await buildYearReportFacts(B, { now: NOW, astro: false })
    const ko = formatYearReportFacts(f, 'ko')
    expect(ko).toContain('입춘')
    expect(ko).not.toContain('## LUCK CYCLE')
  })
})

describeRealEphemeris('buildYearReportFacts — sky 2027 (real ephemeris)', () => {
  it('A: solar return, ingress, eclipses and a dated Saturn transit', async () => {
    clearSkySeriesMemo()
    const f = await buildYearReportFacts(A, { now: NOW })
    expect(f.degraded).toBe(false)
    const sky = f.astro!
    expect(sky.window).toEqual({ from: '2027-01-01', toExclusive: '2028-02-05' })
    expect(sky.solarReturn).toMatchObject({ date: '2027-03-12', time: '14:17' })
    expect(sky.ingresses).toEqual([
      { body: 'Jupiter', sign: 'Virgo', date: '2027-07-25', retro: false },
    ])
    expect(sky.eclipses.map((e) => `${e.date} ${e.type}`)).toEqual([
      '2027-02-06 solar',
      '2027-02-20 lunar',
      '2027-07-18 lunar',
      '2027-08-02 solar',
      '2027-08-17 lunar',
      '2028-01-11 lunar',
      '2028-01-26 solar',
    ])
    const aug2 = sky.eclipses.find((e) => e.date === '2027-08-02')!
    expect(aug2.contacts).toEqual([
      expect.objectContaining({ point: 'Ascendant', aspect: 'conjunction' }),
    ])
    const satAsc = sky.transits.find(
      (t) => t.body === 'Saturn' && t.target === 'Ascendant' && t.aspect === 'trine'
    )!
    expect(satAsc.events.filter((e) => e.kind === 'exact').map((e) => e.date)).toEqual([
      '2027-02-13',
    ])
    expect(sky.stations).toContainEqual({ body: 'Mercury', kind: 'R', date: '2027-02-09' })
    // 모든 날짜는 창 안.
    for (const t of sky.transits)
      for (const e of t.events) {
        expect(e.date >= sky.window.from && e.date < sky.window.toExclusive).toBe(true)
      }
  })

  it('B (time unknown): no angles, houses or solar return; the Moon is a range', async () => {
    clearSkySeriesMemo()
    const f = await buildYearReportFacts(B, { now: NOW })
    const sky = f.astro!
    const names = sky.natal.points.map((p) => p.name)
    expect(names).not.toContain('Ascendant')
    expect(names).not.toContain('MC')
    expect(names).not.toContain('Moon')
    expect(sky.natal.points.every((p) => p.house === null)).toBe(true)
    expect(sky.natal.moonRange).not.toBeNull()
    expect(sky.solarReturn).toBeNull()
    expect(sky.moonArc.length).toBeGreaterThan(0)
    for (const t of sky.transits) expect(['Ascendant', 'MC', 'Moon']).not.toContain(t.target)
    for (const e of sky.eclipses) {
      expect(e.house).toBeNull()
      for (const c of e.contacts) expect(['Ascendant', 'MC', 'Moon']).not.toContain(c.point)
    }
    const txt = formatYearReportFacts(f, 'en')
    // 맨 위 마스크 안내 줄과 '못 보는 것' 줄은 'ASC, MC' 를 이름으로 부르므로 그 줄들은 뺀다.
    const astroPart = txt
      .slice(txt.indexOf('## ASTRO NATAL'))
      .split('\n')
      .filter((l) => !l.startsWith('CANNOT SEE:'))
      .join('\n')
    expect(astroPart.length).toBeGreaterThan(100)
    expect(astroPart).not.toMatch(/\bASC\b|\bMC\b|\bDSC\b|\bIC\b| H\d|\bhouses? \d/)
    expect(txt).toContain('solar return 2027: not listed (birth time unknown')
    expect(txt).toMatch(/^CANNOT SEE: hour pillar, rising sign \(ASC\), MC, houses, profection/m)
  })

  it('is deterministic across server time zones (UTC vs America/Los_Angeles)', async () => {
    const run = async (tz: string) => {
      process.env.TZ = tz
      clearSkySeriesMemo()
      return [
        JSON.stringify(await buildYearReportFacts(A, { now: NOW })),
        JSON.stringify(await buildYearReportFacts(B, { now: NOW })),
      ]
    }
    const utc = await run('UTC')
    expect(new Date('2027-01-01T03:00:00Z').getHours()).toBe(3)
    const la = await run('America/Los_Angeles')
    // TZ 가 실제로 바뀌었는지 확인(바뀌지 않았다면 이 비교는 아무것도 증명하지 못한다).
    expect(new Date('2027-01-01T03:00:00Z').getHours()).toBe(19)
    expect(la).toEqual(utc)
  })

  it('never reads the wall clock: a far-off system time changes nothing', async () => {
    clearSkySeriesMemo()
    const base = JSON.stringify(await buildYearReportFacts(A, { now: NOW }))
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2033-09-09T09:09:09Z'))
    clearSkySeriesMemo()
    const shifted = JSON.stringify(await buildYearReportFacts(A, { now: NOW }))
    vi.useRealTimers()
    expect(shifted).toBe(base)
  })
})
