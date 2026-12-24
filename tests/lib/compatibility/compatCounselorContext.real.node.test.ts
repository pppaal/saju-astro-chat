/**
 * 궁합 상담사 컨텍스트 (LEAN+ track B) — 라우트가 부르는 buildCompatCounselorContext 를 실제
 * 천체력으로 돌려 합성 데모 쌍 P1·P2 의 행을 잠근다. 시계는 2026-12-07T03:00Z 로 고정.
 *
 *  P1: 1990-05-15 14:30 서울 여 × 1988-11-02 08:10 부산 남, 보는 사람 서울 — 둘 다 시각 앎.
 *  P2: 1995-03-10 LA 여(시각·도시 미상, 피커가 00:00 + timeUnknown 전송) × 1992-07-21 19:45
 *      런던 남, 보는 사람 LA.
 *
 * 확인하는 것:
 *  - C1 == Natal core ==: 기둥·해·달·수성·금성·화성·상승점(사인만, 시각·장소를 알면 하우스),
 *    시간 미상 쪽 달은 '~' 범위 + 정오 값, 상승점 미상,
 *    참여자 줄은 00:00 대신 'time unknown', [Meta] 일주 대안(22:53 이후면 辛丑), [FIXED] 음양.
 *  - C2~C7 == Timing ==: 한 시계 머리줄, 대운(시작일·다음), 세운·월운(지금·다음), 일·월식 5건,
 *    느린 트랜짓·정확각, 정지 줄 1번, 맨 끝 커플 달마다 13줄(지금 달 + 12개월).
 *  - 원자료만: 판정은 맨 앞 총점 블록 하나뿐(커플 표에도 없다), 옛 '(this year: …)' 풀이 없음, 모든
 *    날짜는 YYYY-MM-DD.
 *  - 구조: cachedUserContext = stable + '\n' + timing (Timing 이 맨 끝), 같은 입력 → 같은 바이트.
 *  - 라벨 대응: 프롬프트(ko/en)가 이름으로 가리키는 블록 라벨은 컨텍스트에 실제로 있다.
 *
 * 전역 setup 이 swisseph 를 모킹하므로 unmock 하고 node 에서 돈다.
 *
 * @vitest-environment node
 */
