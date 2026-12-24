/**
 * 쉬운 달력 한 달 — 진짜 엔진(Swiss Ephemeris)으로 예시 인물(합성)의 2026년 12월을 만들어
 * buildPlainMonth 의 약속을 잠근다.
 *
 *  - 하루 표시는 그날 톤에서만: positive → Good(최고의 날은 엔진 bestDay 이고 positive 일 때만),
 *    caution → Take it easy, mixed → Uneven / Ordinary. 개수는 표시와 맞는다.
 *  - 날마다 한 줄(day cross v2) · Good for · Try not to 가 있다. 쉬어 가는 날엔 차분한 항목만.
 *  - 영어 문장엔 한글이 없고 정직 검사를 통과한다(한자 · 한글은 Chart details 에만).
 *  - 달력 메모: 삭 · 망은 정확한 순간의 서울 날짜, 절기(대설), 크리스마스.
 *  - 캘린더 메모 · 상담 질문에 출생 정보가 없다.
 *  - 'Why this mark'(cal4 plan §3): 31일 모두 근거(ev)가 있고 caption 은 없다. details 에 엔진
 *    내부 말(polarity · point row)이 없다. 달에는 'Your chart in plain words'(chart)가 있다.
 *  - 순수: 같은 입력이면 같은 출력, 입력을 바꾸지 않는다. 출생시각 미상이면 도움 되는 오행이
 *    시각과 무관할 때만(balanceStable) 시간 줄이 남는다.
 *
 * @vitest-environment node
 */
import { it, expect, vi, beforeAll } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { buildNatalContext } = await import('@/lib/calendar-engine/context/build')
const { buildCalendar } = await import('@/lib/calendar-engine/index')
const { assembleTiers } = await import('@/app/calendar/assembleTiers')
const { phaseBoundaries } = await import('@/lib/calendar-engine/lunations')
const { buildPlainMonth } = await import('@/lib/calendar-engine/plain/buildPlainMonth')
const { DO_WORDS, honestyViolations } = await import('@/lib/calendar-engine/plain/plainCalendar')
const { SAMPLE_BIRTH } = await import('@/app/calendar/preview/sample')
const { plainNatalOf } = await import('@/app/calendar/plainMonthServer')

type Input = Parameters<typeof buildPlainMonth>[0]
type Month = ReturnType<typeof buildPlainMonth>

const NOW = new Date('2026-12-11T03:00:00Z')
const HANGUL = /[ㄱ-ㆎ가-힣]/
const HANJA = /[一-鿿]/
const CALM = new Set(
  Object.values(DO_WORDS)
    .filter((w) => w && w.energy === 'calm')
    .map((w) => w!.en)
)

let input: Input
let plain: Month

