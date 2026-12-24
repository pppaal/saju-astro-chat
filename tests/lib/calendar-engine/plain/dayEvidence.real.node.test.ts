/**
 * 'Why this mark' 근거(buildDayEvidence) — 진짜 엔진(Swiss Ephemeris)으로 cal4 프로토타입의
 * 9일(예시 인물 12/20 · 10 · 21 · 08 · 09 · 30 · 22, 합성 LA 1999 시각 미상 12/15 · 21)과 두 사람의
 * 12월 31일 전부를 잠근다(cal4 plan §3 · §7).
 *
 *  - 판정은 표시에서 오고 상위 8 부호 합과도 표시와도 맞는다(모든 날 — 중간 표시는 합에 맞는 문장,
 *    곡선 때문에 합이 표시와 어긋난 날은 'even' + 그달 비교 · liftsLow · pullsHigh). 몇 달 · 다른 존도.
 *  - 같은 뜻은 한 묶음: 12/20 의 일간 묶음은 5가지로 셌다. LA 12/21 뱀–원숭이는 한 push-pull 묶음.
 *  - 시트의 사주 줄은 2개까지(판정이 양쪽을 말하는데 한쪽만 보일 때만 3), 그날 1위 신호는 늘 카드에
 *    (12/10 · 12/22 의 Helper day).
 *  - 시진 칸 묶음은 맞닿은 칸만 잇는다(틈을 덮는 'around 1:30 am – 11:30 pm' 금지). 출생시각 미상 +
 *    도움 되는 오행이 시각에 기대면(Chicago 1994) 시각을 말하지 않는다. 달 → 개인 행성은 Chart
 *    details 에서도 분 없이.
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
const { cellLocationFor } = await import('@/lib/calendar-engine/cellLocation')
const { roundedClock } = await import('@/lib/calendar-engine/plain/smootherHours')
const { ASPECT_SYMBOL } = await import('@/lib/calendar-engine/plain/dayCross')

type PlainMonth = ReturnType<typeof plainMonthFromAssembled>
type Evidence = ReturnType<typeof buildDayEvidence>
type Driver = { name: string; source: string; polarity: number; importance: number }
type DayCrossT = import('@/lib/calendar-engine/plain/dayCross').DayCross

const NOW = new Date('2026-12-11T03:00:00Z')
const HANGUL = /[ㄱ-ㆎ가-힣]/
const HANJA = /[一-鿿]/
/** 엔진의 신살 영어 이름 — 건강 · 사고 같은 말이 섞여 쉬운 말에 쓰지 않는다(Chart details 에만 원래 이름). */
const ENGINE_STAR_EN =
  /Heavenly Benefactor|Hidden Stipend|Literary Star|Monthly Virtue|Heavenly Virtue|Peach Blossom|Traveling Horse|Blade Edge|White Tiger|Healer Star|Disaster Star|Robbery Star|Floral Canopy|Strong-Willed Star|Golden Carriage/
const TRAVEL = /travel/i
/** 누구에게나 같은 하늘의 일(밝은 별 · 빈 달 · 택일) — 내 차트와의 접촉이 아니다. */
const SKY = /^Sky event for everyone: /

const LA_1999_TU = {
  birthDate: '1999-08-30',
  birthTime: '12:00',
  birthTimeUnknown: true,
  gender: 'male' as const,
  latitude: 34.0522,
  longitude: -118.2437,
  timeZone: 'America/Los_Angeles',
}

/** 합성 — 출생시각 미상이고 도움 되는 오행이 출생 시각에 따라 바뀐다(natalBalanceStability 불안정). */
const CHI_1994_TU = {
  birthDate: '1994-03-14',
  birthTime: '12:00',
  birthTimeUnknown: true,
  gender: 'male' as const,
  latitude: 41.8781,
  longitude: -87.6298,
  timeZone: 'America/Chicago',
}

