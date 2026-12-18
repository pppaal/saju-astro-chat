/**
 * EN 달력은 쉬운 말만 — 4 합성 출생 × 12달(2026-12 … 2027-11) × 두 로케일을 진짜 엔진(Swiss
 * Ephemeris)으로 만들어 잠근다(cal-plain step 1).
 *
 *  - EN 모델의 모든 문자열(하루 시트 · 근거 카드 · 접힘 · 'For checking against an almanac' · 달
 *    리포트 · .ics 메모)에 한글 · 한자 · 사주 로마자(pyeongwan · cheoneul …) · 엔진 숫자(lift 6.2 ·
 *    70 of 100)가 0 개. `key` 필드는 화면에 나오지 않는 내부 id 라 뺀다(DOM 에는 인코딩해 싣는다).
 *  - EN 화면 말 표(UI)와 카드 막대의 스크린 리더 말(evBalance)도 같은 검사.
 *  - KO 는 같은 날 같은 판정(표시 · 점수 · 최고의 날 · 고른 이유 · 크기)을 낸다 — 말만 다르다.
 *  - 낱말 목록(tests/helpers/plainEnWords)이 소스의 로마자 표를 다 덮는다.
 *
 * 합성 출생만 쓴다: 1992-03-14 08:30 Austin · 1988-11-02 시각 미상 Chicago ·
 * 1975-07-30 19:10 Los Angeles · 2001-12-05 06:00 New York.
 *
 * @vitest-environment node
 */
import { it, expect, vi, beforeAll } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

// 메모리 DB — 월 셀 · 본명 캐시가 JSON 왕복으로 저장된다(진짜 Postgres JSON 컬럼처럼).
const { store } = vi.hoisted(() => ({ store: new Map<string, string>() }))
vi.mock('@/lib/db/prisma', () => {
  const k = (w: {
    birthKey?: string
    birthKey_monthKey?: { birthKey: string; monthKey: string }
  }) =>
    w.birthKey_monthKey
      ? `cell|${w.birthKey_monthKey.birthKey}|${w.birthKey_monthKey.monthKey}`
      : `natal|${w.birthKey}`
  const model = () => ({
    findUnique: async ({ where }: { where: Parameters<typeof k>[0] }) => {
      const v = store.get(k(where))
      return v ? JSON.parse(v) : null
    },
    upsert: async ({ where, create }: { where: Parameters<typeof k>[0]; create: unknown }) => {
      store.set(k(where), JSON.stringify(create))
      return create
    },
  })
  return { prisma: { natalContextCache: model(), calendarBuildCache: model() }, Prisma: {} }
})

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { jargonHits } = await import('../../../helpers/plainEnWords')
const { loadPlainMonth, natalLoader } = await import('@/app/calendar/plainMonthServer')
const { buildIcs } = await import('@/lib/calendar-engine/plain/ics')
const { UI_KEYS, ui, say } = await import('@/lib/calendar-engine/plain/plainWords')
const { REL_ROMAN, TEN_GOD_ROMAN } = await import('@/lib/calendar-engine/plain/dayCrossWords')
const { MARKER } = await import('@/lib/calendar-engine/plain/dayEvidenceWords')
const { TERM_BY_BRANCH } = await import('@/lib/calendar-engine/plain/plainCalendar')
const { toGanji } = await import('@/components/calendar/adapters/shared')

type Plain = Awaited<ReturnType<typeof loadPlainMonth>>