describeRealEphemeris('buildPlainMonth on the real engine (sample person, Dec 2026)', () => {
  beforeAll(async () => {
    const natal = await buildNatalContext({ ...SAMPLE_BIRTH, now: NOW })
    const cells = await buildCalendar(
      natal,
      { start: '2026-12-01T00:00:00.000Z', end: '2026-12-31T23:59:59.999Z', granularity: 'day' },
      { includeEvidence: false }
    )
    const assembled = await assembleTiers({
      natal,
      cells,
      lang: 'en',
      birthYear: 1995,
      targetYear: 2026,
      targetMonth: 12,
      targetDay: 11,
      targetDayIso: '2026-12-11',
      sex: '남',
      birthDisplay: '',
      whoBirthLine: '',
      place: '',
      focusDayCell: null,
      now: NOW,
      scope: 'month',
    })
    input = {
      locale: 'en',
      month: assembled.month,
      cells,
      dayMasterStem: assembled.user.ilgan.hanja,
      timeZone: SAMPLE_BIRTH.timeZone,
      timeUnknown: false,
      natal: plainNatalOf(natal, SAMPLE_BIRTH, false),
      lunations: phaseBoundaries(
        Date.UTC(2026, 10, 29),
        Date.UTC(2027, 0, 3),
        SAMPLE_BIRTH.timeZone
      ),
    }
    plain = buildPlainMonth(input)
  }, 120_000)

  it('lays out December 2026 Sunday-first', () => {
    expect(plain.ym).toBe('2026-12')
    expect(plain.name).toBe('December')
    expect(plain.len).toBe(31)
    expect(plain.firstDow).toBe(2) // Tue, Dec 1 2026
    expect(plain.days.map((d) => d.d)).toEqual(Array.from({ length: 31 }, (_, i) => i + 1))
  })

  it('takes each mark from the day tone only, and the counts match the marks', () => {
    const toneOf = new Map(input.month.calendar.map((c) => [c.d, c.tone]))
    for (const d of plain.days) {
      const tone = toneOf.get(d.d)
      if (tone === 'positive') expect(['good', 'best']).toContain(d.k)
      else if (tone === 'caution') expect(d.k).toBe('easy')
      else expect(['mixed', 'ordinary']).toContain(d.k)
    }
    const n = (k: string) => plain.days.filter((d) => d.k === k).length
    expect(plain.counts.good).toBe(n('good') + n('best'))
    expect(plain.counts.mixed).toBe(n('mixed'))
    expect(plain.counts.ordinary).toBe(n('ordinary'))
    expect(plain.counts.easy).toBe(n('easy'))
    expect(n('best')).toBeLessThanOrEqual(1)
    if (plain.best) {
      expect(plain.days[plain.best - 1].k).toBe('best')
      expect(input.month.bestDay?.date.endsWith(String(plain.best).padStart(2, '0'))).toBe(true)
    }
  })

  it('gives every day a line, Good for and Try not to; easy days keep calm items only', () => {
    for (const d of plain.days) {
      expect(d.line.length, d.iso).toBeGreaterThan(10)
      expect(d.good.length, d.iso).toBeGreaterThan(0)
      expect(d.tryNot.length, d.iso).toBeGreaterThan(0)
      expect(d.why.grade[0], d.iso).toMatch(/^Graded on a curve: /)
      if (d.k === 'easy')
        for (const g of d.good) expect(CALM.has(g.t), `${d.iso} ${g.t}`).toBe(true)
    }
  })

  it('keeps English text free of Hangul and Hanja and honest, almanac fold included', () => {
    const texts: Array<[string, string]> = []
    for (const d of plain.days) {
      const w = d.why
      texts.push(
        [`${d.iso} line`, d.line],
        ...d.good.map((g) => [`${d.iso} good`, g.t] as [string, string]),
        ...d.tryNot.map((t) => [`${d.iso} tryNot`, t] as [string, string]),
        [`${d.iso} tip`, d.tip ?? ''],
        ...[...w.grade, ...w.theme, ...w.notes].map((t) => [`${d.iso} why`, t] as [string, string]),
        ...w.background.map((r) => [`${d.iso} bg`, `${r.label} ${r.text}`] as [string, string]),
        ...d.note.lines.map((t) => [`${d.iso} note`, t] as [string, string]),
        [`${d.iso} ask`, d.ask]
      )
      const ev = d.ev!
      const reasons = [...ev.saju, ...(ev.astro ? [ev.astro] : []), ...ev.groups]
      texts.push(
        ...reasons.flatMap((r) =>
          [r.text, r.long, r.when, r.mean, r.ways]
            .filter((t): t is string => !!t)
            .map((t) => [`${d.iso} ev`, t] as [string, string])
        ),
        [`${d.iso} share`, ev.share.text],
        ...[...ev.agree, ...ev.also, ev.astroNone ?? '']
          .filter(Boolean)
          .map((t) => [`${d.iso} ev fold`, t] as [string, string])
      )
    }
    for (const r of plain.chart?.rows ?? []) texts.push(['chart', `${r.label} ${r.text}`])
    if (plain.chart) texts.push(['chart note', plain.chart.note])
    for (const s of plain.segs) texts.push(['seg', `${s.label} ${s.theme}`])
    for (const e of plain.events) texts.push(['event', `${e.label} ${e.text}`])
    for (const r of plain.background) texts.push(['month bg', `${r.label} ${r.text}`])
    if (plain.shift) texts.push(['shift', plain.shift.text])
    for (const [label, t] of texts) {
      expect(HANGUL.test(t), `${label}: ${t}`).toBe(false)
      expect(HANJA.test(t), `${label}: ${t}`).toBe(false)
      expect(honestyViolations(t), `${label}: ${t}`).toEqual([])
    }
    // 'For checking against an almanac' 도 쉬운 말 — 한자 · 한글 · 로마자 · 엔진 점수 없이.
    const fold = [
      ...plain.days.flatMap((d) => d.why.details.map((r) => [d.iso, r] as const)),
      ...plain.details.map((r) => ['month', r] as const),
    ]
    for (const [at, r] of fold) {
      const t = `${r.label} ${r.text}`
      expect(HANGUL.test(t), `${at}: ${t}`).toBe(false)
      expect(HANJA.test(t), `${at}: ${t}`).toBe(false)
      expect(t, `${at}: ${t}`).not.toMatch(/\b(lift|pull) \d|\d+ of 100|ten god|day master/i)
    }
  })

  it("gives all 31 days a 'Why this mark' card, no caption, and engine-free details", () => {
    expect(plain.days).toHaveLength(31)
    for (const d of plain.days) {
      expect(d.ev, d.iso).not.toBeNull()
      expect(d).not.toHaveProperty('caption')
      expect(d).not.toHaveProperty('lean')
      const ev = d.ev!
      expect(ev.saju.length, d.iso).toBeLessThanOrEqual(2)
      expect(['lifts', 'pulls', 'even', 'swing', 'swingSmall', 'liftsMid', 'pullsMid']).toContain(
        ev.verdict
      )
      expect(ev.share.text).toMatch(/^(About \d+ of 10 parts saju|All 10 parts from saju)/)
      for (const r of d.why.details) {
        expect(r.text, `${d.iso} ${r.label}`).not.toMatch(/polarity|point row/)
      }
      // The almanac fold is for checking (pillars, moon, time zone): a reason is never said there again.
      const said = new Set(
        [...ev.saju, ...(ev.astro ? [ev.astro] : []), ...ev.groups].map((r) => r.text)
      )
      expect(
        d.why.details.filter((r) => said.has(r.text)),
        d.iso
      ).toEqual([])
      const rows = d.why.details.map((r) => `${r.label}|${r.text}`)
      expect(new Set(rows).size, d.iso).toBe(rows.length)
    }
  })

  it('puts the chart in plain words once per month (saju, helpful element, astrology)', () => {
    expect(plain.chart).not.toBeNull()
    const labels = plain.chart!.rows.map((r) => r.label)
    expect(labels[0]).toBe('Saju')
    expect(labels).toContain('Helps your chart')
    expect(labels).toContain('Astrology')
    expect(plain.chart!.rows.find((r) => r.label === 'Saju')!.text).toContain('core element Metal')
    const d = plain.days[19]
    expect(d.why.details.find((r) => r.label === 'Birth pillars')?.text).toBe(
      'Year Yin Wood Pig · month Yang Earth Tiger · day Yin Metal Goat · hour Yin Metal Rabbit'
    )
  })

  it('puts public calendar dates on their birthplace-zone day', () => {
    const ev = (kind: string) => plain.events.filter((e) => e.kind === kind).map((e) => e.d)
    expect(ev('new')).toEqual([9])
    expect(ev('full')).toEqual([24])
    expect(ev('season')).toEqual([7])
    expect(ev('holiday')).toEqual([25])
    expect(plain.events.find((e) => e.kind === 'new')!.text).toMatch(
      /^New moon at \d{1,2}:\d\d [ap]m \(Seoul time\)$/
    )
  })

  it('shows smoother hours only when two or more plus hours meet', () => {
    const shown = plain.days.filter((d) => d.hours)
    expect(shown.length).toBeGreaterThan(0)
    for (const d of shown) expect(d.hours).toMatch(/^\d{1,2}:\d\d [ap]m – \d{1,2}:\d\d [ap]m/)
  })

  it('keeps birth details out of calendar notes and counselor questions', () => {
    for (const d of plain.days) {
      const blob = [d.note.title, ...d.note.lines, d.ask].join('\n')
      expect(blob).not.toMatch(/1995|06:40|6:40|Feb(ruary)? 9/)
      expect(d.ask).toContain(`Dec ${d.d}, 2026`)
    }
  })

  it('is pure: same input, same output, input untouched', () => {
    const before = JSON.stringify(input.month)
    const again = buildPlainMonth(input)
    expect(again).toEqual(plain)
    expect(JSON.stringify(input.month)).toBe(before)
  })

  it('no birth time: keeps the hours when the helpful element is stable, hides them when not', () => {
    const stable = buildPlainMonth({ ...input, timeUnknown: true, balanceStable: true })
    expect(stable.days.map((d) => d.hours)).toEqual(plain.days.map((d) => d.hours))
    const unstable = buildPlainMonth({ ...input, timeUnknown: true, balanceStable: false })
    expect(unstable.days.every((d) => d.hours === null)).toBe(true)
  })
})
