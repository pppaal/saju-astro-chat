/**
 * 'Why this mark' 근거(buildDayEvidence) — 진짜 엔진(Swiss Ephemeris)으로 cal4 프로토타입의
 * 9일(예시 인물 12/20 · 10 · 21 · 08 · 09 · 30 · 22, 합성 LA 1999 시각 미상 12/15 · 21)과 두 사람의
 * 12월 31일 전부를 잠근다(cal4 plan §3 · §7).
 *
 *  - 판정은 표시에서 오고 상위 8 부호 합과 맞는다(모든 날 — 중간 표시는 합에 맞는 문장으로).
 *  - 같은 뜻은 한 묶음: 12/20 의 일간 묶음은 5가지로 셌다. LA 12/21 뱀–원숭이는 한 push-pull 묶음.
 *  - 시트의 사주 줄은 2개까지, 그날 1위 신호는 늘 시트에(12/10 · 12/22 의 Helper day).
 *  - 점성 줄은 점수에 든 점성 1위 또는 없음(LA 12/21: 달 ☍ 본명 화성, Big pull, 분 없이 'late morning').
 *  - 크기 띠는 고정(≥4 Big, ≥2.5 Medium). Uneven · Ordinary 날엔 올림과 내림이 함께 보인다.
 *  - LA 12/21 의 몫 문장은 'nearly cancel'. 쉬운 말에는 한글 · 한자 · 엔진 신살 영어 이름이 없다.
 *
 * 합성 출생만 쓴다.
 *
 * @vitest-environment node
 */
import { it, expect, vi, beforeAll } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
const { buildCalendar } = await import('@/lib/calendar-engine/index')
const { assembleMonthTiers } = await import('@/app/calendar/assembleTiers')
const { plainMonthFromAssembled, plainNatalOf, balanceStableFor } =
  await import('@/app/calendar/plainMonthServer')
const { buildDayEvidence } = await import('@/lib/calendar-engine/plain/dayEvidence')
const { evidenceNatalOf } = await import('@/lib/calendar-engine/plain/dayCrossOfCell')
const { honestyViolations } = await import('@/lib/calendar-engine/plain/plainCalendar')
const { SAMPLE_BIRTH } = await import('@/app/calendar/preview/sample')

type PlainMonth = ReturnType<typeof plainMonthFromAssembled>
type Evidence = ReturnType<typeof buildDayEvidence>
type Driver = { name: string; source: string; polarity: number; importance: number }

const NOW = new Date('2026-12-11T03:00:00Z')
const HANGUL = /[ㄱ-ㆎ가-힣]/
const HANJA = /[一-鿿]/
/** 엔진의 신살 영어 이름 — 건강 · 사고 같은 말이 섞여 쉬운 말에 쓰지 않는다(Chart details 에만 원래 이름). */
const ENGINE_STAR_EN =
  /Heavenly Benefactor|Hidden Stipend|Literary Star|Monthly Virtue|Heavenly Virtue|Peach Blossom|Traveling Horse|Blade Edge|White Tiger|Healer Star|Disaster Star|Robbery Star|Floral Canopy|Strong-Willed Star|Golden Carriage/
const TRAVEL = /travel/i

const LA_1999_TU = {
  birthDate: '1999-08-30',
  birthTime: '12:00',
  birthTimeUnknown: true,
  gender: 'male' as const,
  latitude: 34.0522,
  longitude: -118.2437,
  timeZone: 'America/Los_Angeles',
}

interface Built {
  plain: PlainMonth
  /** 날짜 → buildDayEvidence 결과 + 그날 상위 8 */
  byIso: Map<string, { r: Evidence; drivers: Driver[]; mark: string }>
}