import '../../helpers/rulesForm'
import { it, expect, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { compatibilityCounselorRequestSchema } = await import('@/lib/api/zodValidation')
const { resolveCounselorSources } = await import('@/lib/destiny/counselorRequest')
const { buildPersonSeed } = await import('@/app/api/compatibility/counselor/routeSupport')
const { buildCompatCounselorContext } = await import('@/lib/compatibility/compatCounselorContext')
const { wholeCoupleContext } = await import('../../helpers/wholeContext')
const { buildCompatibilityCounselorPrompt } =
  await import('@/lib/prompts/compatibilityCounselorPrompt')

const NOW = new Date('2026-12-07T03:00:00Z')

const P1 = {
  userTimezone: 'Asia/Seoul',
  persons: [
    {
      date: '1990-05-15',
      time: '14:30',
      timeUnknown: false,
      gender: 'F',
      city: 'Seoul',
      latitude: 37.5665,
      longitude: 126.978,
      timeZone: 'Asia/Seoul',
    },
    {
      date: '1988-11-02',
      time: '08:10',
      timeUnknown: false,
      gender: 'M',
      city: 'Busan',
      latitude: 35.1796,
      longitude: 129.0756,
      timeZone: 'Asia/Seoul',
      relation: 'lover',
    },
  ],
}
const P2 = {
  userTimezone: 'America/Los_Angeles',
  persons: [
    {
      date: '1995-03-10',
      time: '00:00',
      timeUnknown: true,
      gender: 'F',
      city: '',
      timeZone: 'America/Los_Angeles',
    },
    {
      date: '1992-07-21',
      time: '19:45',
      timeUnknown: false,
      gender: 'M',
      city: 'London',
      latitude: 51.5074,
      longitude: -0.1278,
      timeZone: 'Europe/London',
      relation: 'lover',
    },
  ],
}

async function build(pair: typeof P1, lang: 'en' | 'ko' = 'en', now: Date = NOW) {
  const parsed = compatibilityCounselorRequestSchema.parse({
    persons: pair.persons,
    lang,
    sources: { saju: true, astro: true },
    userTimezone: pair.userTimezone,
    messages: [{ role: 'user', content: 'How are we?' }],
  })
  const sources = resolveCounselorSources(parsed)
  const seeds = [
    buildPersonSeed(parsed.persons[0] as Record<string, unknown>),
    buildPersonSeed(parsed.persons[1] as Record<string, unknown>),
  ] as const
  return buildCompatCounselorContext({
    persons: parsed.persons as never,
    seeds: seeds as never,
    viewerTz: pair.userTimezone,
    now,
    lang,
    sources,
    withAstro: true,
  })
}

const section = (
  ctx: string,
  header: string,
  next: RegExp = /^(==|[A-Z]\S* slow|eclipses|stations|months ahead)/m
) => {
  const at = ctx.indexOf(header)
  if (at < 0) return ''
  const rest = ctx.slice(at + header.length)
  const end = rest.search(next)
  return header + (end < 0 ? rest : rest.slice(0, end))
}

/** 코드가 판정하는 하나뿐인 블록(맨 앞의 총점)을 다음 '==' 머리줄 전까지 지운다. */
const stripCodeDecided = (ctx: string) =>
  ctx.replace(
    /^== (?:Reading \(decided in code\)|판정 \(코드가 내림\)) ==\n[\s\S]*?(?=^== |(?![\s\S]))/gm,
    ''
  )
/** 코드가 고른 때 — 좋은 때와 힘든 때라고 일부러 말하고, 첫날~끝날로 적는 또 하나의 블록. */
const stripPicked = (ctx: string) =>
  ctx.replace(
    /^== (?:PICKED BY THE CALCULATION|계산이 고른 때) ==\n[\s\S]*?(?=^== |^# |(?![\s\S]))/gm,
    ''
  )
/** 커플 표(해마다·연애의 해·달마다) — 'A~B' 구간을 머리줄에 정의하고 쓰는 블록. */
const stripCoupleTables = (ctx: string) =>
  ctx.replace(/^== (?:COUPLE|커플) [^\n]*==\n[\s\S]*?(?=^== |(?![\s\S]))/gm, '')

describeRealEphemeris('compat counselor context — LEAN+ rows (real ephemeris, pinned now)', () => {
  it('P2 C1: natal core masks the time-unknown side; participants say "time unknown"; day-pillar alternative', async () => {
    const { stable } = await build(P2)
    expect(stable).toContain('A: 1995-03-10 time unknown (age 31)')
    expect(section(stable, '== Participants ==', /^==/m)).not.toContain('00:00')
    expect(stable).toContain(
      '[Meta] A: timeUnknown=true, cityUnknown=true · day pillar 庚子 (辛丑 if born 22:53 or later)'
    )
    expect(stable).toMatch(
      /^A: 乙亥\/己卯\/庚子\/hour unknown · Sun Pisces · Moon~ Gemini 29°\d\d'–Cancer 11°\d\d' \(noon Cancer 5°\d\d'; ~\d+% of the day in Cancer\) · Mercury Aquarius · Venus Aquarius · Mars Leo · ASC unknown$/m
    )
    expect(stable).toMatch(
      /^B: 壬申\/丁未\/戊戌\/辛酉 · Sun Cancer 7H · Moon Aries 3H · Mercury Leo 7H · Venus Leo 7H · Mars Taurus 4H · ASC Capricorn$/m
    )
    expect(stable).toContain('[FIXED] A day-master 庚 yang Metal · B day-master 戊 yang Earth')
    // gap 4: 시간 미상 쪽 달은 범위 orb, 오버레이는 커스프를 넘는 범위, composite 달도 범위.
    expect(stable).toMatch(/^A ~Moon \[opposition\] B Ascendant 0\.0–\d+\.\d°$/m)
    expect(stable).toMatch(/^A ~Moon → B 6H\.\.7H$/m)
    expect(stable).toMatch(/Moon~ Taurus 2\d°–2\d°/)
    expect(stable).not.toMatch(/^A Moon /m)
  })

  // 절기 사흘 안에 태어난 사람 — 정밀 전환(2026-12-03)은 지났고 만 31세 생일(2027-05-03)은 아직이다.
  it('a ten-year cycle whose exact turn has passed: Timing names the date the cycle rows name', async () => {
    const early = {
      ...P1.persons[1],
      date: '1996-05-03',
      time: '07:10',
      city: 'Atlanta',
      latitude: 33.749,
      longitude: -84.388,
      timeZone: 'America/New_York',
    }
    const pair = { userTimezone: 'America/New_York', persons: [early, P1.persons[1]] }
    const now = new Date('2026-12-26T17:00:00Z')
    const en = await build(pair, 'en', now)
    // 12월 하순엔 머리줄이 '올해'가 어느 해인지도 말한다(12월 초의 머리줄엔 없다 — 아래 P2).
    expect(en.timing.split('\n')[0]).toMatch(
      /; today 2026-12-26 Sat; late December: "this year" in a question usually means the coming one\) ==$/
    )
    expect(en.timing).toContain(
      'daeun: A 21~30 乙未 from around 2016-12-03 · next 丙申 from 2027-05-03 (exact turn around 2026-12-03; it already counts in part) | B '
    )
    expect(en.stable).toMatch(/^A 31~40 2026-12-03~2036-12-02 丙申 /m)
    const ko = await build(pair, 'ko', now)
    expect(ko.timing.split('\n')[0]).toMatch(
      /; 오늘 2026-12-26 토요일; 연말: 질문의 '올해'는 대개 다가오는 해\) ==$/
    )
    expect(ko.timing).toContain(
      '다음 丙申 2027-05-03부터 (정밀 전환은 2026-12-03쯤 — 이미 그 대운도 함께 봄) | B '
    )
    expect(ko.stable).toMatch(/^A 31~40세 2026-12-03~2036-12-02 丙申 /m)
  })

  it('P2 C2–C7: one-clock Timing rows with full dates', async () => {
    const { timing, skyDetail } = await build(P2)
    const lines = timing.split('\n')
    expect(lines[0]).toBe('== Timing (one clock: America/Los_Angeles; today 2026-12-06 Sun) ==')
    // 바뀌는 날은 생일이 아니라 정밀 순간의 날짜 — 커플 해마다의 대운 줄·운명 상담사와 같은 날.
    expect(timing).toContain(
      'daeun: A 28~37 壬午 from around 2023-08-30 · next 癸未 from around 2033-08-29 | B 25~34 庚戌 from around 2018-01-18 · next 辛亥 from around 2028-01-19 | A×B daeun: 午戌 half-trine'
    )
    expect(timing).toContain('annual 2026 丙午 from 2026-02-03 · next 2027 丁未 from 2027-02-03')
    expect(timing).toMatch(
      /^ {2}丙午 A \(Seven Killings\/Direct Officer = Officer-Killings Mix\): 午卯 break month · 午子 clash day · daeun 壬午: 丙壬 clash, 午午 punishment,same branch \| B /m
    )
    expect(timing).toContain('month 庚子 from 2026-12-06 (began today) · next 辛丑 from 2027-01-05')
    // C7: 커플 달마다 — 지금 달 + 12개월, Timing 맨 끝. 옛 '향후 월운' 줄은 없다.
    expect(timing).not.toContain('months ahead')
    const months = timing
      .slice(timing.indexOf('== COUPLE MONTHS =='))
      .split('\n')
      .filter((l) => /^\d{4}-\d{2}-\d{2}~\d{4}-\d{2}-\d{2} /.test(l))
    expect(months).toHaveLength(13)
    expect(months[0]).toMatch(/^2026-12-06~2027-01-04 庚子 \(now\) \| A \(.+\): .+ \| B \(.+\): /)
    expect(months[1]).toMatch(/^2027-01-05~2027-02-02 辛丑 \| A /)
    expect(months[12]).toMatch(/^2027-12-07~2028-01-04 壬子 \| A /)
    // 시간 미상 A 의 칸엔 시주도, 달·상승점·중천점에 걸린 날짜도 없다(~ 는 하루에 크게 움직이는 점).
    for (const m of months) {
      const a = m.split(' | ')[1]
      expect(a).not.toMatch(/ hour\b|\] ~?(?:Moon|ASC|MC) /)
    }
    // C5: 2027 식 5건 — LA 민용 날짜.
    // 식·정확각·오늘 가장 가까운 셋 밖의 트랜짓은 행성을 묻는 턴에만 — 늘 가는 블록에는 없다.
    expect(timing).not.toMatch(/^eclipses|slow exacts/m)
    const all = wholeCoupleContext({ cachedUserContext: timing, skyDetail })
    const ecl = section(all, 'eclipses').split('\n').slice(1).filter(Boolean)
    expect(ecl.map((l) => l.trim().split(' ').slice(0, 3).join(' '))).toEqual([
      '2027-02-06 annular solar',
      '2027-02-20 penumbral lunar',
      '2027-07-18 penumbral lunar',
      '2027-08-02 total solar',
      '2027-08-17 penumbral lunar',
    ])
    expect(ecl[0]).toMatch(/\| B Mercury \[opposition\] 0\.28°/)
    expect(ecl[1]).toMatch(/: A Pluto \[square\] 1\.39° \|/)
    // C6: 사람별 느린 트랜짓·정확각. 시간 미상 A 의 달·앵글·추가점은 대상이 아니다.
    const aSlow = section(all, 'A slow transits') + section(all, 'A slow exacts')
    expect(aSlow).toMatch(
      /Saturn\(t\) \[sextile\] ~Venus 1\.4° separating · station 2026-12-10 → applying · exact 2027-01-19/
    )
    expect(aSlow).not.toMatch(/Moon|ASC|MC|Fortune|Vertex/)
    expect(section(all, 'B slow transits')).toMatch(/Neptune\(t\) \[trine\] Sun 2\.4°/)
    expect(timing.match(/^stations /gm)).toHaveLength(1)
  })

  it('P1: both times known — full natal core, no day-pillar note, no ~ marks', async () => {
    const { stable, timing, skyDetail } = await build(P1)
    expect(stable).toContain('A: 1990-05-15 14:30 (age 36)')
    expect(stable).toContain('[Meta] A: timeUnknown=false, cityUnknown=false\n')
    expect(stable).toMatch(
      /^A: 庚午\/辛巳\/庚辰\/癸未 · Sun Taurus 9H · Moon Capricorn 4H · Mercury Taurus 8H · Venus Aries 7H · Mars Pisces 6H · ASC Virgo$/m
    )
    // '~'(시간 미상 범위 표시)가 없다 — 커플 표와 고른 때의 'A~B' 구간 표기는 빼고 본다.
    expect(stripCoupleTables(stripPicked(stable))).not.toContain('~')
    expect(timing.split('\n')[0]).toBe('== Timing (one clock: Asia/Seoul; today 2026-12-07 Mon) ==')
    expect(timing).toContain('month 庚子 from 2026-12-07 (began today) · next 辛丑 from 2027-01-05')
    expect(skyDetail).toMatch(/^ {2}2027-02-07 annular solar Aquarius 17°: /m)
  })

  it('a sex that was not given is never written as a fact', async () => {
    const [ann, ben] = P1.persons
    const { gender: _none, ...unsexed } = ben
    const pair = { ...P1, persons: [ann, unsexed] } as unknown as typeof P1
    for (const lang of ['en', 'ko'] as const) {
      const given = (await build(P1, lang)).stable
      const missing = (await build(pair, lang)).stable
      const line = {
        en: '# B sex not given — the ten-year cycles and the partner star are counted as for a man',
        ko: '# B 성별 미상 — 대운(10년 칸)과 배우자 십성은 남자로 놓고 센 것',
      }[lang]
      expect(missing).toContain(line)
      expect(given).not.toContain(line)
      expect(given).toMatch(/ · (?:man|남자)$/m)
      expect(missing).not.toMatch(/ · (?:man|남자)$/m)
      // 받은 사람 쪽에는 아무 말도 없다.
      expect(missing).not.toMatch(/^# A (?:sex|성별)/m)
    }
  })

  it('raw facts only, full dates, Timing last, deterministic (P1 and P2, en and ko)', async () => {
    for (const pair of [P1, P2]) {
      for (const lang of ['en', 'ko'] as const) {
        const r = await build(pair, lang)
        const again = await build(pair, lang)
        expect(again.cachedUserContext).toBe(r.cachedUserContext)
        expect(r.cachedUserContext).toBe(`${r.stable}\n${r.timing}`)
        expect(r.timing.startsWith(lang === 'en' ? '== Timing (' : '== 시기 (')).toBe(true)
        // 코드가 내린 총점 블록과 고른 때에만 판정어가 일부러 있다 — 커플 표를 포함해 그 밖은 원자료만.
        const unpicked = stripPicked(r.cachedUserContext)
        expect(r.cachedUserContext.length - unpicked.length).toBeGreaterThan(200)
        const ctx = stripCodeDecided(unpicked)
        expect(unpicked.length - ctx.length).toBeGreaterThan(200)
        expect(ctx).not.toMatch(
          /\b(bond|friction|balanced|strongest|weakest|auspicious|favou?rable|lucky|magnetic pull|strong match)\b|\(this year:|current daeun:/i
        )
        expect(ctx).not.toMatch(/잘 채워줌|가중주의|\(올해:/)
        expect(ctx).not.toMatch(/decided in code|코드가 (?:판정|내림)/)
        // 연도 없는 'MM-DD' 날짜 없음. 포함 끝(~YYYY-MM-DD)은 커플 표에만.
        const noFull = ctx.replace(/\d{4}-\d{2}-\d{2}/g, 'D')
        expect(noFull).not.toMatch(/(^|[^\d])\d{2}-\d{2}(?!\d)/m)
        expect(stripCoupleTables(ctx)).not.toMatch(/~\d{4}-\d{2}-\d{2}/)
      }
    }
  })

  it('label parity: every block label the prompt names (en/ko) exists in the context', async () => {
    for (const lang of ['en', 'ko'] as const) {
      const ctx =
        (await build(P1, lang)).cachedUserContext + (await build(P2, lang)).cachedUserContext
      // 예시는 자료의 이름을 부르지 않는다 — 규칙만 본다.
      const prompt = buildCompatibilityCounselorPrompt(
        lang,
        { saju: true, astro: true },
        { couple: false }
      )
      const labels = (prompt.match(/\[[^\]\n"]{1,40}\]|== [^=\n]+ ==/g) ?? []) as string[]
      expect(labels).toEqual([lang === 'ko' ? '[총평]' : '[VERDICT]'])
      for (const l of labels) expect(ctx, `prompt label ${l}`).toContain(l)
    }
  })
})