/** 합성 — Chicago 1994-03-12, 시각 미상. 12/1 · 12/15 는 그날 문장이 'both' 인 날. */
const CHI_0312_TU = {
  birthDate: '1994-03-12',
  birthTime: '12:00',
  birthTimeUnknown: true,
  gender: 'female' as const,
  latitude: 41.8781,
  longitude: -87.6298,
  timeZone: 'America/Chicago',
}

/** 합성 — Miami 2003, 시각 앎. 2026-12-11 은 그날 내림 전부가 섞인 일간 묶음에 든 들쭉날쭉한 날. */
const X2_MIAMI = {
  birthDate: '2003-04-17',
  birthTime: '08:05',
  gender: 'female' as const,
  latitude: 25.7617,
  longitude: -80.1918,
  timeZone: 'America/New_York',
}

/** 합성 — Seattle 1972, 시각 앎. New York 에서 본 2027-05-24 는 올림 · 내림 합이 같은 쉬어 가는 날. */
const X1_SEATTLE = {
  birthDate: '1972-11-03',
  birthTime: '23:40',
  gender: 'male' as const,
  latitude: 47.6062,
  longitude: -122.3321,
  timeZone: 'America/Los_Angeles',
}

interface Built {
  plain: PlainMonth
  /** 날짜 → buildDayEvidence 결과 + 그날 상위 8 + 1위 신호 혼자 넣었을 때의 묶음 키 */
  byIso: Map<
    string,
    {
      r: Evidence
      drivers: Driver[]
      mark: string
      topKey: string | undefined
      cross: DayCrossT | null
      /** The day's own piece of every two-hour window that counted, straight from the engine's signals. */
      windows: Record<'hours+' | 'hours-', Array<[string, string]>>
    }
  >
}

type Birth =
  | typeof SAMPLE_BIRTH
  | typeof LA_1999_TU
  | typeof CHI_1994_TU
  | typeof CHI_0312_TU
  | typeof X2_MIAMI
  | typeof X1_SEATTLE

async function build(birth: Birth, ym = '2026-12', viewZone?: string): Promise<Built> {
  const tu = 'birthTimeUnknown' in birth && birth.birthTimeUnknown
  const [y, m] = ym.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const natal = await buildNatalContext({ ...birth, now: NOW })
  const cellLocation = cellLocationFor(birth.timeZone, viewZone)
  const cells = await buildCalendar(
    natal,
    { start: `${ym}-01T00:00:00.000Z`, end: `${ym}-${last}T23:59:59.999Z`, granularity: 'day' },
    cellLocation ? { includeEvidence: false, cellLocation } : { includeEvidence: false }
  )
  const a = await assembleMonthTiers({
    natal,
    cells,
    lang: 'en',
    birthYear: Number(birth.birthDate.slice(0, 4)),
    targetYear: y,
    targetMonth: m,
    targetDay: 1,
    targetDayIso: `${ym}-01`,
    sex: '남',
    birthDisplay: '',
    whoBirthLine: '',
    place: '',
    focusDayCell: null,
    now: NOW,
    scope: 'month',
    ...(cellLocation ? { dayTimeZone: cellLocation.timeZone } : {}),
  })
  const timeZone = cellLocation?.timeZone ?? birth.timeZone
  const stable = balanceStableFor(birth, tu)
  const plain = plainMonthFromAssembled({
    locale: 'en',
    month: a.month,
    cells,
    dayMasterStem: a.user.ilgan.hanja,
    timeZone,
    timeUnknown: tu,
    balanceStable: stable,
    natal: plainNatalOf(natal, birth, tu),
  })
  const en = evidenceNatalOf(natal)
  const hoursMode = tu && !stable ? ('dependsOnHour' as const) : ('show' as const)
  const byIso: Built['byIso'] = new Map()
  for (const c of a.month.calendar) {
    const iso = `${ym}-${String(c.d).padStart(2, '0')}`
    const day = plain.days[c.d - 1]
    const ec = cells.find((x) => x.datetime.slice(0, 10) === iso)
    const drivers = (c.drivers ?? []) as Driver[]
    const input = {
      drivers: c.drivers ?? [],
      signals: ec?.signals ?? [],
      facts: ec?.dayFacts ?? null,
      cross: c.cross ?? null,
      natal: en,
      mark: day.k,
      locale: 'en' as const,
      hoursMode,
    }
    const r = buildDayEvidence(input)
    const windows: Record<'hours+' | 'hours-', Array<[string, string]>> = {
      'hours+': [],
      'hours-': [],
    }
    for (const d of c.drivers ?? []) {
      const w = (ec?.signals.find((s) => s.id === d.id)?.evidence?.detail ?? {}) as Record<
        string,
        string
      >
      if (w.clockStart)
        windows[d.polarity > 0 ? 'hours+' : 'hours-'].push(
          w.segment ? [w.pieceStart, w.pieceEnd] : [w.clockStart, w.clockEnd]
        )
    }
    // 1위 신호가 어느 묶음 키로 가는지 — 그 신호 하나만 넣어 본다(묶는 규칙은 신호마다 정해진다).
    const topKey = drivers.length
      ? buildDayEvidence({ ...input, drivers: (c.drivers ?? []).slice(0, 1) }).ev.groups[0]?.key
      : undefined
    byIso.set(iso, {
      r,
      drivers,
      mark: day.k,
      topKey,
      cross: (c.cross ?? null) as DayCrossT | null,
      windows,
    })
  }
  return { plain, byIso }
}