const NOW = new Date('2026-12-18T15:00:00Z')
const BIRTHS = [
  {
    id: 'austin-1992',
    tu: false,
    b: {
      birthDate: '1992-03-14',
      birthTime: '08:30',
      gender: 'female' as const,
      latitude: 30.26715,
      longitude: -97.74306,
      timeZone: 'America/Chicago',
    },
  },
  {
    id: 'chicago-1988-tu',
    tu: true,
    b: {
      birthDate: '1988-11-02',
      birthTime: '12:00',
      gender: 'male' as const,
      latitude: 41.85003,
      longitude: -87.65005,
      timeZone: 'America/Chicago',
      birthTimeUnknown: true,
    },
  },
  {
    id: 'la-1975',
    tu: false,
    b: {
      birthDate: '1975-07-30',
      birthTime: '19:10',
      gender: 'female' as const,
      latitude: 34.05223,
      longitude: -118.24368,
      timeZone: 'America/Los_Angeles',
    },
  },
  {
    id: 'ny-2001',
    tu: false,
    b: {
      birthDate: '2001-12-05',
      birthTime: '06:00',
      gender: 'male' as const,
      latitude: 40.71427,
      longitude: -74.00597,
      timeZone: 'America/New_York',
    },
  },
]
/** 2026-12 … 2027-11. */
const MONTHS = Array.from({ length: 12 }, (_, i) => {
  const y = 2026 + Math.floor((11 + i) / 12)
  const m = ((11 + i) % 12) + 1
  return `${y}-${String(m).padStart(2, '0')}`
})
const LOCALES = ['en', 'ko'] as const

/** 모델의 모든 문자열(경로와 함께) — `key` 는 내부 id 라 뺀다. */
function strings(v: unknown, path: string, out: Array<[string, string]>): void {
  if (typeof v === 'string') out.push([path, v])
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, out))
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) if (k !== 'key') strings(x, `${path}.${k}`, out)
}

/** 판정 필드 — 말이 아닌 것만(표시 · 점수 · 최고의 날 · 고른 이유 · 크기 · 몫 · 시간 유무). */
function verdictOf(pm: Plain) {
  return {
    best: pm.best,
    counts: pm.counts,
    segs: pm.segs.map((s) => [s.from, s.to]),
    // 공휴일은 로케일마다 다른 달력(미국 · 한국)이라 판정이 아니다 — 달 위상 · 절기만 비교한다.
    events: pm.events.filter((e) => e.kind !== 'holiday').map((e) => [e.d, e.kind]),
    days: pm.days.map((d) => ({
      iso: d.iso,
      k: d.k,
      score: d.score,
      good: d.good.map((g) => [g.g, g.band]),
      tryNot: d.tryNot.length,
      hasHours: d.hours !== null,
      ev: d.ev && {
        verdict: d.ev.verdict,
        verdictSub: d.ev.verdictSub ?? null,
        balance: d.ev.balance,
        sajuParts: d.ev.share.sajuParts,
        saju: d.ev.saju.map((r) => [r.key, r.tag.size, r.tag.dir]),
        astro: d.ev.astro ? [d.ev.astro.key, d.ev.astro.tag.size, d.ev.astro.tag.dir] : null,
        groups: d.ev.groups.map((r) => [r.key, r.system, r.tag.size, r.tag.dir, r.lift, r.pull]),
      },
    })),
  }
}

