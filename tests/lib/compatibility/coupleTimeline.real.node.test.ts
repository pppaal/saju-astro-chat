/**
 * 커플 시기표 — 실제 계산으로 두 사람의 해마다·달마다 판정을 맞댄 표를 고정한다.
 *
 *  - COUPLE YEARS: 10년 전 ~ 30년 뒤 41줄(사주 해), 각자 평생 지도(buildLifeMap)의 해마다 판정.
 *  - COUPLE MONTHS: 지금 달 + 다음 12개월, 빈틈 없이 이어진 창.
 *  - 같은 간지면 해 칸과 달 칸이 같다(같은 판정 함수 — 표끼리 어긋나지 않는다).
 *  - 시간 미상 한 사람(삼주)도 표가 선다.
 *  - 컨텍스트: 해마다는 stable(캐시), 달마다는 Timing 맨 끝, 점성만이면 둘 다 없음.
 *  - 턴마다 그해 달마다: 질문이 짚은 해(커플 달마다 밖)만, 결혼 '언제'처럼 해가 없으면 없음.
 *
 * 전역 setup 이 swisseph 를 모킹하므로 unmock 하고 node 에서 돈다.
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { compatibilityCounselorRequestSchema } = await import('@/lib/api/zodValidation')
const { resolveCounselorSources } = await import('@/lib/destiny/counselorRequest')
const { buildPersonSeed } = await import('@/app/api/compatibility/counselor/routeSupport')
const { buildCompatCounselorContext, buildCompatCoupleYearDetail } =
  await import('@/lib/compatibility/compatCounselorContext')
const { buildCoupleYears, buildCoupleMonths, buildCoupleYearMonths } =
  await import('@/lib/compatibility/coupleTimeline')
const { collectSajuFacts } = await import('@/lib/destiny/sajuFacts')

const NOW = new Date('2026-12-23T18:00:00Z')
const TODAY = '2026-12-23'
const VIEWER = 'America/New_York'

const ANN = {
  name: 'Ann',
  date: '1990-05-15',
  time: '14:30',
  timeUnknown: false,
  gender: 'F',
  city: 'New York',
  latitude: 40.7128,
  longitude: -74.006,
  timeZone: 'America/New_York',
}
const BEN = {
  name: 'Ben',
  date: '1988-11-02',
  time: '08:10',
  timeUnknown: false,
  gender: 'M',
  city: 'Chicago',
  latitude: 41.8781,
  longitude: -87.6298,
  timeZone: 'America/Chicago',
  relation: 'lover',
}
// 시간 미상(피커가 00:00 + timeUnknown 을 보낸다).
const ANN_TU = { ...ANN, time: '00:00', timeUnknown: true }

function parse(persons: unknown[], sources = { saju: true, astro: true }, lang = 'en') {
  const parsed = compatibilityCounselorRequestSchema.parse({
    persons,
    lang,
    sources,
    userTimezone: VIEWER,
    messages: [{ role: 'user', content: 'How are we?' }],
  })
  const seeds = [
    buildPersonSeed(parsed.persons[0] as Record<string, unknown>),
    buildPersonSeed(parsed.persons[1] as Record<string, unknown>),
  ] as const
  return { parsed, seeds, sources: resolveCounselorSources(parsed) }
}

function sides(seeds: ReturnType<typeof parse>['seeds']) {
  const [a, b] = seeds
  const facts = (s: NonNullable<typeof a>) =>
    collectSajuFacts({
      birthDate: s.date,
      birthTime: s.time,
      birthTimeUnknown: s.timeUnknown,
      gender: s.gender,
      timezone: s.timeZone,
      longitude: s.longitude,
      now: NOW,
    })
  const lifePerson = (s: NonNullable<typeof a>) => ({
    birthDate: s.date,
    birthTime: s.time,
    gender: s.gender,
    timeZone: s.timeZone,
    latitude: s.latitude,
    longitude: s.longitude,
    birthTimeUnknown: s.timeUnknown,
  })
  const fa = facts(a!)
  const fb = facts(b!)
  return {
    a: { facts: fa, gender: a!.gender },
    b: { facts: fb, gender: b!.gender },
    lifeA: lifePerson(a!),
    lifeB: lifePerson(b!),
    seats: { dayA: fa.pillars.day.branch, dayB: fb.pillars.day.branch },
  }
}

describeRealEphemeris('couple timeline (real calculation, pinned now)', () => {
  it('COUPLE YEARS: ten years back to thirty ahead, the same verdict as each month of that pillar', async () => {
    const s = sides(parse([ANN, BEN]).seeds)
    expect(s.seats).toEqual({ dayA: '辰', dayB: '酉' })
    const years = await buildCoupleYears({ a: s.lifeA, b: s.lifeB, seats: s.seats, now: NOW })
    expect(years.map((y) => y.year)).toEqual(Array.from({ length: 41 }, (_, i) => 2016 + i))
    const y2023 = years.find((y) => y.year === 2023)!
    expect(`${y2023.stem}${y2023.branch}`).toBe('癸卯')
    expect([y2023.ageA, y2023.ageB]).toEqual([33, 35])
    expect(y2023.tag).toBe('pressedBoth')
    expect(y2023.seats).toContainEqual({ who: 'B', kind: 'clash' })
    expect(y2023.pair).toEqual(['tieShaken'])

    // 같은 간지의 달 칸은 해 칸과 같다 — 해마다(평생 지도)와 달마다(lifeVerdictJudge)가 한 판정.
    const months = buildCoupleMonths(s.a, s.b, TODAY, VIEWER)
    let matched = 0
    for (const m of months) {
      const y = years.find((r) => r.stem === m.stem && r.branch === m.branch)
      if (!y) continue
      matched++
      expect({
        a: m.a,
        b: m.b,
        tag: m.tag,
        seats: m.seats,
        pair: m.pair,
        commit: m.commit,
      }).toEqual({ a: y.a, b: y.b, tag: y.tag, seats: y.seats, pair: y.pair, commit: y.commit })
    }
    expect(matched).toBeGreaterThan(0)
  })

  it('COUPLE MONTHS: this month and the next 12, back to back', () => {
    const s = sides(parse([ANN, BEN]).seeds)
    const months = buildCoupleMonths(s.a, s.b, TODAY, VIEWER)
    expect(months).toHaveLength(13)
    expect(months[0].from <= TODAY && TODAY <= months[0].through).toBe(true)
    expect(`${months[0].from} ${months[0].stem}${months[0].branch}`).toBe('2026-12-06 庚子')
    for (let i = 1; i < months.length; i++) {
      const prevEnd = new Date(`${months[i - 1].through}T00:00:00Z`)
      prevEnd.setUTCDate(prevEnd.getUTCDate() + 1)
      expect(prevEnd.toISOString().slice(0, 10)).toBe(months[i].from)
    }
    const y2023 = buildCoupleYearMonths(s.a, s.b, 2023, VIEWER)
    expect(y2023).toHaveLength(12)
    expect(y2023.every((m) => m.from.startsWith('2023-'))).toBe(true)
  })

  it('one birth time unknown: the table still stands on three pillars', async () => {
    const { seeds } = parse([ANN_TU, BEN])
    expect(seeds[0]?.timeUnknown).toBe(true)
    const s = sides(seeds)
    const years = await buildCoupleYears({ a: s.lifeA, b: s.lifeB, seats: s.seats, now: NOW })
    expect(years).toHaveLength(41)
    expect(years.every((y) => y.a.tone && y.b.tone)).toBe(true)
    expect(buildCoupleMonths(s.a, s.b, TODAY, VIEWER)).toHaveLength(13)
  })

  it('context: years in the cached stable block, months at the end of Timing; astro-only has neither', async () => {
    const both = parse([ANN, BEN])
    const ctx = await buildCompatCounselorContext({
      persons: both.parsed.persons as never,
      seeds: both.seeds as never,
      viewerTz: VIEWER,
      now: NOW,
      lang: 'en',
      sources: both.sources,
      withAstro: true,
    })
    expect(ctx.stable).toContain('== COUPLE YEARS (decided in code) ==')
    expect(ctx.timing).not.toContain('== COUPLE YEARS')
    const monthsAt = ctx.timing.indexOf('== COUPLE MONTHS (decided in code) ==')
    expect(monthsAt).toBeGreaterThan(0)
    expect(ctx.timing.slice(monthsAt)).not.toMatch(/\n== (?!COUPLE)/)
    // 옛 원자료 '향후 월운' 줄은 없다 — 커플 달마다가 대신한다.
    expect(ctx.timing).not.toContain('months ahead (start date')
    const block = ctx.stable.slice(ctx.stable.indexOf('== COUPLE YEARS'))
    expect(block).toMatch(/^2023 癸卯 33\/35 both- · .*seat .*B clash.*· tie shaken/m)
    expect(block).toMatch(/^summary \(code\) · hardest \(both pressed \+ spouse seat shaken\): /m)

    const astro = parse([ANN, BEN], { saju: false, astro: true })
    const actx = await buildCompatCounselorContext({
      persons: astro.parsed.persons as never,
      seeds: astro.seeds as never,
      viewerTz: VIEWER,
      now: NOW,
      lang: 'en',
      sources: astro.sources,
      withAstro: true,
    })
    expect(actx.cachedUserContext).not.toContain('COUPLE')
  })

  it('per-turn year detail: only a named year outside COUPLE MONTHS', () => {
    const { seeds, sources } = parse([ANN, BEN])
    const detail = (texts: string[], lang = 'en', src = sources) =>
      buildCompatCoupleYearDetail({
        seeds: seeds as never,
        viewerTz: VIEWER,
        now: NOW,
        lang,
        sources: src,
        texts,
      })
    const y2023 = detail(['Why did 2023 feel so rough between us?'])
    expect(y2023.split('\n')[0]).toBe('## COUPLE YEAR DETAIL 2023 (decided in code)')
    expect(y2023.split('\n').filter((l) => /^2023-\d\d-\d\d /.test(l))).toHaveLength(12)
    expect(y2023).toMatch(/^summary \(code\) · both pressed: /m)
    // 해가 없는 질문은 앞 user 턴을 본다.
    expect(detail(['And what about then?', 'Was 2023 hard for us?'])).toContain(
      '## COUPLE YEAR DETAIL 2023'
    )
    // 'when I turn 45' — A(1990) 기준 2035.
    expect(detail(['What about when I turn 45?'])).toContain('## COUPLE YEAR DETAIL 2035')
    expect(detail(['When is a good time for us to get married?'])).toBe('')
    // 2027 은 커플 달마다가 이미 덮는다.
    expect(detail(['How does 2027 look for us?'])).toBe('')
    expect(detail(['우리 2023년은 왜 그렇게 힘들었을까요?'], 'ko').split('\n')[0]).toBe(
      '## 커플 그해 달마다 2023 (코드가 판정)'
    )
    expect(detail(['Why was 2023 rough?'], 'en', { saju: false, astro: true })).toBe('')
  })
})
