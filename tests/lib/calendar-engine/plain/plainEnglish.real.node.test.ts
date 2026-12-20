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
 *  - 하루 한 문장 'Why:'(step 2): 22 낱말 이하(EN · KO), 카드가 이미 고른 사주 줄(표시가 있는
 *    날은 띠 방향이 표시와 같은 줄 가운데 가장 큰 줄) · 점성 줄만 말하고 그 줄의 크기 · 방향 띠를
 *    그대로 쓴다. 문장의 오행 · 띠 · 행성 ·
 *    별 이름은 그 줄의 글에 있는 것뿐. 'agree' · 'today' · 'because' 같은 말은 없다.
 *  - 10점 막대의 수(sajuParts)는 몫 문장의 수와 같다(같은 반올림).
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
const { MARKER, BECAUSE_MAX_WORDS, wordCount, clauseRank } =
  await import('@/lib/calendar-engine/plain/dayEvidenceWords')
const { TERM_BY_BRANCH, HONESTY_BANNED_EN } =
  await import('@/lib/calendar-engine/plain/plainCalendar')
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

  /** 'a big lift' · 'a push and pull' — 카드 줄의 띠(tag)를 문장 말로. */
  const tagNoun = (t: { size: string | null; dir: string }) =>
    t.dir === 'mix' || !t.size ? 'a push and pull' : `a ${t.size} ${t.dir}`
  const ELEMENTS = /\b(Wood|Fire|Earth|Metal|Water)\b/g
  const ANIMALS = /\b(Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Monkey|Rooster|Dog|Pig)\b/g
  const BODIES =
    /\b(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Chiron|North Node|Lilith|rising sign|base of your chart|top of your chart|Lot of \w+)\b/g
  const STAR = /\bstar (\w+)/g
  /** 문장 조각의 이름 낱말이 모두 그 줄의 글(text · long · mean)에 있는가. */
  const namesOutside = (part: string, rowText: string): string[] => {
    const words = [
      ...[...part.matchAll(ELEMENTS)].map((m) => m[1]),
      ...[...part.matchAll(ANIMALS)].map((m) => m[1]),
      ...[...part.matchAll(BODIES)].map((m) => m[1]),
      ...[...part.matchAll(STAR)].map((m) => m[1]),
      ...[...part.matchAll(/“([^”]+)”/g)].map((m) => m[1]),
    ]
    return words.filter((w) => !rowText.includes(w))
  }
  const WHY_EN =
    /^In saju, (.+) (?:is|are) (a (?:big|medium|small) (?:lift|pull)|a push and pull); (?:(.+) adds (a (?:big|medium|small) (?:lift|pull)|a push and pull)|the planets add (a (?:big|medium|small) (?:lift|pull)|a push and pull)|the planets add too little to count|no planet touches your chart closely)\.$/

  it("Why sentence: 22 words or fewer every day, EN and KO, and never claims the two 'agree'", () => {
    let n = 0
    const bad: string[] = []
    for (const { id } of BIRTHS)
      for (const locale of LOCALES)
        for (const ym of MONTHS)
          for (const d of built.get(`${id}|${locale}|${ym}`)!.days) {
            if (!d.ev) continue
            n++
            const t = d.ev.because.text
            if (wordCount(t) > BECAUSE_MAX_WORDS) bad.push(`${id} ${d.iso} ${locale} long: ${t}`)
            if (locale === 'en') {
              for (const h of jargonHits(t)) bad.push(`${id} ${d.iso} jargon ${h}: ${t}`)
              for (const re of HONESTY_BANNED_EN)
                if (re.test(t)) bad.push(`${id} ${d.iso} banned ${re.source}: ${t}`)
              if (/\b(agree\w*|confirm\w*|today|because|why|both)\b/i.test(t))
                bad.push(`${id} ${d.iso} claim: ${t}`)
            } else if (/맞아|같은 쪽|확인/.test(t)) bad.push(`${id} ${d.iso} claim: ${t}`)
            // The calendar note carries the same sentence.
            if (!d.note.lines.some((l) => l.endsWith(t))) bad.push(`${id} ${d.iso} note`)
          }
    expect(n).toBe(BIRTHS.length * LOCALES.length * 365)
    expect(bad.slice(0, 10), `${bad.length} bad`).toEqual([])
  })

  it("Why sentence names only the reasons the card already picked, with the card's own size words", () => {
    const bad: string[] = []
    let named = 0
    for (const { id } of BIRTHS)
      for (const ym of MONTHS)
        for (const d of built.get(`${id}|en|${ym}`)!.days) {
          const ev = d.ev!
          const b = ev.because
          const where = `${id} ${d.iso} :: ${b.text}`
          // 사주 줄: 표시가 있는 날은 띠 방향이 표시와 같은 줄 가운데 그 쪽이 가장 큰 줄(같으면 앞),
          // 그런 줄이 없으면 카드 사주 줄 가운데 그 쪽이 가장 큰 줄. 보통 날은 첫 줄.
          const dir = d.k === 'best' || d.k === 'good' ? 1 : d.k === 'easy' ? -1 : 0
          let want = 0
          if (dir !== 0) {
            const side = (x: (typeof ev.saju)[number]) => (dir > 0 ? x.lift : x.pull)
            const same = ev.saju.flatMap((r, i) =>
              r.tag.dir === (dir > 0 ? 'lift' : 'pull') ? [i] : []
            )
            const pool = same.length ? same : ev.saju.map((_, i) => i)
            want = pool[0] ?? 0
            for (const i of pool) if (side(ev.saju[i]) > side(ev.saju[want])) want = i
          }
          if (b.saju !== want) bad.push(`pick ${b.saju} != ${want}: ${where}`)
          if (b.astro !== (ev.astro !== null)) bad.push(`astro flag: ${where}`)
          const m = WHY_EN.exec(b.text)
          if (!m) {
            bad.push(`shape: ${where}`)
            continue
          }
          const row = ev.saju[b.saju]
          if (m[2] !== tagNoun(row.tag))
            bad.push(`saju size ${m[2]} vs ${tagNoun(row.tag)}: ${where}`)
          const rowText = [row.text, row.long, row.mean ?? ''].join(' ')
          for (const w of namesOutside(m[1], rowText)) bad.push(`saju name ${w}: ${where}`)
          if (ev.astro) {
            const size = m[4] ?? m[5]
            if (size !== tagNoun(ev.astro.tag))
              bad.push(`astro size ${size} vs ${tagNoun(ev.astro.tag)}: ${where}`)
            if (m[3]) {
              named++
              const aText = [ev.astro.text, ev.astro.long, ev.astro.mean ?? ''].join(' ')
              for (const w of namesOutside(m[3], aText)) bad.push(`astro name ${w}: ${where}`)
            }
          } else {
            const quiet =
              ev.astroNone === 'none'
                ? 'no planet touches your chart closely'
                : 'the planets add too little to count'
            if (!b.text.includes(quiet)) bad.push(`quiet clause: ${where}`)
          }
        }
    expect(bad.slice(0, 10), `${bad.length} bad`).toEqual([])
    // Most days with a counted planet row name it (not just 'the planets').
    expect(named).toBeGreaterThan(1000)
  })

  it('Why sentence on a marked day names a reason that points the way of the mark when the card has one', () => {
    // 좋은 날 · 최고의 날은 올림, 쉬어 가는 날은 내림. 카드에 그 방향 줄(사주 줄이나 점성 줄)이
    // 하나라도 있으면 문장의 두 마디 가운데 하나는 그 방향을 말한다 — 'push and pull' + 'small
    // pull' 로 좋은 날을 설명하지 않는다(EN · KO 둘 다, 같은 줄을 고른다).
    const bad: string[] = []
    let marked = 0
    let withSame = 0
    for (const { id } of BIRTHS)
      for (const locale of LOCALES)
        for (const ym of MONTHS)
          for (const d of built.get(`${id}|${locale}|${ym}`)!.days) {
            const dir = d.k === 'best' || d.k === 'good' ? 'lift' : d.k === 'easy' ? 'pull' : null
            if (!dir) continue
            marked++
            const ev = d.ev!
            const b = ev.because
            const cardHas = ev.saju.some((r) => r.tag.dir === dir) || ev.astro?.tag.dir === dir
            if (!cardHas) continue
            withSame++
            const sajuOk = b.saju >= 0 && ev.saju[b.saju].tag.dir === dir
            const astroOk = b.astro && ev.astro?.tag.dir === dir
            if (!sajuOk && !astroOk) bad.push(`${id} ${locale} ${d.iso} ${d.k}: ${b.text}`)
            // A same-direction saju row on the card is always the one the sentence names.
            if (ev.saju.some((r) => r.tag.dir === dir) && !sajuOk)
              bad.push(`${id} ${locale} ${d.iso} ${d.k} saju row: ${b.text}`)
            if (locale === 'en') {
              // The words say it too: one clause carries the mark's direction.
              const m = WHY_EN.exec(b.text)
              const said = [m?.[2], m?.[4], m?.[5]].filter(Boolean).join(' ')
              if (!new RegExp(`\\b${dir}\\b`).test(said))
                bad.push(`${id} ${d.iso} ${d.k} words: ${b.text}`)
            }
          }
    expect(marked).toBeGreaterThan(1500)
    expect(withSame).toBeGreaterThan(1500)
    expect(bad.slice(0, 10), `${bad.length} bad`).toEqual([])
  })

  it('the What set dots use the same share as the sentence, rounded the same way', () => {
    for (const { id } of BIRTHS)
      for (const ym of MONTHS)
        for (const d of built.get(`${id}|en|${ym}`)!.days) {
          const sh = d.ev!.share
          const hasAstro = d.ev!.groups.some((g) => g.system === 'astrology')
          const m = /^About (\d) of 10 parts saju, (\d) parts? astrology/.exec(sh.text)
          if (hasAstro) {
            expect(m, `${id} ${d.iso} ${sh.text}`).not.toBeNull()
            expect(Number(m![1]), `${id} ${d.iso}`).toBe(sh.sajuParts)
            expect(Number(m![2]), `${id} ${d.iso}`).toBe(10 - sh.sajuParts)
          } else {
            expect(sh.sajuParts, `${id} ${d.iso}`).toBe(10)
            expect(sh.text, `${id} ${d.iso}`).toMatch(/^All 10 parts from saju/)
          }
          expect(say.whatSetAria('What set today', sh.sajuParts, 'en')).toBe(
            sh.sajuParts === 10
              ? 'What set today: all Korean saju, none from the planets'
              : `What set today: about ${sh.sajuParts} of 10 parts Korean saju, ${10 - sh.sajuParts} from the planets`
          )
        }
  })

  it("compact 'Why:' (because.short) is the bigger clause of the same sentence, never a new judgment", () => {
    // 압축 달력: 더 큰 절 하나(같으면 사주 · 같은 크기의 올림 · 내림이면 둘 다), 출처 틀은 그대로,
    // 'too little to count' 꼬리는 없다. 크기 · 이름은 text(엔진 문장)의 그 절 그대로다.
    const bad: string[] = []
    const seen = { saju: 0, astro: 0, both: 0 }
    for (const { id } of BIRTHS)
      for (const locale of LOCALES)
        for (const ym of MONTHS)
          for (const d of built.get(`${id}|${locale}|${ym}`)!.days) {
            const ev = d.ev!
            const b = ev.because
            const s = b.short
            const where = `${id} ${locale} ${d.iso} :: ${b.text} => ${s}`
            if (!s) {
              bad.push(`missing: ${where}`)
              continue
            }
            if (wordCount(s) > BECAUSE_MAX_WORDS) bad.push(`long: ${where}`)
            if (/too little to count|no planet touches|점수에 들 만큼|가까이 닿는 행성/.test(s))
              bad.push(`quiet tail: ${where}`)
            const st = b.saju >= 0 ? ev.saju[b.saju].tag : null
            const at = ev.astro?.tag ?? null
            const side =
              !st && !at
                ? 'none'
                : !st
                  ? 'astro'
                  : !at
                    ? 'saju'
                    : clauseRank(at) > clauseRank(st)
                      ? 'astro'
                      : clauseRank(at) === clauseRank(st) &&
                          st.dir !== 'mix' &&
                          at.dir !== 'mix' &&
                          st.dir !== at.dir
                        ? 'both'
                        : 'saju'
            if (side !== 'none') seen[side]++
            if (locale !== 'en') {
              const head =
                side === 'astro' ? /^점성(에서는|은) / : side === 'none' ? /./ : /^사주에서는 /
              if (!head.test(s)) bad.push(`ko head ${side}: ${where}`)
              continue
            }
            const cut = b.text.indexOf('; ')
            const want =
              side === 'none'
                ? b.text
                : side === 'saju'
                  ? `${cut > 0 ? b.text.slice(0, cut) : b.text.replace(/\.$/, '')}.`
                  : side === 'astro'
                    ? `In astrology, ${b.text.slice(cut + 2)}`
                    : b.text.replace('; ', '; in astrology, ')
            // 'in astrology,' 두 낱말로 22 를 넘는 'both' 는 엔진 문장처럼 이름을 줄인 꼴이다.
            const shortened =
              side === 'both' &&
              wordCount(want) > BECAUSE_MAX_WORDS &&
              /^In saju, .+; in astrology, .+ adds? a (?:big|medium|small) (?:lift|pull)\.$/.test(s)
            if (s !== want && !shortened) bad.push(`${side} want "${want}": ${where}`)
          }
    expect(bad.slice(0, 10), `${bad.length} bad`).toEqual([])
    // All three shapes occur in a year of four births.
    expect(seen.saju, JSON.stringify(seen)).toBeGreaterThan(1000)
    expect(seen.astro, JSON.stringify(seen)).toBeGreaterThan(50)
    expect(seen.both, JSON.stringify(seen)).toBeGreaterThan(20)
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
