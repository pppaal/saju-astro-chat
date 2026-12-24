/**
 * 화면 풀이 짝 표(golden pairs) — 진짜 엔진(Swiss Ephemeris)으로 예시 · Austin · Chicago(시각 미상)
 * × 2026-11 · 2026-12 · 2027-01 을 만들고, 화면이 풀이를 거쳐 그리는 글을 모두 glossEn 에 넣어 바꾼 짝
 * (규칙 · 엔진 글 → 보이는 글)을 모은다(build plan r2 §3.2).
 *
 *  - 모은 짝은 모두 검토된 표(plainGloss.pairs.json)에 있어야 한다 — 엔진 말이 바뀌어 새 짝이
 *    생기면 사람이 보고 표에 넣기 전까지 실패한다(fails closed). 표의 짝이 더는 안 나와도 실패한다
 *    (표가 실제 엔진 말과 함께 간다).
 *  - 보이는 글에 남는 말(residue)이 없다, 금지 말도 없다, 두 번 불러도 같다.
 *  - KO 달의 글은 gloss(…, 'ko') 를 거쳐도 바이트 그대로다.
 *
 * 그리는 곳(UI)이 풀이에 넣는 글 — TodayCard · DayRead · EvidenceCard · SamplePeek:
 *  하루 한 줄(lineParts.rest, 없으면 line · 지난 날은 'that day'), 'Why:'(because.short),
 *  등급 첫 문장, 판정 문장(verdictWords), 근거 줄(saju · astro 의 long)과 뜻 줄(mean),
 *  몫 문장(share.text), Good for · Try not to · Tip, 그날의 달력 메모(events), 'For checking against an
 *  almanac' 접힘의 줄(why.details 의 label · head · text).
 *
 * 표를 새로 쓰려면(검토 뒤에만): UPDATE_GLOSS_PAIRS=1 로 이 파일을 돌린다.
 *
 * @vitest-environment node
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { it, expect, vi, beforeAll } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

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
const { loadPlainMonth, natalLoader } = await import('@/app/calendar/plainMonthServer')
const { gloss, glossEn } = await import('@/lib/calendar-engine/plain/plainGloss')
const { verdictWords } = await import('@/lib/calendar-engine/plain/plainWords')
const { foldReasons } = await import('@/lib/calendar-engine/plain/dayAnswer')
const { lunarYearAnimal } = await import('@/lib/calendar-engine/plain/lunarYearAnimal')
const { undateText } = await import('@/lib/calendar-engine/derivers/datedText')
const { HONESTY_BANNED_EN } = await import('@/lib/calendar-engine/plain/plainCalendar')

type Plain = Awaited<ReturnType<typeof loadPlainMonth>>
interface Pair {
  rule: string
  engine: string
  shown: string
}

const PAIRS_FILE = join(__dirname, 'plainGloss.pairs.json')
const NOW = new Date('2026-12-18T18:00:00Z')
const BIRTHS = [
  {
    id: 'sample-1995',
    tu: false,
    dayZone: 'America/Chicago',
    b: {
      birthDate: '1995-02-09',
      birthTime: '06:40',
      gender: 'male' as const,
      latitude: 37.5665,
      longitude: 126.978,
      timeZone: 'Asia/Seoul',
    },
  },
  {
    id: 'austin-1992',
    tu: false,
    dayZone: null,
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
    dayZone: null,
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
]
const MONTHS = ['2026-11', '2026-12', '2027-01']
const TODAY = '2026-12-18'

/** 하루가 화면에 그리는, 풀이를 거치는 글(EN · KO 같은 자리). */
function drawn(pm: Plain, L: 'en' | 'ko'): string[] {
  const out: string[] = []
  for (const d of pm.days) {
    const t = (s: string) => (d.iso === TODAY ? s : (undateText(s, L === 'ko') ?? s))
    out.push(t(d.lineParts?.rest ?? d.line))
    out.push(d.why.grade[0]?.replace(/^Graded on a curve: /, '').split('. ')[0] ?? '')
    for (const g of d.good) out.push(g.t)
    out.push(...d.tryNot)
    if (d.tip) out.push(t(d.tip))
    const ev = d.ev
    if (ev) {
      out.push(ev.because.short ?? ev.because.text)
      const v = verdictWords(ev, L)
      out.push(v.text, v.sub ?? '')
      // 뜻 한 줄(mean)은 카드 자신의 줄에만 있다.
      out.push(...ev.saju.map((r) => r.mean ?? ''))
      for (const r of [...foldReasons(d), ...(ev.astro ? [ev.astro] : [])])
        out.push(r.long, r.mean ?? '')
      out.push(ev.share.text)
    }
    for (const e of pm.events.filter((x) => x.d === d.d)) out.push(e.text)
    // 'For checking against an almanac' 접힘의 줄(이름 · 굵은 이름 · 글).
    for (const r of d.why.details) out.push(r.label, r.head ?? '', r.text)
  }
  return out.filter(Boolean)
}

