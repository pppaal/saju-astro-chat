/**
 * 커플 시기표 — 실제 계산으로 두 사람의 해마다·달마다 사실을 맞댄 표를 고정한다.
 *
 *  - COUPLE YEARS: 10년 전 ~ 30년 뒤 41줄(사주 해), 한 칸이 그 사람 혼자의 평생 지도 줄과 같은 사실.
 *  - COUPLE MONTHS: 지금 달 + 다음 12개월, 빈틈 없이 이어진 창. 칸은 운명 상담사의 향후 월운과 같은 사실.
 *  - 시간 미상 한 사람(삼주)도 표가 서고, 그 사람 칸엔 시주 관계도 하우스도 없다.
 *  - 컨텍스트: 해마다·연애의 해는 stable(캐시), 달마다는 Timing 맨 끝. 점성만이면 달력 해마다 하우스와
 *    마디만, 달마다는 없다. 친구 사이면 연애 신호도 연애의 해도 없다.
 *  - 대운 날짜는 == 시기 == 줄과 같은 날(한 데이터 안에서 어긋나지 않는다).
 *  - 턴마다 그해 달마다: 질문이 짚은 해(커플 달마다 밖)만, 결혼 '언제'처럼 해가 없으면 없음.
 *  - 턴마다 그 달의 날마다: 질문이 짚은 달의 모든 날. 칸은 그 사람 혼자의 그 달의 날마다와 같은 사실.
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
const { buildCompatCounselorContext, buildCompatCoupleMonthDays, buildCompatCoupleYearDetail } =
  await import('@/lib/compatibility/compatCounselorContext')
const {
  buildCoupleYears,
  buildCoupleMonths,
  buildCoupleYearMonths,
  coupleNatalOf,
  formatCoupleMonths,
  formatCoupleYears,
} = await import('@/lib/compatibility/coupleTimeline')
const { slowExactsIn } = await import('@/lib/destiny/skyScan')
const { formatPeriodFacts } = await import('@/lib/destiny/periodFacts')
const { buildLifeMap, buildYearDetail, formatLifeMap } = await import('@/lib/destiny/lifeMap')
const { buildMonthDays } = await import('@/lib/destiny/monthDays')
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
  }
}

const BOTH = { saju: true, astro: true }
const context = (p: ReturnType<typeof parse>, lang = 'en') =>
  buildCompatCounselorContext({
    persons: p.parsed.persons as never,
    seeds: p.seeds as never,
    viewerTz: VIEWER,
    now: NOW,
    lang,
    sources: p.sources,
    withAstro: p.sources.astro,
  })

describeRealEphemeris('couple timeline (real calculation, pinned now)', () => {
  it('COUPLE YEARS: counted thirty years ahead, printed fifteen, each part the same facts as in that person alone', async () => {
    const s = sides(parse([ANN, BEN]).seeds)
    const t = await buildCoupleYears({ a: s.lifeA, b: s.lifeB, now: NOW, sources: BOTH })
    expect(t.rows.map((y) => y.year)).toEqual(Array.from({ length: 41 }, (_, i) => 2016 + i))
    const en = formatCoupleYears(t, 'en', { love: true }).split('\n')
    const printed = en.filter((l) => /^\d{4} /.test(l)).map((l) => Number(l.slice(0, 4)))
    expect(printed).toEqual(Array.from({ length: 26 }, (_, i) => 2016 + i))
    expect(en.find((l) => l.startsWith('2023 '))).toBe(
      '2023 癸卯 | A 33 (Hurting Officer/Direct Wealth): Water balancing/Wood rival · home: lightly opposed, close ties: lightly opposed, plans: lightly joined · J7→8→9→8 S6 | B 35 (Eating God/Indirect Wealth): Water helper/Wood balancing · home: joined + lightly opposed, work: joined, close ties: opposed, plans: lightly opposed · partner star, seat clash · J4→5→6→5 S3 | pair: 卯酉 clash on the 辰酉 union'
    )
    // 한 사람의 칸은 그 사람 혼자의 평생 지도(운명 상담사가 받는 줄)와 글자까지 같다.
    for (const [who, person] of [
      ['A', s.lifeA],
      ['B', s.lifeB],
    ] as const) {
      const solo = formatLifeMap(await buildLifeMap(person, { now: NOW, sources: BOTH }), 'en')
      for (const row of t.rows.filter((r) => r.year <= 2041)) {
        const mine = solo.split('\n').find((l) => l.startsWith(`${row.year} `))!
        const facts = mine.slice(mine.indexOf('('))
        const line = en.find((l) => l.startsWith(`${row.year} `))!
        expect(line.split(' | ')[who === 'A' ? 1 : 2], `${who} ${row.year}`).toContain(facts)
      }
    }
  })

  it("COUPLE MONTHS: this month and the next 12, back to back, with each person's own facts and planets", () => {
    const s = sides(parse([ANN, BEN]).seeds)
    const months = buildCoupleMonths(TODAY, VIEWER)
    expect(months).toHaveLength(13)
    expect(months[0].from <= TODAY && TODAY <= months[0].through).toBe(true)
    expect(`${months[0].from} ${months[0].stem}${months[0].branch}`).toBe('2026-12-06 庚子')
    for (let i = 1; i < months.length; i++) {
      const prevEnd = new Date(`${months[i - 1].through}T00:00:00Z`)
      prevEnd.setUTCDate(prevEnd.getUTCDate() + 1)
      expect(prevEnd.toISOString().slice(0, 10)).toBe(months[i].from)
    }
    const y2023 = buildCoupleYearMonths(2023, VIEWER)
    expect(y2023).toHaveLength(12)
    expect(y2023.every((m) => m.from.startsWith('2023-'))).toBe(true)

    // 같은 달, 같은 사실 — 운명 상담사의 그해 달 줄(buildYearDetail)과 간지·십성·관계가 같다.
    const na = coupleNatalOf(s.a)
    const text = formatCoupleMonths({ rows: y2023, a: na, b: coupleNatalOf(s.b) }, 'en', {
      love: true,
      today: TODAY,
    })
    const brief = (t: string) => t.replace(/ \(\S absent\)/g, '')
    const solo = buildYearDetail(s.lifeA, 2023, 'en', NOW).split('\n').slice(2)
    for (const m of y2023) {
      const mine = solo.find((l) => l.includes(` ${m.stem}${m.branch} (`))!
      const facts = brief(mine.slice(mine.indexOf('): ') + 3))
      expect(facts).toBe(formatPeriodFacts(na, m.stem!, m.branch!, 'en', { brief: true }))
      expect(text).toContain(facts)
    }
  })

  it('slow planets: only the exact dates inside the rows, on the points two people can feel', async () => {
    const s = sides(parse([ANN, BEN]).seeds)
    const t = await buildCoupleYears({ a: s.lifeA, b: s.lifeB, now: NOW, sources: BOTH })
    expect(t.a.houses).toBe('ok')
    const { calculateNatalChart, toChart } =
      await import('@/lib/astrology/foundation/astrologyService')
    const chart = toChart(
      await calculateNatalChart({
        year: 1990,
        month: 5,
        date: 15,
        hour: 14,
        minute: 30,
        latitude: ANN.latitude,
        longitude: ANN.longitude,
        timeZone: ANN.timeZone,
      }),
      { withMeta: true }
    )
    const rows = buildCoupleYearMonths(2028, VIEWER)
    const known = slowExactsIn({ chart, placeUnreliable: false, timeUnknown: false }, rows, VIEWER)
    expect(known.length).toBeGreaterThan(10)
    for (const h of known) {
      expect(h.ymd >= rows[0].from && h.ymd <= rows[11].through).toBe(true)
      expect(['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']).toContain(h.body)
      expect(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Ascendant', 'MC']).toContain(h.target)
    }
    // 시각 미상이면 달·상승점·중천점을 겨누는 날짜는 없다.
    const masked = slowExactsIn({ chart, placeUnreliable: true, timeUnknown: true }, rows, VIEWER)
    expect(masked.some((h) => ['Moon', 'Ascendant', 'MC'].includes(h.target))).toBe(false)
    expect(masked.length).toBeGreaterThan(0)
  })

  it('one birth time unknown: the table stands on three pillars, with no hour and no houses for that person', async () => {
    const { seeds } = parse([ANN_TU, BEN])
    expect(seeds[0]?.timeUnknown).toBe(true)
    const s = sides(seeds)
    const t = await buildCoupleYears({ a: s.lifeA, b: s.lifeB, now: NOW, sources: BOTH })
    expect(t.rows).toHaveLength(41)
    const en = formatCoupleYears(t, 'en', { love: true })
    expect(en).toContain('\nA (birth time unknown: no houses)\n')
    const rows = en.split('\n').filter((l) => /^\d{4} /.test(l))
    expect(rows).toHaveLength(26)
    for (const l of rows) {
      const [, a, b] = l.split(' | ')
      expect(a).not.toMatch(/hour| J\d| S\d/)
      expect(b).toMatch(/ J\d.* S\d/)
    }
  })

  it('context: years and love years in the stable block, months at the end of Timing', async () => {
    const ctx = await context(parse([ANN, BEN]))
    expect(ctx.stable).toContain('\n== COUPLE YEARS ==\n')
    expect(ctx.stable).toContain('\n== COUPLE LOVE YEARS ==\n')
    expect(ctx.timing).not.toMatch(/== COUPLE (?:YEARS|LOVE YEARS)/)
    const monthsAt = ctx.timing.indexOf('== COUPLE MONTHS ==')
    expect(monthsAt).toBeGreaterThan(0)
    expect(ctx.timing.slice(monthsAt)).not.toMatch(/\n== (?!COUPLE)/)
    // 옛 원자료 '향후 월운' 줄은 없다 — 커플 달마다가 대신한다.
    expect(ctx.timing).not.toContain('months ahead (start date')
    // 지금 대운의 시작·끝은 == 시기 ==와 커플 해마다가 같은 날을 말한다.
    const daeun = ctx.timing.match(
      /A (\d+~\d+) (\S{2}) from around (\S+) · next (\S{2}) from around (\S+)/
    )
    expect(daeun, ctx.timing.slice(0, 600)).toBeTruthy()
    const [, ages, now, from, next, nextFrom] = daeun!
    expect(ctx.stable).toMatch(new RegExp(`^A ${ages} ${from}~\\S+ ${now} \\(`, 'm'))
    expect(ctx.stable).toMatch(new RegExp(`^A \\d+~\\d+ ${nextFrom}~\\S+ ${next} \\(`, 'm'))
  })

  it('context, friends: the same table without love signs, and no love years', async () => {
    const ctx = await context(parse([ANN, { ...BEN, relation: 'friend' }]))
    expect(ctx.stable).toContain('== COUPLE YEARS ==')
    expect(ctx.cachedUserContext).not.toMatch(
      /COUPLE LOVE YEARS|partner star|seat union|seat clash|peach blossom/
    )
  })

  it('context, astrology only: calendar years with houses and milestones, no month table, no saju', async () => {
    const actx = await context(parse([ANN, BEN], { saju: false, astro: true }))
    expect(actx.stable).toContain('== COUPLE YEARS ==')
    expect(actx.stable).toMatch(/^2028 \| A 38: J\S+ S\S+ \| B 40: J\S+ S\S+/m)
    expect(actx.stable).toContain('== COUPLE LOVE YEARS ==')
    expect(actx.cachedUserContext).not.toContain('COUPLE MONTHS')
    const block = actx.stable.slice(actx.stable.indexOf('== COUPLE YEARS =='))
    expect(block).not.toMatch(/[\u4e00-\u9fff]|partner star|seat |ten god|Ipchun/)
  })

  it('per-turn year detail: only a named year outside COUPLE MONTHS', async () => {
    const { seeds, sources } = parse([ANN, BEN])
    const detail = (texts: string[], lang = 'en', src = sources) =>
      buildCompatCoupleYearDetail({
        seeds: seeds as never,
        viewerTz: VIEWER,
        now: NOW,
        lang,
        sources: src,
        withAstro: src.astro,
        relation: 'lover',
        texts,
      })
    // 십 년을 통째로 물으면 두 사람의 해마다 표가 답한다 — 표에 없는 먼 십 년만 첫 두 해의 달이 온다.
    expect(await detail(['What do my forties look like for us?'])).toBe('')
    expect(await detail(['저희 40대는 어떨까요?'], 'ko')).toBe('')
    expect(
      (await detail(['What will my 70s look like with him?'])).match(/^## .*DETAIL \d+/gm)
    ).toHaveLength(2)
    const y2023 = await detail(['Why did 2023 feel so rough between us?'])
    expect(y2023.split('\n')[0]).toBe('## COUPLE YEAR DETAIL 2023')
    expect(y2023.split('\n')[2]).toMatch(/^annual 癸卯 from 2023-02-0\d \| A \(.+ \| B \(/)
    const rows2023 = y2023.split('\n').filter((l) => /^2023-\d\d-\d\d~202[34]-\d\d-\d\d /.test(l))
    expect(rows2023).toHaveLength(12)
    // 두 사람 다 자기 차트의 느린 행성 날짜를 받는다.
    expect(rows2023.some((l) => / \| A [^|]*planets /.test(l))).toBe(true)
    expect(rows2023.some((l) => / \| B [^|]*planets /.test(l))).toBe(true)
    expect(y2023).toMatch(/^at a glance · with the balancing element \([^)]+\): A .+ · B /m)
    // 해가 없는 질문은 앞 user 턴을 본다.
    expect(await detail(['And what about then?', 'Was 2023 hard for us?'])).toContain(
      '## COUPLE YEAR DETAIL 2023'
    )
    // 'when I turn 45' — A(1990) 기준 2035.
    expect(await detail(['What about when I turn 45?'])).toContain('## COUPLE YEAR DETAIL 2035')
    expect(await detail(['When is a good time for us to get married?'])).toBe('')
    // 2027 은 커플 달마다가 이미 덮는다.
    expect(await detail(['How does 2027 look for us?'])).toBe('')
    expect((await detail(['우리 2023년은 왜 그렇게 힘들었을까요?'], 'ko')).split('\n')[0]).toBe(
      '## 커플 그해 달마다 2023'
    )
    // 점성만 — 달력 달 가운데 느린 행성의 정확한 각이 있는 달만, 간지는 없다.
    const astro = await detail(['Why was 2023 rough?'], 'en', { saju: false, astro: true })
    expect(astro.split('\n')[0]).toBe('## COUPLE YEAR DETAIL 2023')
    expect(astro).toMatch(/^2023-\d\d \| A.* \| B.*$/m)
    expect(astro).not.toMatch(/[\u4e00-\u9fff]/)
  })

  it('per-turn month days: every day of the named month, each part the same facts as in that person alone', async () => {
    const p = parse([ANN, BEN])
    const days = (texts: string[], lang = 'en', src = p.sources, relation = 'lover') =>
      buildCompatCoupleMonthDays({
        seeds: p.seeds as never,
        viewerTz: VIEWER,
        now: NOW,
        lang,
        sources: src,
        withAstro: src.astro,
        relation,
        texts,
      })
    const june = (await days(['Is June 2027 a good month to move in together?'])).split('\n')
    expect(june[0]).toBe('## COUPLE MONTH DAYS 2027-06')
    // 그 달에 걸친 월주 둘, 그다음 서른 날.
    expect(june.slice(2, 4).map((l) => l.slice(0, 30))).toEqual(
      ['month 2027-05-05~2027-06-04 乙巳', 'month 2027-06-05~2027-07-06 丙午'].map((l) =>
        l.slice(0, 30)
      )
    )
    expect(june.slice(4)).toHaveLength(30)
    expect(
      june.slice(4).every((l, i) => l.startsWith(`2027-06-${String(i + 1).padStart(2, '0')} `))
    ).toBe(true)
    // 두 일지(庚辰·辛酉 → 辰酉 육합)에 함께 하는 일과 두 사람에게 같은 것은 따로 적는다.
    expect(june.find((l) => l.startsWith('2027-06-05 '))).toMatch(
      / \| pair: 卯酉 clash on the 辰酉 union$/
    )
    expect(june.find((l) => l.startsWith('2027-06-10 '))).toMatch(
      / \| both: Mercury turns retrograde$/
    )

    // 한 사람의 칸 = 그 사람 혼자의 '그 달의 날마다'(운명 상담사). 행성은 보는 사람의 시간대에 놓는다.
    const { lifeA, lifeB } = sides(p.seeds)
    for (const [who, person] of [
      ['A', lifeA],
      ['B', lifeB],
    ] as const) {
      const alone = (
        await buildMonthDays(
          { ...person, timeZone: person.timeZone! },
          [{ year: 2027, month: 6 }],
          'en',
          {
            now: NOW,
            today: TODAY,
            sources: { saju: true, astro: false },
          }
        )
      ).split('\n')
      for (const row of alone.filter((l) => /^2027-06-/.test(l))) {
        const [, ymd, facts] = /^(\S+) \S+ \S+ (\(.+)$/.exec(row)!
        const part = june
          .find((l) => l.startsWith(`${ymd} `))!
          .split(' | ')
          .find((c) => c.startsWith(`${who} `))!
        expect(part.replace(/ · planets .*$/, '')).toBe(`${who} ${facts}`)
      }
    }

    // 달을 짚지 않으면 없고, '며칠이 좋아요?'는 바로 앞 질문의 달을 이어 간다.
    expect(await days(['When should we marry?'])).toBe('')
    expect(await days(['그럼 며칠이 좋아요?', '2028년 5월에 결혼하면 어때요?'], 'ko')).toContain(
      '## 커플 그 달의 날마다 2028-05'
    )
    // 이번 달 — 지난 날과 오늘을 보는 사람의 날짜로 표시한다.
    const now = await days(['What are our best days this month?'])
    expect(now).toMatch(/^2026-12-22 Tue \(past\) /m)
    expect(now).toMatch(/^2026-12-23 Wed \(today\) /m)
    expect(now).toMatch(/^2026-12-24 Thu 壬申 /m)
    // 친구 사이면 연애 신호가 없다. 연인이면 월주 줄에만 있다(날마다에는 싣지 않는다).
    expect(june.slice(2, 4).join('\n')).toMatch(/partner star/)
    expect(june.slice(4).join('\n')).not.toMatch(/partner star|peach blossom|seat /)
    expect(await days(['How is June 2027?'], 'en', p.sources, 'friend')).not.toMatch(
      /partner star|peach blossom|seat /
    )
    // 점성만 — 행성의 정확한 각이 있는 날만, 간지는 없다. 사주만 — 행성이 없다.
    const astro = await days(['How is June 2027?'], 'en', { saju: false, astro: true })
    expect(astro).not.toMatch(/[\u4e00-\u9fff]/)
    expect(astro.split('\n').length).toBeLessThan(32)
    expect(astro).toMatch(/^2027-06-04 Fri \| both: new moon in Gemini$/m)
    const saju = await days(['How is June 2027?'], 'en', { saju: true, astro: false })
    expect(saju).not.toMatch(/planets|both:|Mercury/)
  })
})