describeRealEphemeris('EN calendar in plain words (4 synthetic births x 12 months)', () => {
  const built = new Map<string, Plain>()
  beforeAll(async () => {
    for (const { id, b, tu } of BIRTHS)
      for (const locale of LOCALES)
        for (const ym of MONTHS)
          built.set(
            `${id}|${locale}|${ym}`,
            await loadPlainMonth({
              birth: b,
              natal: natalLoader(b, NOW),
              ym,
              locale,
              timeUnknown: tu,
              now: NOW,
              cacheTag: null,
            })
          )
  }, 900_000)

  it('EN: no Hangul, Hanja, romanized saju terms or engine numbers anywhere in the month model', () => {
    let n = 0
    const hits: string[] = []
    for (const { id } of BIRTHS)
      for (const ym of MONTHS) {
        const out: Array<[string, string]> = []
        strings(built.get(`${id}|en|${ym}`), `${id}|${ym}`, out)
        for (const [path, t] of out) {
          n++
          for (const h of jargonHits(t)) hits.push(`${path}: ${h} :: ${t.slice(0, 120)}`)
          // 엔진 점수 낱말도 화면에 나오지 않는다(접힘 포함).
          if (/\bscore\b|\bpolarity\b|\bten god\b|\bday master\b|[☌☍□△✶]/i.test(t))
            hits.push(`${path}: engine word :: ${t.slice(0, 120)}`)
        }
      }
    expect(n).toBeGreaterThan(50_000)
    expect(hits.slice(0, 20), `${hits.length} hits`).toEqual([])
  })

  it("EN: the almanac fold reads like an almanac ('Day pillar: Yang Wood Rat'), in plain words", () => {
    for (const { id } of BIRTHS)
      for (const ym of MONTHS) {
        const pm = built.get(`${id}|en|${ym}`)!
        for (const d of pm.days) {
          const pillar = d.why.details.find((r) => r.label === 'Day pillar')
          expect(pillar?.text, `${id} ${d.iso}`).toMatch(
            /^(Yang|Yin) (Wood|Fire|Earth|Metal|Water) (Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Monkey|Rooster|Dog|Pig)$/
          )
          const labels = d.why.details.map((r) => r.label)
          expect(labels, `${id} ${d.iso}`).toContain('Your core element')
          expect(labels, `${id} ${d.iso}`).toContain('Saju month')
          expect(labels, `${id} ${d.iso}`).not.toContain('Signals in the mark')
          expect(labels, `${id} ${d.iso}`).not.toContain('Month score')
          // Every reason on the card still has its own row to open.
          const keys = new Set(d.why.details.map((r) => r.key).filter(Boolean))
          for (const r of [...(d.ev?.saju ?? []), ...(d.ev?.astro ? [d.ev.astro] : [])])
            expect(keys.has(r.key), `${id} ${d.iso} ${r.key}`).toBe(true)
        }
      }
  })

  it('EN: .ics notes, screen chrome and the bar reading for screen readers are plain too', () => {
    const hits: string[] = []
    for (const { id } of BIRTHS)
      for (const ym of MONTHS) {
        const pm = built.get(`${id}|en|${ym}`)!
        const ics = buildIcs(
          pm.days.map((d) => ({ iso: d.iso, ...d.note })),
          `${ym}-01`
        )
        for (const h of jargonHits(ics)) hits.push(`${id} ${ym} ics: ${h}`)
        for (const d of pm.days)
          if (d.ev)
            for (const h of jargonHits(say.evBalance(d.ev.balance.lift, d.ev.balance.pull, 'en')))
              hits.push(`${id} ${d.iso} evBalance: ${h}`)
      }
    for (const k of UI_KEYS) for (const h of jargonHits(ui(k, 'en'))) hits.push(`ui ${k}: ${h}`)
    expect(hits).toEqual([])
    // The bar reading names bar lengths, never the engine's numbers.
    expect(say.evBalance(9.4, 2.1, 'en')).toBe(
      'Lift bar medium, pull bar short, on the same scale every day'
    )
    expect(say.evBalance(9.4, 2.1, 'en')).not.toMatch(/\d/)
  })

  it('KO reaches the same verdicts as EN on every day (only the words differ)', () => {
    for (const { id } of BIRTHS)
      for (const ym of MONTHS) {
        const en = built.get(`${id}|en|${ym}`)!
        const ko = built.get(`${id}|ko|${ym}`)!
        expect(verdictOf(ko), `${id} ${ym}`).toEqual(verdictOf(en))
      }
  })

  it('the word list covers every romanization table in the source', () => {
    const S = '甲乙丙丁戊己庚辛壬癸'
    const B = '子丑寅卯辰巳午未申酉戌亥'
    const roman = [
      ...Object.values(TEN_GOD_ROMAN),
      ...Object.values(REL_ROMAN),
      ...Object.values(MARKER).map((m) => m.roman),
      ...Object.values(TERM_BY_BRANCH).map((t) => t.roman),
      ...Array.from({ length: 60 }, (_, i) => toGanji(S[i % 10], B[i % 12]).en),
    ].filter((x): x is string => !!x)
    expect(roman.length).toBeGreaterThan(120)
    for (const r of roman) expect(jargonHits(r), r).not.toEqual([])
    // Plain words pass.
    expect(jargonHits('Day pillar: Yang Wood Rat · Moon square your birth Venus')).toEqual([])
  })
})
