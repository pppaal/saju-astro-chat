/**
 * 평생 지도(LIFE MAP · YEAR TABLE) — 실제 천체력으로 한 사람의 대운 열 칸·생애 마디·해마다 표를
 * 고정한다(골든). 싣는 것은 계산된 사실뿐이고 판정은 없다. 대운·세운 칸이 상담사의 '지금과 다음 시기'
 * 줄과 같은 사실인지(같은 함수), 10년 전~30년 뒤 표가 과거와 미래를 다 싣는지, 시간 미상이면 하우스가
 * 빠지고 그렇다고 적는지, 사주만·점성만이 서로의 낱말을 싣지 않는지 본다.
 *
 * 전역 setup 이 swisseph 를 모킹하므로 이 파일은 unmock 하고 node 에서 돈다. native swisseph 가
 * 없으면 로컬에선 skip, CI·destiny release 게이트에선 실패(tests/helpers/realEphemeris.ts).
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { buildLifeMap, buildFarYears, formatLifeMap, buildYearDetail, yearCoveredByMonthsAhead } =
  await import('@/lib/destiny/lifeMap')
const { buildDestinyContext, counselorDayAnchor } = await import('@/lib/destiny/counselorContext')

// 2026-12-23 (Chicago) 의 기준 순간 — 상담사 컨텍스트가 쓰는 출생 tz 정오.
const NOW = counselorDayAnchor({ year: 2026, month: 12, day: 23 }, 'America/Chicago')
const MAYA = {
  birthDate: '1992-03-14',
  birthTime: '08:30',
  gender: 'female' as const,
  timeZone: 'America/Chicago',
  latitude: 30.2672,
  longitude: -97.7431,
}
const CHRIS = {
  birthDate: '1988-11-02',
  birthTime: '12:00',
  birthTimeUnknown: true,
  gender: 'male' as const,
  timeZone: 'America/Chicago',
  latitude: 41.8781,
  longitude: -87.6298,
}
const BOTH = { saju: true, astro: true }

describeRealEphemeris('life map (real ephemeris)', () => {
  it('ten-year cycles that join up, milestones on their exact dates, a past-and-future year table', async () => {
    const map = await buildLifeMap(MAYA, { now: NOW, sources: BOTH })
    const en = formatLifeMap(map, 'en')

    // 대운 열 칸 — 날짜는 이어진다(다음 칸 시작 = 앞 칸 끝 다음 날).
    expect(map.cycles.length).toBeGreaterThanOrEqual(10)
    for (let i = 1; i < map.cycles.length; i++) {
      const prev = map.cycles[i - 1]
      const next = new Date(`${prev.through}T00:00:00Z`)
      next.setUTCDate(next.getUTCDate() + 1)
      expect(map.cycles[i].from).toBe(next.toISOString().slice(0, 10))
    }
    // 생애 마디 — 정확 날짜와 이름, 그 날짜가 든 대운 칸 아래. 뜻은 싣지 않는다: 누구나 비슷한 나이에 겪는
    // 마디라, 한 줄 뜻을 주면 남남인 두 사람의 답에 같은 문장이 실렸다.
    expect(en).toContain('\n  > 2022-01-21 first Saturn return\n')
    expect(en).toContain('\n  > 2036-08-11 Uranus opposition (last pass 2037-05-29)\n')
    const marks = en.split('\n').filter((l) => l.startsWith('  > '))
    expect(marks.length).toBeGreaterThanOrEqual(8)
    for (const l of marks)
      expect(l).toMatch(/^ {2}> \d{4}-\d\d-\d\d [A-Za-z ]+(?: \(last pass \d{4}-\d\d-\d\d\))?$/)
    const saturn = map.milestones.find((m) => m.kind === 'saturn_return_1')!
    const holder = map.cycles.find((c) => c.milestones.includes(saturn))!
    expect(holder.stem + holder.branch).toBe('庚子')

    // 해마다 표 — 2016(10년 전) ~ 2056(30년 뒤), 과거와 미래 모두.
    expect(map.years[0].year).toBe(2016)
    expect(map.years[map.years.length - 1].year).toBe(2056)
    expect(map.years).toHaveLength(41)
    for (const y of map.years) {
      for (const h of [...(y.jupiter ?? []), ...(y.saturn ?? [])]) {
        expect(h).toBeGreaterThanOrEqual(1)
        expect(h).toBeLessThanOrEqual(12)
      }
      expect(y.jupiter?.length).toBeGreaterThan(0)
    }
    // 크기 예산(EN, 시간을 아는 둘 다 — 가장 긴 경우). 사실 칸은 한 줄에 관계를 다 적어 판정 꼴보다 길다.
    expect(en.length).toBeLessThan(9000)
    // EN 데이터에 한글 없음.
    expect(/[가-힣]/.test(en)).toBe(false)
  })

  it('golden rows: elements with their role, relations with their pillar, love signs; no verdict', async () => {
    const map = await buildLifeMap(MAYA, { now: NOW, sources: BOTH })
    const en = formatLifeMap(map, 'en')
    expect(en.split('\n')[0]).toBe(
      '## LIFE MAP (ten-year cycles: ages, from~through, pillar (ten gods): its elements (stem/branch, each with its role in this chart) · relations to natal year/month/day/hour · love signs; > = a life milestone (exact date; everyone meets these at about the same age))'
    )
    expect(en).toContain(
      '\n23~32 2015-04-17~2025-04-16 庚子 (Hurting Officer/Indirect Wealth): Metal balancing/Water rival · 子卯 punishment month · 子丑 union day · 子申辰 trine year,hour (Water) · home: joined, work: lightly opposed, close ties: joined, plans: joined · seat union\n'
    )
    expect(en).toContain(
      '\n33~42 2025-04-17~2035-04-16 己亥 (Companion/Direct Wealth): Earth neither/Water rival · 亥申 harm year · 亥卯 half-trine month · 亥辰 resentment hour · home: lightly opposed, work: lightly joined, plans: lightly opposed\n'
    )
    expect(en).toContain(
      '\n## YEAR TABLE (saju years from Ipchun, early February; pillar, the age they turn that year, (ten gods); the rest as in LIFE MAP; J/S = natal houses Jupiter/Saturn pass through (3→4 = enters house 4 during that year))\n'
    )
    expect(en).toContain(
      '\n2027 丁未 35 (Indirect Resource/Companion): Fire helper/Earth neither · void 未 · home: joined, work: lightly joined + opposed, close ties: opposed · seat clash · J5→6 S12\n'
    )
    expect(en).toContain(
      '\n2034 甲寅 42 (Direct Officer/Direct Officer): Wood burdening x2 · home: opposed, self: joined · partner star · J11→12 S3→4\n'
    )
    // 글로 적는 해는 앞으로 열다섯 해까지 — 표 자체는 서른 해를 센다.
    expect(en).toContain('\n2041 ')
    expect(en).not.toContain('\n2042 ')
    expect(map.years.at(-1)!.year).toBe(2056)
    expect(en.split('\n').filter((l) => /^\d{4} /.test(l))).toHaveLength(26)
    const VERDICT =
      /supportive|mixed|pressing|steady|love[+±-]|work[+±-]|home[+±-]|ideas[+±-]|weak start/
    expect(en).not.toMatch(VERDICT)
    expect(/[가-힣]/.test(en)).toBe(false)

    const ko = formatLifeMap(map, 'ko')
    expect(ko).toContain(
      '\n23~32세 2015-04-17~2025-04-16 庚子 (상관/편재): 금(용신)/수(구신) · 子卯 형 월 · 子丑 육합 일 · 子申辰 삼합 년,시 (수) · 집: 이어짐, 하는 일: 약한 부딪힘, 가까운 사이: 이어짐, 계획: 이어짐 · 일지 합\n'
    )
    expect(ko).toContain(
      '\n2027 丁未 35세 (편인/비견): 화(희신)/토(한신) · 공망 未 · 집: 이어짐, 하는 일: 가볍게 이어짐 + 맞부딪침, 가까운 사이: 맞부딪침 · 일지 충 · 목성5→6 토성12\n'
    )
    expect(ko).not.toMatch(/순함|섞임|버거움|잔잔함|(연애|일|집|계획)[+±-]/)
  })

  it('same facts on the counselor "now and next" rows as in the life map (one source)', async () => {
    const birth = {
      birthDate: MAYA.birthDate,
      birthTime: MAYA.birthTime,
      gender: MAYA.gender,
      timezone: MAYA.timeZone,
      latitude: MAYA.latitude,
      longitude: MAYA.longitude,
    }
    const ctx = await buildDestinyContext(birth, new Date(Date.UTC(2026, 11, 23, 12)), 'en')
    // stable 에 평생 지도, 본명 점성 다음·범례 앞.
    const iAstro = ctx.stable.indexOf('## ASTRO')
    const iMap = ctx.stable.indexOf('## LIFE MAP')
    const iTable = ctx.stable.indexOf('## YEAR TABLE')
    const iLegend = ctx.stable.indexOf('## LEGEND')
    expect(iAstro).toBeGreaterThan(-1)
    expect(iMap).toBeGreaterThan(iAstro)
    expect(iTable).toBeGreaterThan(iMap)
    expect(iLegend).toBeGreaterThan(iTable)
    const map = await buildLifeMap(MAYA, { now: NOW, sources: BOTH })
    expect(ctx.stable).toContain(formatLifeMap(map, 'en'))
    // 긴 표는 반합의 빠진 글자 꼬리만 뺀다. 해마다 표는 글자 관계도 빼고 영역별 한마디(와 공망)만 둔다 —
    // 나머지 사실은 글자까지 같다.
    const noAbsent = (t: string) => t.replace(/ \(\S absent\)/g, '')
    const nowRow = (head: string) =>
      noAbsent(ctx.daily.match(new RegExp(`^  ${head} \\S{2}: (.+)$`, 'm'))?.[1] ?? '-')
    const mapRow = (start: string) => ctx.stable.split('\n').find((l) => l.startsWith(start)) ?? ''
    expect(mapRow('33~42 ')).toContain(`): ${nowRow('decade')}`)
    const words = (row: string) =>
      row.replace(/ · \S{2,4} [a-z,-]+ (?:year|month|day|hour)\b[^·]*(?= ·)/g, '')
    expect(mapRow('2026 丙午 34 ')).toContain(`): ${words(nowRow('annual 2026'))} · J`)
    expect(mapRow('2027 丁未 35 ')).toContain(`): ${words(nowRow('next annual 2027'))} · J`)
    expect(mapRow('2027 丁未 35 ')).not.toMatch(/combine|clash month|half-trine/)
  })

  it('the printed year table: fifteen years ahead, up to age 70 from 45 on, never past 90 but always twelve years', async () => {
    const rows = async (birthDate: string) => {
      const map = await buildLifeMap({ ...MAYA, birthDate }, { now: NOW, sources: BOTH })
      expect(map.years.at(-1)!.year).toBe(2056)
      const lines = formatLifeMap(map, 'en')
        .split('\n')
        .filter((l) => /^\d{4} \S+ \d+ \(/.test(l))
      return [lines[0].slice(0, 4), lines.at(-1)!.slice(0, 4)]
    }
    expect(await rows('1992-03-14')).toEqual(['2016', '2041']) // 34
    expect(await rows('1981-07-08')).toEqual(['2016', '2051']) // 45: the years they may retire stay
    expect(await rows('1956-07-08')).toEqual(['2016', '2041']) // 70
    expect(await rows('1943-07-08')).toEqual(['2016', '2038']) // 83
  })

  it('a far or past decade: only the rows the printed table does not have, in the same columns', async () => {
    const opts = { now: NOW, sources: BOTH }
    const map = await buildLifeMap(MAYA, opts)
    const printed = formatLifeMap(map, 'en')
    const row = (text: string, year: number) =>
      text.split('\n').find((l) => l.startsWith(`${year} `))
    // 표 안의 십 년은 덧붙일 줄이 없다.
    const decade = (from: number) => Array.from({ length: 10 }, (_, i) => from + i)
    expect(await buildFarYears(MAYA, decade(2032), 'en', opts)).toBe('')
    // 걸친 십 년은 표에 없는 해만, 먼 십 년과 지나간 십 년은 통째로.
    const forties = await buildFarYears(MAYA, decade(2037), 'en', opts)
    expect(forties.split('\n')[0]).toBe('## YEARS ASKED ABOUT (not in YEAR TABLE; same columns)')
    expect(forties.match(/^\d{4}/gm)).toEqual(['2042', '2043', '2044', '2045', '2046'])
    const sixties = await buildFarYears(MAYA, decade(2052), 'ko', opts)
    expect(sixties.match(/^\d{4}/gm)).toHaveLength(10)
    expect(sixties).toMatch(/^2060 庚辰 68세 /m)
    const past = await buildFarYears(MAYA, decade(2005), 'en', opts)
    expect(past.match(/^\d{4}/gm)).toEqual(decade(2005).map(String))
    // 표와 같은 계산, 같은 칸 — 표를 끝까지 적으면 같은 줄이다.
    const whole = formatLifeMap({ ...map, thisYear: undefined }, 'en')
    for (const y of [2042, 2046]) expect(row(forties, y)).toBe(row(whole, y))
    expect(row(printed, 2042)).toBeUndefined()
  })

  it('birth time unknown: no houses (said so), no progressed Moon return; daeun and table still there', async () => {
    const map = await buildLifeMap(CHRIS, { now: NOW, sources: BOTH })
    expect(map.houses).toBe('time-unknown')
    expect(map.years.length).toBe(41)
    expect(map.years.every((y) => !y.jupiter && !y.saturn)).toBe(true)
    expect(map.milestones.some((m) => m.kind === 'progressed_lunar_1')).toBe(false)
    const en = formatLifeMap(map, 'en')
    expect(en).toContain('(birth time unknown: no houses)')
    expect(en).not.toMatch(/ J\d| S\d/)
    expect(en).not.toContain('J/S =')
    const ko = formatLifeMap(map, 'ko')
    expect(ko).toContain('(출생 시각 미상: 하우스 없음)')
    // 점성만 + 시간 미상: 마디는 있고 해마다 표는 없다고 적는다.
    const astro = formatLifeMap(
      await buildLifeMap(CHRIS, { now: NOW, sources: { saju: false, astro: true } }),
      'en'
    )
    expect(astro).toContain('## LIFE MILESTONES')
    expect(astro).toContain('no year table (birth time unknown: no houses)')
  })

  it('saju-only carries no astrology; astrology-only carries no saju', async () => {
    const saju = formatLifeMap(
      await buildLifeMap(MAYA, { now: NOW, sources: { saju: true, astro: false } }),
      'en'
    )
    expect(saju).toContain('## LIFE MAP')
    expect(saju).toContain('## YEAR TABLE')
    expect(saju).not.toMatch(/Jupiter|Saturn|Uranus|Chiron|house|J\d|S\d|>/)
    const astro = formatLifeMap(
      await buildLifeMap(MAYA, { now: NOW, sources: { saju: false, astro: true } }),
      'en'
    )
    expect(astro).toContain('## LIFE MILESTONES')
    expect(astro).toContain('## YEAR TABLE (calendar years')
    expect(astro).toContain('2019 27 J8→9 S9→10')
    expect(astro).not.toMatch(/[\u4e00-\u9fff]|ten god|verdict|pillar|Ipchun|daeun|partner/)
  })

  it('KO: Korean headers and words; deterministic for the same now', async () => {
    const a = formatLifeMap(await buildLifeMap(MAYA, { now: NOW, sources: BOTH }), 'ko')
    const b = formatLifeMap(await buildLifeMap(MAYA, { now: NOW, sources: BOTH }), 'ko')
    expect(a).toBe(b)
    expect(a).toContain('## 평생 표')
    expect(a).toContain('## 해마다')
    expect(a).toContain('\n  > 2022-01-21 첫 토성 회귀\n')
    // 다음 해로 옮기면 표의 창도 한 해 움직인다.
    const later = await buildLifeMap(MAYA, {
      now: counselorDayAnchor({ year: 2027, month: 1, day: 2 }, 'America/Chicago'),
      sources: BOTH,
    })
    expect(later.years[0].year).toBe(2017)
    expect(later.years[later.years.length - 1].year).toBe(2057)
  })

  it('year detail: the 12 months that start in a year, in the MONTHS AHEAD columns', () => {
    const en = buildYearDetail(MAYA, 2019, 'en', NOW)
    const lines = en.split('\n')
    expect(lines[0]).toBe(
      '## YEAR DETAIL 2019 (the months that start in 2019; same columns as MONTHS AHEAD)'
    )
    expect(lines[1]).toBe(
      'annual 己亥 (Companion/Direct Wealth) from 2019-02-03: Earth neither/Water rival · 亥申 harm year · 亥卯 half-trine month (未 absent) · 亥辰 resentment hour · home: lightly opposed, work: lightly joined, plans: lightly opposed'
    )
    const rows = lines.slice(2)
    expect(rows).toHaveLength(12)
    for (const r of rows)
      expect(r).toMatch(/^2019-\d\d-\d\d~20\d\d-\d\d-\d\d \S{2} \(.+\): [A-Z][a-z]+ [a-z]+/)
    // 달마다 끝날도 적는다 — 다음 달이 드는 날의 전날(끝을 스스로 셈한 답이 하루 어긋났다).
    for (let i = 1; i < rows.length; i++) {
      const end = new Date(`${rows[i - 1].slice(11, 21)}T00:00:00Z`)
      end.setUTCDate(end.getUTCDate() + 1)
      expect(rows[i].slice(0, 10)).toBe(end.toISOString().slice(0, 10))
    }
    expect(rows).toContain(
      '2019-05-05~2019-06-04 己巳 (Companion/Direct Resource): Earth neither/Fire helper · 巳申 union,punishment,break year · home: joined + lightly opposed'
    )
    expect(rows).toContain(
      '2019-12-07~2020-01-04 丙子 (Direct Resource/Indirect Wealth): Fire helper/Water rival · 丙壬 clash year · 子卯 punishment month · 子丑 union day · 子申辰 trine year,hour (Water) · home: joined + opposed, work: lightly opposed, close ties: joined, plans: joined · seat union'
    )
    expect(en).not.toMatch(/\[|supportive|mixed|pressing|steady/)
    expect(
      rows.filter((r) => r.includes('(Ipchun: the saju year turns; not Lunar New Year)'))
    ).toHaveLength(1)
    const ko = buildYearDetail(MAYA, 2032, 'ko', NOW)
    expect(ko.split('\n')[0]).toBe(
      '## 그해 달마다 2032 (2032년에 시작하는 달; 칸은 향후 월운과 같음)'
    )
    expect(buildYearDetail(MAYA, 2019, 'ko', NOW)).toContain(
      '\n2019-06-05~2019-07-06 庚午 (상관/편인): 금(용신)/화(희신) · 午卯 파 월 · 午丑 해,원진 일 · 공망 午 · 하는 일: 약한 부딪힘, 가까운 사이: 약한 부딪힘 · 도화\n'
    )
    // 12개월 창: 2026-12-23 에서 2027 은 이미 다 들고, 2026·2019·2031 은 아니다.
    expect(yearCoveredByMonthsAhead(2027, '2026-12-23', 'America/Chicago')).toBe(true)
    expect(yearCoveredByMonthsAhead(2026, '2026-12-23', 'America/Chicago')).toBe(false)
    expect(yearCoveredByMonthsAhead(2019, '2026-12-23', 'America/Chicago')).toBe(false)
    expect(yearCoveredByMonthsAhead(2031, '2026-12-23', 'America/Chicago')).toBe(false)
  })
})
