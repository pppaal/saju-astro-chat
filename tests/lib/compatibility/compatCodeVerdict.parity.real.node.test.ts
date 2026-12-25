/**
 * 판정 일치(parity) — 무료 궁합 페이지(/compatibility/free) · 궁합 차트 팝업(CompatChartModal →
 * /api/compatibility/report) · 궁합 상담 데이터 맨 앞 '== Reading (decided in code) ==' 의 총평이 같은
 * 숫자·같은 판정 말인지 실제 천체력으로 잠근다.
 *
 * 페이지 경로를 그대로 흉내 낸다: 페이지가 /api/saju · /api/astrology 에 보내는 값(정오 앵커·출생 tz·
 * 좌표 없으면 tz 기준점) → 그 라우트들이 부르는 calculateSajuData · calculateNatalChart → sajuToPillars
 * (시간 미상이면 시주 칸이 빈 문자열) → buildCompatReport → JSON 으로 내려간 리포트를 무료 페이지가
 * buildFreeCompatNarrative 로 그린 큰 숫자·등급 + 두 화면의 판정 말과 막대. 상담 쪽은 라우트가
 * 부르는 buildCompatCounselorContext 그대로. (무료 페이지는 도시를 골라야 넘어가서 cityUnknown 을 보내지
 * 않는다 — 여기 쌍은 모두 좌표가 있어 두 화면의 리포트 입력이 같다.)
 *
 * @vitest-environment node
 */
import { it, expect, vi } from 'vitest'
import type { CompatBandScores } from '@/lib/compatibility/compatBandVerdict'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { compatibilityCounselorRequestSchema } = await import('@/lib/api/zodValidation')
const { resolveCounselorSources } = await import('@/lib/destiny/counselorRequest')
const { buildPersonSeed } = await import('@/app/api/compatibility/counselor/routeSupport')
const { buildCompatCounselorContext } = await import('@/lib/compatibility/compatCounselorContext')
const { buildCompatReport } = await import('@/lib/compatibility/compatReport')
const { compatVerdictText, compatVerdictTier, compatVerdictTotal } =
  await import('@/lib/compatibility/compatBandVerdict')
const { TONE_WORDS, VERDICT_WORDS, counselorGrade } =
  await import('@/lib/compatibility/compatCodeVerdict')