async function build(birth: typeof SAMPLE_BIRTH | typeof LA_1999_TU): Promise<Built> {
  const tu = 'birthTimeUnknown' in birth && birth.birthTimeUnknown
  const natal = await buildNatalContext({ ...birth, now: NOW })
  const cells = await buildCalendar(
    natal,
    { start: '2026-12-01T00:00:00.000Z', end: '2026-12-31T23:59:59.999Z', granularity: 'day' },
    { includeEvidence: false }
  )
  const a = await assembleMonthTiers({
    natal,
    cells,
    lang: 'en',
    birthYear: Number(birth.birthDate.slice(0, 4)),
    targetYear: 2026,
    targetMonth: 12,
    targetDay: 1,
    targetDayIso: '2026-12-01',
    sex: '남',
    birthDisplay: '',
    whoBirthLine: '',
    place: '',
    focusDayCell: null,
    now: NOW,
    scope: 'month',
  })
  const plain = plainMonthFromAssembled({
    locale: 'en',
    month: a.month,
    cells,
    dayMasterStem: a.user.ilgan.hanja,
    timeZone: birth.timeZone,
    timeUnknown: tu,
    balanceStable: balanceStableFor(birth, tu),
    natal: plainNatalOf(natal, birth, tu),
  })
  const en = evidenceNatalOf(natal)
  const byIso: Built['byIso'] = new Map()
  for (const c of a.month.calendar) {
    const iso = `2026-12-${String(c.d).padStart(2, '0')}`
    const day = plain.days[c.d - 1]
    const ec = cells.find((x) => x.datetime.slice(0, 10) === iso)
    const drivers = (c.drivers ?? []) as Driver[]
    const r = buildDayEvidence({
      drivers: c.drivers ?? [],
      signals: ec?.signals ?? [],
      facts: ec?.dayFacts ?? null,
      cross: c.cross ?? null,
      natal: en,
      mark: day.k,
      locale: 'en',
      timeZone: birth.timeZone,
    })
    byIso.set(iso, { r, drivers, mark: day.k })
  }
  return { plain, byIso }
}

let sample: Built
let la: Built
const day = (b: Built, iso: string) => b.plain.days.find((d) => d.iso === iso)!
const evOf = (b: Built, iso: string) => day(b, iso).ev!

const SAMPLE_DAYS = [
  '2026-12-20',
  '2026-12-10',
  '2026-12-21',
  '2026-12-08',
  '2026-12-09',
  '2026-12-30',
  '2026-12-22',
]
const LA_DAYS = ['2026-12-15', '2026-12-21']

