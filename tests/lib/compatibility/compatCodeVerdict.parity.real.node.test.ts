/**
 * 판정 일치(parity) — 궁합 상담 데이터 맨 앞 '== Reading (decided in code) ==' 의 총평이 궁합 차트
 * 팝업(CompatChartModal → /api/compatibility/report)과 같은지 실제 천체력으로 잠근다.
 *
 * 페이지 경로를 그대로 흉내 낸다: 페이지가 /api/saju · /api/astrology 에 보내는 값(정오 앵커·출생 tz·
 * 좌표 없으면 tz 기준점) → 그 라우트들이 부르는 calculateSajuData · calculateNatalChart → 모달의
 * sajuToPillars(시간 미상이면 시주 칸이 빈 문자열) → buildCompatReport → 차트의 막대 평균과 판정 말.
 * 상담 쪽은 라우트가 부르는 buildCompatCounselorContext 그대로.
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
const { buildCompatCounselorContext } = await import('@/lib/compatibility/compatCounselorContext')
const { buildCompatReport } = await import('@/lib/compatibility/compatReport')
const { compatBandTotal, compatVerdictText } = await import('@/lib/compatibility/compatBandVerdict')
const { calculateSajuData } = await import('@/lib/saju/saju')
const { calculateNatalChart } = await import('@/lib/astrology/foundation/astrologyService')
const { resolveBirthTimeAnchor, isBirthTimeUnknown } = await import('@/lib/saju/birthTimeAnchor')
const { defaultLatitudeFor, defaultLongitudeFor } = await import('@/lib/saju/timezone')
const { normalizeGender } = await import('@/lib/utils/gender')

const NOW = new Date('2026-12-07T03:00:00Z')

type Person = {
  date: string
  time: string
  timeUnknown: boolean
  gender: 'F' | 'M'
  city: string
  latitude?: number
  longitude?: number
  timeZone: string
  relation?: string
}
const PAIRS: Record<string, { userTimezone: string; persons: [Person, Person] }> = {
  // 둘 다 시각·도시 앎.
  P1: {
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
  },
  // A 시각·도시 미상(피커가 00:00 + timeUnknown 전송).
  P2: {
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
  },
}

/** 페이지 경로 — /api/saju · /api/astrology 계산 → 모달 변환 → 리포트. */
function pageReport(persons: [Person, Person], lang: 'en' | 'ko') {
  const side = (p: Person) => {
    const anchor = resolveBirthTimeAnchor(p.time, p.timeUnknown)
    const lat = p.latitude ?? defaultLatitudeFor(p.timeZone)
    const lon = p.longitude ?? defaultLongitudeFor(p.timeZone)
    const gender = normalizeGender(p.gender) === 'female' ? 'female' : 'male'
    const saju = calculateSajuData(
      p.date,
      anchor.time,
      gender,
      'solar',
      p.timeZone,
      false,
      lon,
      NOW,
      { timeUnknown: anchor.timeUnknown }
    )
    // 모달 sajuToPillars — 시간 미상이면 /api/saju 의 timePillar 가 null → 빈 칸.
    const cell = (x: { heavenlyStem: { name: string }; earthlyBranch: { name: string } } | null) =>
      x ? { stem: x.heavenlyStem.name, branch: x.earthlyBranch.name } : { stem: '', branch: '' }
    const pillars = [
      cell(saju.yearPillar),
      cell(saju.monthPillar),
      cell(saju.dayPillar),
      cell(anchor.timeUnknown ? null : saju.timePillar),
    ]
    const [y, m, d] = p.date.split('-').map(Number)
    const [hh, mm] = anchor.time.split(':').map(Number)
    const natal = calculateNatalChart({
      year: y,
      month: m,
      date: d,
      hour: hh,
      minute: mm,
      latitude: lat,
      longitude: lon,
      timeZone: p.timeZone,
    })
    return { pillars, natal, gender }
  }
  return Promise.all(
    [side(persons[0]), side(persons[1])].map(async (s) => ({
      ...s,
      natal: JSON.parse(JSON.stringify(await s.natal)),
    }))
  ).then(([a, b]) =>
    buildCompatReport({
      astroA: a.natal,
      astroB: b.natal,
      pillarsA: a.pillars,
      pillarsB: b.pillars,
      timeUnknownA: isBirthTimeUnknown(persons[0].time, persons[0].timeUnknown),
      timeUnknownB: isBirthTimeUnknown(persons[1].time, persons[1].timeUnknown),
      cityUnknownA: persons[0].latitude == null || persons[0].longitude == null,
      cityUnknownB: persons[1].latitude == null || persons[1].longitude == null,
      genderA: a.gender,
      genderB: b.gender,
      lang,
    })
  )
}