const RESIDUE = [
  /\bsaju\b/i,
  /\bastrology\b(?<!Korean astrology)(?<!Korean-astrology)(?<!Western astrology)/,
  /\bpush and pull\b/,
  /\b(?:big|medium|small) (?:lift|pull)\b/,
  /\bpull(?:s|ed)? (?:the day |it )?down\b/,
  /\bbirth-year (?:Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Monkey|Rooster|Dog|Pig)\b/,
  /\byour (?:birth )?(?:Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Chiron)\b(?! sign)/,
  /\byour chart\b/,
]
const BANNED = [
  /\bagree/i,
  /both bring up/i,
  /saju and astrology/i,
  /astrology and saju/i,
  /don'?t miss|come back tomorrow|check back|unlock|streak/i,
]

describeRealEphemeris('plain gloss: reviewed engine -> shown pairs (3 births x 3 months)', () => {
  const built = new Map<string, Plain>()
  beforeAll(async () => {
    for (const { id, b, tu, dayZone } of BIRTHS)
      for (const locale of ['en', 'ko'] as const)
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
              dayZone,
            })
          )
  }, 900_000)

  it('every pair the screen makes is in the reviewed table, and the table has no stale pairs', () => {
    const seen = new Map<string, Pair>()
    for (const { id, b } of BIRTHS) {
      const lunar = lunarYearAnimal(b.birthDate) ?? undefined
      for (const ym of MONTHS)
        for (const text of drawn(built.get(`${id}|en|${ym}`)!, 'en'))
          glossEn(text, {
            lunarYearAnimal: lunar,
            onMatch: (rule, engine, shown) =>
              seen.set(`${rule}\u0000${engine}`, { rule, engine, shown }),
          })
    }
    const got = [...seen.values()].sort(
      (a, b) => a.rule.localeCompare(b.rule) || a.engine.localeCompare(b.engine)
    )
    if (process.env.UPDATE_GLOSS_PAIRS === '1')
      writeFileSync(PAIRS_FILE, `${JSON.stringify(got, null, 2)}\n`)
    const table = JSON.parse(readFileSync(PAIRS_FILE, 'utf8')) as Pair[]
    const key = (p: Pair) => `${p.rule}\u0000${p.engine}\u0000${p.shown}`
    const known = new Set(table.map(key))
    const now = new Set(got.map(key))
    const unreviewed = got.filter((p) => !known.has(key(p)))
    const stale = table.filter((p) => !now.has(key(p)))
    expect(
      unreviewed,
      'new engine -> shown pairs: review, then add to plainGloss.pairs.json'
    ).toEqual([])
    expect(stale, 'pairs no longer made by the engine: remove from plainGloss.pairs.json').toEqual(
      []
    )
    expect(got.length).toBeGreaterThan(80)
  })

  it('the shown text has no engine residue or banned words, and glossing twice changes nothing', () => {
    const bad: string[] = []
    let n = 0
    for (const { id, b } of BIRTHS) {
      const opts = { lunarYearAnimal: lunarYearAnimal(b.birthDate) ?? undefined }
      for (const ym of MONTHS)
        for (const text of drawn(built.get(`${id}|en|${ym}`)!, 'en')) {
          n++
          const shown = glossEn(text, opts)
          if (glossEn(shown, opts) !== shown) bad.push(`not idempotent: ${shown}`)
          for (const re of [...RESIDUE, ...BANNED, ...HONESTY_BANNED_EN])
            if (re.test(shown)) bad.push(`${re.source}: ${shown}`)
        }
    }
    expect(n).toBeGreaterThan(2000)
    expect([...new Set(bad)].slice(0, 400), `${bad.length} bad`).toEqual([])
  })

  it('KO month text comes back byte-identical', () => {
    for (const { id } of BIRTHS)
      for (const ym of MONTHS) {
        const ko = drawn(built.get(`${id}|ko|${ym}`)!, 'ko')
        expect(ko.length).toBeGreaterThan(100)
        expect(ko.map((s) => gloss(s, 'ko'))).toEqual(ko)
      }
  })

  it('golden rows: lineParts.rest and because.short (T3, T4) for the spec days, Dec 2026', () => {
    const row = (id: string, d: number) => {
      const day = built.get(`${id}|en|2026-12`)!.days[d - 1]
      return [day.k, day.lineParts?.rest, day.ev?.because.short]
    }
    // A bigger astrology clause: the astrology clause alone, with its own frame.
    expect(row('sample-1995', 4)).toEqual([
      'good',
      'Your own plans tend to move more easily.',
      'In astrology, the Moon passing the star Arcturus adds a big lift.',
    ])
    expect(row('sample-1995', 14)).toEqual([
      'mixed',
      'Thinking can feel scattered.',
      'In astrology, the Moon opposite your Mars adds a big pull.',
    ])
    // A lift and a pull of the same size: both clauses stay.
    expect(row('sample-1995', 22)).toEqual([
      'ordinary',
      'Time with others tends to feel easy.',
      // 'in astrology,' would make 23 words, so the astrology name is shortened like the engine's own.
      'In saju, a pairing with your birth-day Goat is a medium lift; in astrology, a Moon contact adds a medium pull.',
    ])
    expect(row('sample-1995', 20)).toEqual([
      'good',
      'Support from people close to you tends to come easily.',
      "In saju, the day's Earth, which helps your chart, is a big lift.",
    ])
    expect(row('austin-1992', 4)[2]).toBe(
      'In astrology, the Moon passing the star Arcturus adds a big lift.'
    )
    expect(row('austin-1992', 5)[2]).toBe(
      'In astrology, the Moon touching your Jupiter adds a medium lift.'
    )
    expect(row('austin-1992', 10)[2]).toBe(
      'In astrology, the Moon touching your Jupiter adds a medium lift.'
    )
    expect(row('austin-1992', 20)).toEqual([
      'mixed',
      'Tasks can start and stall.',
      'In astrology, the Moon touching your Saturn adds a medium pull.',
    ])
    // A bigger saju clause, and the quiet-planets tail dropped (T2).
    expect(row('austin-1992', 18)).toEqual([
      'easy',
      'Home and family can feel touchy.',
      'In saju, the Tiger day set against your birth-year Monkey is a big pull.',
    ])
    expect(row('chicago-1988-tu', 18)).toEqual([
      'ordinary',
      'Your own plans tend to move more easily.',
      "In saju, the day's Fire pairing with your core Metal is a medium lift.",
    ])
    // Shown words (gloss) for one of them.
    expect(glossEn(row('sample-1995', 22)[2]!, { lunarYearAnimal: 'Pig' })).toBe(
      'In Korean astrology, a pairing with your birth-day animal (Goat) lifts the day somewhat; in Western astrology, a Moon contact slows the day somewhat.'
    )
  })

  it('the sample (born after both Ipchun and the lunar new year) reads "zodiac animal"; others keep "birth-year animal"', () => {
    // 1995-02-09: saju year Pig = lunar-new-year Pig.
    expect(lunarYearAnimal('1995-02-09')).toBe('Pig')
    const all = (id: string, animal?: string) =>
      MONTHS.flatMap((ym) => drawn(built.get(`${id}|en|${ym}`)!, 'en')).map((s) =>
        glossEn(s, { lunarYearAnimal: animal })
      )
    const sample = all('sample-1995', 'Pig').join('\n')
    if (
      /birth-year/.test(
        MONTHS.map((ym) => drawn(built.get(`sample-1995|en|${ym}`)!, 'en')).join('\n')
      )
    )
      expect(sample).toMatch(/your zodiac animal \(Pig\)/)
    expect(sample).not.toMatch(/birth-year animal \(Pig\)/)
    // Without a lunar animal the safe form stays.
    expect(all('sample-1995').join('\n')).not.toMatch(/zodiac animal/)
  })
})