describeRealEphemeris("'Why this mark' on the real engine (synthetic people, Dec 2026)", () => {
  beforeAll(async () => {
    sample = await build(SAMPLE_BIRTH)
    la = await build(LA_1999_TU)
  }, 180_000)

  it('the prototype days keep their marks and verdicts', () => {
    const want: Record<string, [string, string]> = {
      '2026-12-20': ['best', 'lifts'],
      '2026-12-10': ['good', 'lifts'],
      '2026-12-21': ['mixed', 'swing'],
      '2026-12-08': ['ordinary', 'even'],
      '2026-12-09': ['easy', 'pulls'],
      '2026-12-30': ['good', 'lifts'],
      '2026-12-22': ['good', 'lifts'],
    }
    for (const [iso, [k, v]] of Object.entries(want)) {
      expect(day(sample, iso).k, iso).toBe(k)
      expect(evOf(sample, iso).verdict, iso).toBe(v)
    }
    expect(evOf(sample, '2026-12-21').verdictSub).toBe('pullsBigger')
    expect(day(la, '2026-12-15').k).toBe('best')
    expect(day(la, '2026-12-21').k).toBe('easy')
  })

  it('the verdict agrees with the signed top-8 sums on every day of both months', () => {
    for (const b of [sample, la]) {
      for (const [iso, { r }] of b.byIso) expect(r.verdictOk, iso).toBe(true)
    }
  })

  it('card and month agree: buildPlainMonth carries the same evidence', () => {
    for (const b of [sample, la]) {
      for (const [iso, { r }] of b.byIso) expect(evOf(b, iso), iso).toEqual(r.ev)
    }
  })

  it('merges by meaning: Dec 20 stem group counted 5 ways; LA Dec 21 Snake-Monkey is one push-pull group', () => {
    const stem = evOf(sample, '2026-12-20').groups.find((g) => g.key === 'stem')!
    expect(stem.ways).toMatch(/^Counted 5 ways: /)
    const la21 = evOf(la, '2026-12-21')
    const monkey = la21.groups.filter((g) => /birth-month Monkey/.test(g.text))
    expect(monkey).toHaveLength(1)
    expect(monkey[0].tag).toEqual({ size: null, dir: 'mix' })
    expect(monkey[0].long).toMatch(
      /^Snake day both pairs with and rubs against your birth-month Monkey \(work\)/
    )
    expect(monkey[0].ways).toBe('Counted 2 ways: the pairing, the rub.')
  })

  it('at most 2 saju rows; the day’s #1 signal is always on the sheet', () => {
    for (const b of [sample, la]) {
      for (const [iso, { drivers }] of b.byIso) {
        const ev = evOf(b, iso)
        expect(ev.saju.length, iso).toBeLessThanOrEqual(2)
        const top = drivers[0]
        if (top?.source === 'astro') expect(ev.astro?.key, iso).toBe(`astro:${top.name}`)
      }
    }
    expect(evOf(sample, '2026-12-10').saju.map((r) => r.text)).toContain('Helper day')
    expect(evOf(sample, '2026-12-22').saju.map((r) => r.text)).toContain('Helper day')
  })

  it('the astrology row is the top-ranked astrology item that counted, or none', () => {
    for (const b of [sample, la]) {
      for (const [iso, { drivers }] of b.byIso) {
        const ev = evOf(b, iso)
        const firstAstro = drivers.find((d) => d.source === 'astro')
        expect(ev.astro?.key ?? null, iso).toBe(firstAstro ? `astro:${firstAstro.name}` : null)
        if (!ev.astro) expect(ev.astroNone, iso).toBeTruthy()
      }
    }
    const a = evOf(la, '2026-12-21').astro!
    expect(a.text).toBe('Moon opposite your birth Mars')
    expect(a.tag).toEqual({ size: 'big', dir: 'pull' })
    // No birth time: a Moon contact to a personal planet gets a part of day, not minutes.
    expect(a.when).toBe('late morning')
    expect(a.when).not.toMatch(/\d/)
  })

  it('size tags follow the fixed bands; Uneven and Ordinary days show both a lift and a pull', () => {
    for (const b of [sample, la]) {
      for (const d of b.plain.days) {
        const ev = d.ev!
        const rows = [...ev.saju, ...(ev.astro ? [ev.astro] : [])]
        for (const r of [...rows, ...ev.groups]) {
          if (r.tag.dir === 'mix') {
            expect(r.lift > 0 && r.pull > 0, `${d.iso} ${r.key}`).toBe(true)
            continue
          }
          const m = Math.max(r.lift, r.pull)
          const want = m >= 4 ? 'big' : m >= 2.5 ? 'medium' : 'small'
          expect(r.tag.size, `${d.iso} ${r.key} ${m}`).toBe(want)
          expect(r.tag.dir, `${d.iso} ${r.key}`).toBe(r.lift > 0 ? 'lift' : 'pull')
        }
        if (d.k === 'mixed' || d.k === 'ordinary') {
          expect(
            rows.some((r) => r.tag.dir !== 'pull'),
            d.iso
          ).toBe(true)
          expect(
            rows.some((r) => r.tag.dir !== 'lift'),
            d.iso
          ).toBe(true)
        }
      }
    }
  })

  it('LA Dec 21 says the saju side nearly cancels (the fold reuses this exact string)', () => {
    const la21 = evOf(la, '2026-12-21')
    expect(la21.share.text).toBe(
      "About 6 of 10 parts saju, 4 parts astrology. Saju's lifts and pulls nearly cancel, so astrology's pulls set this mark."
    )
    expect(evOf(sample, '2026-12-20').share.text).toBe(
      'About 9 of 10 parts saju, 1 part astrology.'
    )
  })

  it('plain words only: no Hangul, Hanja, engine star names or off-limits topics outside Chart details', () => {
    for (const b of [sample, la]) {
      for (const d of b.plain.days) {
        const ev = d.ev!
        const reasons = [...ev.saju, ...(ev.astro ? [ev.astro] : []), ...ev.groups]
        const texts = [
          ...reasons.flatMap((r) => [r.text, r.long, r.when, r.mean, r.ways]),
          ev.share.text,
          ev.astroMore,
          ev.astroNone,
          ...ev.agree,
          ...ev.also,
        ].filter((t): t is string => !!t)
        for (const t of texts) {
          expect(HANGUL.test(t), `${d.iso}: ${t}`).toBe(false)
          expect(HANJA.test(t), `${d.iso}: ${t}`).toBe(false)
          expect(ENGINE_STAR_EN.test(t), `${d.iso}: ${t}`).toBe(false)
          expect(TRAVEL.test(t), `${d.iso}: ${t}`).toBe(false)
          expect(honestyViolations(t), `${d.iso}: ${t}`).toEqual([])
        }
      }
    }
    // The original names live in Chart details only.
    const d10 = day(sample, '2026-12-10')
    expect(d10.why.details.some((r) => /天乙貴人/.test(r.text))).toBe(true)
  })

  it('the 4-in-10 base rate stays in the fold (Do they agree?), never on the card', () => {
    for (const b of [sample, la]) {
      for (const d of b.plain.days) {
        const ev = d.ev!
        const card = [...ev.saju, ...(ev.astro ? [ev.astro] : [])]
          .flatMap((r) => [r.text, r.mean ?? ''])
          .concat(ev.share.text)
          .join(' ')
        expect(card, d.iso).not.toMatch(/4 in 10/)
      }
    }
  })
})