async function chatStable(pair: (typeof PAIRS)['P1'], lang: 'en' | 'ko') {
  const parsed = compatibilityCounselorRequestSchema.parse({
    persons: pair.persons,
    lang,
    sources: { saju: true, astro: true },
    userTimezone: pair.userTimezone,
    messages: [{ role: 'user', content: 'How are we?' }],
  })
  const seeds = [
    buildPersonSeed(parsed.persons[0] as Record<string, unknown>),
    buildPersonSeed(parsed.persons[1] as Record<string, unknown>),
  ] as const
  const { stable } = await buildCompatCounselorContext({
    persons: parsed.persons as never,
    seeds: seeds as never,
    viewerTz: pair.userTimezone,
    now: NOW,
    lang,
    sources: resolveCounselorSources(parsed),
    withAstro: true,
  })
  return stable
}

describeRealEphemeris('compat code verdict — same verdict as the couple chart pop-up', () => {
  for (const name of ['P1', 'P2'] as const) {
    it(`${name}: chat [VERDICT] = chart band mean + band label + cross tone (en)`, async () => {
      const pair = PAIRS[name]
      const report = await pageReport(pair.persons, 'en')
      const total = compatBandTotal(report.band)
      expect(total).not.toBeNull()
      const stable = await chatStable(pair, 'en')
      // 데이터 맨 앞이 코드 판정 블록.
      expect(stable.startsWith('== Reading (decided in code) ==\n')).toBe(true)
      const line = stable.split('\n')[1]
      expect(line).toBe(
        `[VERDICT] ${compatVerdictText(total as number, 'en')} (score ${total}/100, the same as the couple chart; never say the number) · tone ${report.crossVerdict?.tone}: ${report.crossVerdict?.text}`
      )
    })

    it(`${name}: KO data carries the same score and the KO band label`, async () => {
      const pair = PAIRS[name]
      const report = await pageReport(pair.persons, 'ko')
      const total = compatBandTotal(report.band) as number
      const stable = await chatStable(pair, 'ko')
      expect(stable.startsWith('== 판정 (코드가 내림) ==\n')).toBe(true)
      expect(stable.split('\n')[1]).toContain(
        `[총평] ${compatVerdictText(total, 'ko')} (점수 ${total}/100`
      )
    })
  }

  it('P1: top bonds/frictions are 3 numbered lines each, strongest first, with a system tag', async () => {
    const stable = await chatStable(PAIRS.P1, 'en')
    const block = stable.slice(0, stable.indexOf('== Participants =='))
    const bonds = block.split('[TOP BONDS · strongest first]\n')[1].split('\n[TOP FRICTIONS')[0]
    const fr = block.split('[TOP FRICTIONS · strongest first]\n')[1].split('\n[BOTH SYSTEMS')[0]
    for (const list of [bonds, fr]) {
      const rows = list.split('\n')
      expect(rows).toHaveLength(3)
      rows.forEach((r, i) =>
        expect(r).toMatch(new RegExp(`^${i + 1}\\. .+ \\[(saju|astrology)\\]$`))
      )
    }
    // P1 은 두 일지가 육합(辰酉) — 사주 끌림 1위.
    expect(bonds.split('\n')[0]).toMatch(
      /^1\. Your spouse seats tie together \(A day 辰 \+ B day 酉 union\)/
    )
    expect(block).toMatch(/^\[BOTH SYSTEMS AGREE ON\] .+: saju \(.+\) and astrology \(.+\)$/m)
    // 원시 도수·ISO 날짜 없음.
    expect(block).not.toMatch(/\d+°|\d{4}-\d{2}-\d{2}/)
  })
})