let sample: Built
let la: Built
const day = (b: Built, iso: string) => b.plain.days.find((d) => d.iso === iso)!
const evOf = (b: Built, iso: string) => day(b, iso).ev!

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

  it('at most 2 saju rows (3 only to show a missing side); the day’s #1 signal is always on the card', () => {
    for (const b of [sample, la]) {
      for (const [iso, { topKey }] of b.byIso) {
        const ev = evOf(b, iso)
        const both = ev.verdict === 'even' || ev.verdict === 'swing' || ev.verdict === 'swingSmall'
        expect(ev.saju.length, iso).toBeLessThanOrEqual(both ? 3 : 2)
        const card = [...ev.saju.map((r) => r.key), ev.astro?.key]
        expect(card, iso).toContain(topKey)
      }
    }
    expect(evOf(sample, '2026-12-10').saju.map((r) => r.text)).toContain('Helper day')
    expect(evOf(sample, '2026-12-22').saju.map((r) => r.text)).toContain('Helper day')
  })

  it('the astrology row is the top-ranked contact with your chart that counted, else a sky event for everyone, or none', () => {
    for (const b of [sample, la]) {
      for (const [iso, { drivers, topKey }] of b.byIso) {
        const ev = evOf(b, iso)
        const astroKeys = drivers.filter((d) => d.source === 'astro').map((d) => `astro:${d.name}`)
        if (!astroKeys.length) {
          expect(ev.astro, iso).toBeNull()
          expect(ev.astroNone, iso).toBeTruthy()
          continue
        }
        expect(astroKeys, iso).toContain(ev.astro!.key)
        const mine = ev.groups.filter((g) => g.system === 'astrology' && !SKY.test(g.text))
        const both = ['even', 'swing', 'swingSmall'].includes(ev.verdict)
        if (ev.astro!.key === topKey || both) continue
        // Otherwise: the first-ranked contact with the chart, or the first sky event if none.
        const want = mine.length ? mine[0].key : astroKeys[0]
        expect(ev.astro!.key, iso).toBe(want)
      }
    }
    const a = evOf(la, '2026-12-21').astro!
    expect(a.text).toBe('Moon opposite your birth Mars')
    expect(a.tag).toEqual({ size: 'big', dir: 'pull' })
    // No birth time: a Moon contact to a personal planet gets a part of day, not minutes.
    expect(a.when).toBe('late morning')
    expect(a.when).not.toMatch(/\d/)
  })

  it('size tags follow the fixed bands; days whose verdict names both sides show a lift and a pull', () => {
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
        // 판정이 양쪽을 말하는 날('about even' · 'can swing')엔 카드에 올림과 내림이 함께 보인다.
        if (ev.verdict === 'even' || ev.verdict === 'swing' || ev.verdict === 'swingSmall') {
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

  it('plain words only: no Hangul, Hanja, engine star names or off-limits topics, almanac fold included', () => {
    for (const b of [sample, la]) {
      for (const d of b.plain.days) {
        const ev = d.ev!
        const reasons = [...ev.saju, ...(ev.astro ? [ev.astro] : []), ...ev.groups]
        const texts = [
          ...reasons.flatMap((r) => [r.text, r.long, r.when, r.mean, r.ways]),
          ev.share.text,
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
    // The almanac fold (EN) is plain words too: no Hanja, Hangul or romanized names.
    for (const b of [sample, la])
      for (const d of b.plain.days)
        for (const r of d.why.details) {
          const t = `${r.label} ${r.text}`
          expect(HANGUL.test(t), `${d.iso}: ${t}`).toBe(false)
          expect(HANJA.test(t), `${d.iso}: ${t}`).toBe(false)
          expect(t, `${d.iso}: ${t}`).not.toMatch(/gwiin|cheoneul|pyeongwan|jiji-|banhap|lift \d/i)
        }
    // 'Helper day' is explained by the day's animal, not by the word again.
    const helper = day(sample, '2026-12-10').ev!.groups.find((r) => r.key === 'marker:천을귀인')!
    expect(helper.long).toMatch(/^Helper day \(.*\)$/)
    expect(helper.long).not.toMatch(/\bhelp from others\b|\bmarker\b/)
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

const hm = (x: string) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5))

/**
 * 엔진의 두 시간 칸들(그날 안 구간 — 자정에서 나뉜 조각은 '00:00–01:53' · '23:53–24:00') → 맞닿은 칸끼리
 * 이은 구간(30분 반올림 시계). 분으로 정렬한다.
 */
function hourRuns(windows: ReadonlyArray<[string, string]>): string[] {
  const ws = windows.map((w) => [...w] as [string, string]).sort((a, b) => hm(a[0]) - hm(b[0]))
  const runs: Array<[string, string]> = []
  for (const [a, b] of ws) {
    const last = runs[runs.length - 1]
    if (last && last[1] === a) last[1] = b
    else runs.push([a, b])
  }
  return runs.map(([a, b]) => `${roundedClock(a, 'en')} – ${roundedClock(b, 'en')}`)
}

describeRealEphemeris("'Why this mark' across months and zones (synthetic people)", () => {
  let months: Array<[string, Built]> = []
  beforeAll(async () => {
    months = [
      ['sample Dec 2026 (Seoul)', sample ?? (await build(SAMPLE_BIRTH))],
      ['LA Feb 2027 (LA)', await build(LA_1999_TU, '2027-02')],
      ['LA Feb 2027 (New York)', await build(LA_1999_TU, '2027-02', 'America/New_York')],
      [
        'sample Jan 2027 (Los Angeles)',
        await build(SAMPLE_BIRTH, '2027-01', 'America/Los_Angeles'),
      ],
      ['Chicago Jan 2027 (Chicago)', await build(CHI_1994_TU, '2027-01')],
      ['LA Jun 2027 (LA)', await build(LA_1999_TU, '2027-06')],
      ['LA Jun 2027 (New York)', await build(LA_1999_TU, '2027-06', 'America/New_York')],
      ['Miami Dec 2026 (New York)', await build(X2_MIAMI, '2026-12')],
      ['Miami Apr 2027 (New York)', await build(X2_MIAMI, '2027-04')],
      ['Seattle May 2027 (New York)', await build(X1_SEATTLE, '2027-05', 'America/New_York')],
      [
        'sample Dec 2026 (Los Angeles)',
        await build(SAMPLE_BIRTH, '2026-12', 'America/Los_Angeles'),
      ],
      ['Chicago (Mar 12) Dec 2026 (Chicago)', await build(CHI_0312_TU, '2026-12')],
    ]
  }, 300_000)

  it('the verdict agrees with the bars and with the mark on every day', () => {
    let curve = 0
    for (const [name, b] of months) {
      for (const [iso, { r, mark }] of b.byIso) {
        expect(r.verdictOk, `${name} ${iso} ${mark} ${r.ev.verdict}`).toBe(true)
        const { lift, pull } = r.ev.balance
        // 좋은 날은 'More pulled …' 로 끝나지 않고, 쉬어 가는 날은 'More lifted …' 로 끝나지 않는다.
        if (mark === 'easy' && lift >= pull) {
          expect(['even', 'liftsLow'], `${name} ${iso}`).toContain(r.ev.verdict)
          curve++
        }
        if ((mark === 'good' || mark === 'best') && pull >= lift) {
          expect(['even', 'pullsHigh'], `${name} ${iso}`).toContain(r.ev.verdict)
          curve++
        }
        // 몫 문장의 방향은 표시와 반대가 아니다.
        if (mark === 'easy') expect(r.ev.share.text, iso).not.toMatch(/astrology's lifts/)
        if (mark === 'good' || mark === 'best')
          expect(r.ev.share.text, iso).not.toMatch(/astrology's pulls/)
      }
    }
    // LA Feb 2027 holds take-it-easy days whose top 8 lifted about as much as it pulled.
    expect(curve).toBeGreaterThan(0)
  })

  it('two bars that look the same never get a one-sided sentence', () => {
    const w = (x: number) => Math.max(2, Math.min(100, Math.round((x / 26) * 100)))
    for (const [name, b] of months) {
      for (const [iso, { r }] of b.byIso) {
        const { lift, pull } = r.ev.balance
        if (w(lift) === w(pull) || lift.toFixed(1) === pull.toFixed(1))
          expect(['lifts', 'pulls'], `${name} ${iso}`).not.toContain(r.ev.verdict)
      }
    }
    // Seattle person seen from New York, May 24 2027 (take it easy): 11.24 / 11.24.
    const seattle = months.find(([n]) => n.startsWith('Seattle'))![1]
    const m24 = evOf(seattle, '2027-05-24')
    expect(m24.balance.lift.toFixed(1)).toBe(m24.balance.pull.toFixed(1))
    expect([m24.verdict, m24.verdictSub]).toEqual(['even', 'curveLow'])
  })

  it('when the verdict names both sides, the card shows both (mixed groups count; big for a big swing)', () => {
    for (const [name, b] of months) {
      for (const d of b.plain.days) {
        const ev = d.ev
        if (!ev || !['even', 'swing', 'swingSmall'].includes(ev.verdict)) continue
        const rows = [...ev.saju, ...(ev.astro ? [ev.astro] : [])]
        expect(ev.saju.length, `${name} ${d.iso}`).toBeLessThanOrEqual(3)
        const min = ev.verdict === 'swing' ? 4 : 0
        expect(
          rows.some((r) => r.lift > min),
          `${name} ${d.iso} ${ev.verdict} lift`
        ).toBe(true)
        expect(
          rows.some((r) => r.pull > min),
          `${name} ${d.iso} ${ev.verdict} pull`
        ).toBe(true)
      }
    }
    // Miami Dec 11 2026: the whole 9.66 pull sits in the day-stem group, which is mixed.
    const miami = months.find(([n]) => n.startsWith('Miami Dec'))![1]
    const d11 = evOf(miami, '2026-12-11')
    expect(d11.verdict).toBe('swingSmall')
    const stem = d11.saju.find((r) => r.key === 'stem')!
    expect(stem.tag.dir).toBe('mix')
    expect(stem.pull).toBeGreaterThan(9)
    // Miami Apr 25 2027 ('Big lifts and big pulls'): the one big lift is in the mixed stem group.
    const apr = months.find(([n]) => n.startsWith('Miami Apr'))![1]
    const a25 = evOf(apr, '2027-04-25')
    expect(a25.verdict).toBe('swing')
    expect(a25.saju.some((r) => r.key === 'stem' && r.lift > 5)).toBe(true)
  })

  it("a 'both' sentence, the card's astrology row and 'Do they agree?' name the same contact", () => {
    let both = 0
    for (const [name, b] of months) {
      for (const [iso, { r, cross, topKey }] of b.byIso) {
        if (cross?.case !== 'both' || !cross.sky) continue
        both++
        const ev = r.ev
        const x = cross.sky.contact
        const key = `astro:${x.body} ${ASPECT_SYMBOL[x.aspect]} ${x.target}`
        expect(ev.agree[0], `${name} ${iso}`).toMatch(/^Both land on /)
        // The card shows that contact unless the day's #1 signal holds the astrology row.
        if (ev.astro!.key !== topKey) expect(ev.astro!.key, `${name} ${iso}`).toBe(key)
        else if (ev.astro!.key !== key) expect(ev.agree[0], `${name} ${iso}`).toMatch(/, through /)
      }
    }
    expect(both).toBeGreaterThan(0)
    // Chicago (no birth time), Dec 1 2026: the sentence's Moon–Jupiter contact, not Antares.
    const chi = months.find(([n]) => n.startsWith('Chicago (Mar 12)'))![1]
    const d1 = day(chi, '2026-12-01')
    expect(d1.line).toMatch(/^Your saju and astrology both bring up ideas and creative work/)
    expect(d1.ev!.astro!.text).toBe('Moon in step with your birth Jupiter')
    // The star is named once, in its own row: no second line says that something shared also counted.
    expect(d1.ev!.groups.filter((r) => SKY.test(r.text))).toHaveLength(1)
    expect(d1.ev).not.toHaveProperty('astroMore')
    expect(d1.ev!.agree[0]).toMatch(/^Both land on ideas and creative work\. /)
  })

  it('fixed stars and the void Moon read as sky events for everyone, never as a contact with your chart', () => {
    let skyRows = 0
    for (const [name, b] of months) {
      for (const d of b.plain.days) {
        const ev = d.ev
        if (!ev) continue
        for (const g of ev.groups) {
          if (g.system !== 'astrology') continue
          expect(g.text, `${name} ${d.iso}`).not.toMatch(
            /meets the star|^The Moon is between signs/
          )
          if (/ star /.test(g.text)) expect(g.text, `${name} ${d.iso}`).toMatch(SKY)
        }
        if (!ev.astro || !SKY.test(ev.astro.text)) continue
        skyRows++
        // The meaning line makes no size claim the tag could contradict, and 'Do they agree?'
        // never blames the missing birth time for a sky event.
        expect(ev.astro.mean, `${name} ${d.iso}`).not.toMatch(/small|big|minor/i)
        expect(ev.agree.join(' '), `${name} ${d.iso}`).not.toMatch(/without a birth time/)
        // (A 'both' sentence compares its own contact instead — see the test above.)
        if (ev.agree.length && !/^Both land on /.test(ev.agree[0]))
          expect(ev.agree[0], `${name} ${d.iso}`).toMatch(/is a sky event for everyone/)
      }
    }
    expect(skyRows).toBeGreaterThan(0)
    // Sample person seen from Los Angeles, Dec 24 2026: Sirius is the only astrology that counted.
    const la24 = evOf(months.find(([n]) => n === 'sample Dec 2026 (Los Angeles)')![1], '2026-12-24')
    expect(la24.astro!.text).toBe(
      'Sky event for everyone: the Moon is at the same degree of the zodiac as the star Sirius'
    )
    expect(la24.agree[0]).toBe(
      'Saju lands on work. The astrology that counted is a sky event for everyone, so it doesn’t point at one part of your life.'
    )
  })

  it('hour windows: only touching windows are joined, and the card never names hours it withholds', () => {
    for (const [name, b] of months) {
      const depends = name.startsWith('Chicago')
      for (const d of b.plain.days) {
        for (const g of d.ev?.groups ?? []) {
          if (g.key !== 'hours+' && g.key !== 'hours-') continue
          if (depends) {
            expect(`${g.text} ${g.long}`, `${name} ${d.iso}`).not.toMatch(/\d:\d\d/)
            expect(g.when, `${name} ${d.iso}`).toBe('the hours depend on your birth time')
            continue
          }
          const ranges = [...g.text.matchAll(/(\d{1,2}:\d\d [ap]m) – (\d{1,2}:\d\d [ap]m)/g)].map(
            (m) => `${m[1]} – ${m[2]}`
          )
          // 칸은 그날 안 구간이다 — 자정을 넘는 칸(끝 < 시작)이 없다.
          const windows = b.byIso.get(d.iso)!.windows[g.key]
          for (const [from, to] of windows)
            expect(hm(to), `${name} ${d.iso} ${from}–${to}`).toBeGreaterThan(hm(from))
          const runs = hourRuns(windows)
          expect(ranges.length, `${name} ${d.iso} ${g.text}`).toBeGreaterThan(0)
          for (const r of ranges) expect(runs, `${name} ${d.iso} ${g.text}`).toContain(r)
        }
      }
    }
    // A Rat-hour piece just after midnight started the night before; it is shown as
    // 12:00 am – 2:00 am and never joins a window that ends at midnight (LA Jun 18 2027).
    for (const name of ['LA Jun 2027 (LA)', 'LA Jun 2027 (New York)']) {
      const b = months.find(([n]) => n === name)![1]
      const j18 = day(b, '2027-06-18')
      const g = j18.ev!.groups.find((x) => x.key === 'hours+')!
      expect(g.text, name).toBe(
        'Smoother two-hour windows, around 12:00 am – 4:00 am and 8:00 pm – 12:00 am'
      )
      expect(j18.hours, name).toBe('8:00 pm – 12:00 am')
      expect(
        b.byIso
          .get('2027-06-18')!
          .windows['hours+'].map((w) => w[0])
          .sort()[0],
        name
      ).toBe('00:00')
    }
    // The preview sample on Dec 23 (Seoul): two runs, not one span over the gap.
    const s23 = evOf(sample, '2026-12-23').groups.find((g) => g.key === 'hours+')!
    expect(s23.text).toBe(
      'Smoother two-hour windows, around 1:30 am – 3:30 am and 7:30 pm – 11:30 pm'
    )
  })

  it('no birth time: Moon contacts to the Sun, Mercury, Venus or Mars carry no minutes', () => {
    let seen = 0
    for (const [name, b] of months) {
      if (!/^(LA|Chicago)/.test(name)) continue // birth time unknown only
      for (const d of b.plain.days)
        for (const r of d.ev?.groups ?? []) {
          if (!/^Moon .* your birth (Sun|Mercury|Venus|Mars)\b/.test(r.text)) continue
          seen++
          expect(`${r.text} ${r.long} ${r.when ?? ''}`, `${name} ${d.iso}`).not.toMatch(/\d:\d\d/)
        }
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('second saju rows say whether the element helps or is harder for the chart', () => {
    for (const [name, b] of months) {
      for (const d of b.plain.days) {
        for (const r of d.ev?.saju.slice(1) ?? []) {
          if (r.key !== 'stem' && r.key !== 'branchFlow') continue
          expect(r.text, `${name} ${d.iso}`).toMatch(
            /helps your chart|harder for your chart|day pairs with/
          )
        }
      }
    }
  })
})