const { buildFreeCompatNarrative } = await import('@/lib/compatibility/freeReport/buildNarrative')
const { MatchBars } = await import('@/components/compatibility/MatchBars')
const { createElement } = await import('react')
const { renderToStaticMarkup } = await import('react-dom/server')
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
const ANN: Person = {
  date: '1990-05-15',
  time: '14:30',
  timeUnknown: false,
  gender: 'F',
  city: 'New York',
  latitude: 40.7128,
  longitude: -74.006,
  timeZone: 'America/New_York',
}
const BEN: Person = {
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
const PAIRS: Record<string, { userTimezone: string; persons: [Person, Person] }> = {
  // 데모 쌍 — 예전엔 페이지 77 '잘 맞는 사이' · 상담 52 '쉽지 않음'(두 규칙)이었다.
  ANN_BEN: { userTimezone: 'America/New_York', persons: [ANN, BEN] },
  // 같은 쌍, Ben 출생 시각 미상(피커가 00:00 + timeUnknown 전송) — 예전엔 페이지 68 · 상담 35.
  ANN_BEN_TU: {
    userTimezone: 'America/New_York',
    persons: [ANN, { ...BEN, time: '00:00', timeUnknown: true }],
  },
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

/** 두 화면이 그리는 판정: 판정 말(compatVerdictText)과 막대(MatchBars). */
function verdictHtml(total: number | null | undefined, band: CompatBandScores, lang: 'en' | 'ko') {
  return renderToStaticMarkup(
    createElement(
      'div',
      null,
      compatVerdictText(compatVerdictTotal(total, band), lang),
      createElement(MatchBars, { band, locale: lang })
    )
  )
}

const PINNED: Partial<Record<keyof typeof PAIRS, number>> = { ANN_BEN: 77, ANN_BEN_TU: 68 }

describeRealEphemeris('compat verdict — free page = couple chart pop-up = chat', () => {
  for (const name of ['P1', 'P2', 'ANN_BEN', 'ANN_BEN_TU'] as const) {
    for (const lang of ['en', 'ko'] as const) {
      it(`${name} (${lang}): one score, one band label, one grade on all three surfaces`, async () => {
        const pair = PAIRS[name]
        const report = await pageReport(pair.persons, lang)
        // 무료 페이지 — 라우트 JSON 을 받아 큰 숫자·등급을 그린다.
        const wire = JSON.parse(JSON.stringify(report))
        const page = buildFreeCompatNarrative(wire, {
          labelA: pair.persons[0].city,
          labelB: pair.persons[1].city,
          lang,
        })
        const score = page.overallScore as number
        expect(typeof score).toBe('number')
        if (PINNED[name] !== undefined) expect(score).toBe(PINNED[name])
        // 팝업 — 리포트의 headlineScore 로 판정. 페이지 카드와 HTML 까지 같다.
        expect(report.headlineScore).toBe(score)
        const popupCard = verdictHtml(report.headlineScore, report.band!, lang)
        expect(popupCard).toBe(verdictHtml(page.overallScore, wire.band, lang))
        expect(popupCard).toContain(compatVerdictText(score, lang))
        // 상담 — 같은 숫자·같은 구간(상담용 보통 말)·같은 등급.
        const stable = await chatStable(pair, lang)
        const head =
          lang === 'en' ? '== Reading (decided in code) ==\n' : '== 판정 (코드가 내림) ==\n'
        expect(stable.startsWith(head)).toBe(true)
        const line = stable.split('\n')[1]
        const words = VERDICT_WORDS[compatVerdictTier(score)][lang]
        const tone = TONE_WORDS[report.crossVerdict!.tone][lang]
        expect(line).toBe(
          lang === 'en'
            ? `[VERDICT] ${words} · ${counselorGrade(score, lang)} (score ${score}/100, the same as the compatibility page and the couple chart; never say the number) · overall: ${tone}`
            : `[총평] ${words} · ${counselorGrade(score, lang)} (점수 ${score}/100 — 궁합 페이지·궁합 차트와 같은 값, 숫자는 말하지 않음) · 전체: ${tone}`
        )
      })
    }
  }

  it('ANN_BEN: the classic Sun square Moon (1.5°) leads the frictions', async () => {
    const stable = await chatStable(PAIRS.ANN_BEN, 'en')
    const fr = stable.split('[TOP FRICTIONS · heaviest first]\n')[1].split('\n[BOTH SYSTEMS')[0]
    expect(fr.split('\n')[0]).toMatch(/^1\. \S+'s Sun and \S+'s Moon \(square, strong\)/)
  })

  it("ANN_BEN_TU: no top bond or friction rests on the time-unknown side's Moon", async () => {
    const stable = await chatStable(PAIRS.ANN_BEN_TU, 'en')
    const block = stable.slice(0, stable.indexOf('== Participants =='))
    const top = block.split('[TOP BONDS · heaviest first]\n')[1].split('\n[BOTH SYSTEMS')[0]
    expect(top).not.toMatch(/Ben's Moon|B's Moon/)
  })

  it('P1: top bonds/frictions are 3 numbered lines each, heaviest first, with a system tag', async () => {
    const stable = await chatStable(PAIRS.P1, 'en')
    const block = stable.slice(0, stable.indexOf('== Participants =='))
    const bonds = block.split('[TOP BONDS · heaviest first]\n')[1].split('\n[TOP FRICTIONS')[0]
    const fr = block.split('[TOP FRICTIONS · heaviest first]\n')[1].split('\n[BOTH SYSTEMS')[0]
    for (const list of [bonds, fr]) {
      const rows = list.split('\n')
      expect(rows).toHaveLength(3)
      rows.forEach((r, i) =>
        expect(r).toMatch(new RegExp(`^${i + 1}\\. .+ \\[(saju|astrology)\\]$`))
      )
    }
    // P1 은 두 일지가 육합(辰酉) — 사주 끌림 1위.
    expect(bonds.split('\n')[0]).toMatch(/^1\. Your spouse seats \(A day 辰 \+ B day 酉 union\)/)
    expect(block).toMatch(/^\[BOTH SYSTEMS AGREE ON\] .+: saju \(.+\) and astrology \(.+\)$/m)
    // 원시 도수·ISO 날짜 없음.
    expect(block).not.toMatch(/\d+°|\d{4}-\d{2}-\d{2}/)
  })
})
