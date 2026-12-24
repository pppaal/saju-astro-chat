/**
 * '계산이 고른 때'(couplePickedTimes) — 실제 계산으로 만든 200쌍(시드 고정)에서 고른 줄을 다시 센다.
 *
 *  - 글에 나오는 날짜·해·나이는 모두 커플 해마다 · 커플 달마다 · 그해 달마다 표에 있다.
 *  - 점수와 고른 때를 이 파일이 따로 센다: 모델이 받는 *표의 글자*에서 신호와 역할을 읽어, 이 파일에 적은
 *    무게로 더한다. 그래서 표와 고른 줄이 갈리면(또는 무게가 몰래 바뀌면) 여기서 걸린다.
 *  - 토요일은 달력으로 다시 센다. 영어 글에 한글이 없고, 두 언어 모두 시처럼 말하지 않으며, 같은 입력은 같은
 *    글이다.
 *  - 컨텍스트: 연인으로 읽는 두 어른에게만 있고, 이름은 줄에만 채워지며, 성별을 받지 못하면 적지도 세지도 않는다.
 *
 * 전역 setup 이 swisseph 를 모킹하므로 unmock 하고 node 에서 돈다.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'
import { poeticHit } from '../../helpers/poeticWords'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../helpers/realEphemeris')
const { compatibilityCounselorRequestSchema } = await import('@/lib/api/zodValidation')
const { resolveCounselorSources } = await import('@/lib/destiny/counselorRequest')
const { buildPersonSeed } = await import('@/app/api/compatibility/counselor/routeSupport')
const { buildCompatCounselorContext } = await import('@/lib/compatibility/compatCounselorContext')
const { buildCoupleMonths, buildCoupleYears, formatCoupleMonths, formatCoupleYears } =
  await import('@/lib/compatibility/coupleTimeline')
const { formatCouplePickedTimes, pickCoupleTimes, sajuYearMonths } =
  await import('@/lib/compatibility/couplePickedTimes')
const { ymdInTz } = await import('@/lib/destiny/fullDate')

// ─── 지어낸 사람들 ──────────────────────────────────────────────────────────────────────

/** mulberry32 — 시드가 같으면 같은 쌍. */
function random(seed: number) {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const CITIES = [
  { timeZone: 'America/New_York', latitude: 40.7128, longitude: -74.006 },
  { timeZone: 'America/Los_Angeles', latitude: 34.0522, longitude: -118.2437 },
  { timeZone: 'America/Chicago', latitude: 41.8781, longitude: -87.6298 },
  { timeZone: 'Asia/Seoul', latitude: 37.5665, longitude: 126.978 },
  { timeZone: 'Europe/London', latitude: 51.5074, longitude: -0.1278 },
]
const NOWS = ['2026-12-24T18:00:00Z', '2027-02-04T09:00:00Z', '2027-06-15T03:00:00Z'].map(
  (s) => new Date(s)
)
const two = (n: number) => String(n).padStart(2, '0')

function pairs(count: number, seed: number) {
  const r = random(seed)
  const int = (from: number, to: number) => from + Math.floor(r() * (to - from + 1))
  const person = () => ({
    birthDate: `${int(1955, 2006)}-${two(int(1, 12))}-${two(int(1, 28))}`,
    birthTime: `${two(int(0, 23))}:${two(int(0, 59))}`,
    gender: (r() < 0.5 ? 'female' : 'male') as 'female' | 'male',
    birthTimeUnknown: r() < 0.2,
    ...CITIES[int(0, CITIES.length - 1)],
  })
  return Array.from({ length: count }, (_, i) => ({
    a: person(),
    b: person(),
    now: NOWS[i % NOWS.length],
    viewer: CITIES[int(0, CITIES.length - 1)].timeZone,
    // 하우스 계산이 무거워 여섯 쌍에 하나만 점성까지.
    sources: { saju: true, astro: i % 6 === 0 },
  }))
}

// ─── 표의 글자에서 다시 세기 ─────────────────────────────────────────────────────────────────

const YEAR_WEIGHT = { 'partner star': 3, 'seat union': 3, 'peach blossom': 1 }
const ROLE: Record<string, number> = { balancing: 0.5, helper: 0.5, burdening: -0.5, rival: -0.5 }

interface Half {
  /** 연애 신호의 무게만. */
  love: number
  month: number
  clash: boolean
  light: boolean
  sign: boolean
  isVoid: boolean
}
function readHalf(cell: string): Half {
  const has = (w: string) => new RegExp(`(?:^| · |, )${w}(?=$| · |, )`).test(cell)
  const area = (name: string) => cell.match(new RegExp(`${name}: ([^,·|]+)`))?.[1].trim() ?? ''
  const signs = Object.entries(YEAR_WEIGHT).filter(([w]) => has(w))
  const love = signs.reduce((n, [, w]) => n + w, 0)
  const planets = (letter: string) =>
    (cell.match(new RegExp(` ${letter}(\\d+(?:→\\d+)*)`))?.[1] ?? '').split('→').filter(Boolean)
  const [j, s] = [planets('J'), planets('S')]
  const houses = (j.includes('7') ? 2 : 0) + (s.includes('7') ? 2 : 0) + (j.includes('5') ? 1 : 0)
  const clash = has('seat clash')
  // 충이 있으면 표는 약한 부딪힘을 따로 적지 않는다.
  const light = !clash && /lightly opposed/.test(area('close ties'))
  const self = /(?<!lightly )opposed/.test(area('self'))
  const roles = [
    ...cell
      .slice(cell.indexOf('): ') + 3)
      .matchAll(/\b(balancing|helper|burdening|rival)\b( x2)?/g),
  ]
  const element = roles.reduce((n, m) => n + ROLE[m[1]] * (m[2] ? 2 : 1), 0)
  return {
    love: love + houses,
    month: love - (clash ? 3 : 0) - (light ? 0.5 : 0) - (self ? 1 : 0) + element,
    clash,
    light,
    sign: signs.length > 0,
    isVoid: has('void \\S+') || /\bvoid \S/.test(cell),
  }
}
function readRow(line: string) {
  const [head, a, b, pair = ''] = line.split(' | ')
  const trine = / trine \(/.test(pair)
  return {
    head,
    a: readHalf(a),
    b: readHalf(b),
    trine,
    ages: [a, b].map((c) => Number(c.split(' ')[1])),
  }
}
const rowsOf = (text: string, start: RegExp) => text.split('\n').filter((l) => start.test(l))

type MonthRow = ReturnType<typeof readRow> & { span: string; score: number }
function monthRows(text: string): MonthRow[] {
  return rowsOf(text, /^\d{4}-\d{2}-\d{2}~/).map((l) => {
    const r = readRow(l)
    return { ...r, span: r.head.split(' ')[0], score: r.a.month + r.b.month + (r.trine ? 3 : 0) }
  })
}
/** 가장 좋은 달과 힘든 달 — 규칙을 이 파일의 말로 다시 적은 것. */
function recountMonths(rows: MonthRow[], skipBothVoid: boolean) {
  const lead = (list: MonthRow[], n: number, dir: number) => {
    const s = list.map((r) => r.score * dir).sort((x, y) => y - x)
    const cut = s[Math.min(n, s.length) - 1]
    return list
      .filter((r) => r.score * dir >= cut)
      .sort((x, y) => dir * (y.score - x.score) || (x.span < y.span ? -1 : 1))
      .map((r) => r.span)
  }
  const calm = rows.filter(
    (r) => !r.a.clash && !r.b.clash && r.score > 0 && !(skipBothVoid && r.a.isVoid && r.b.isVoid)
  )
  const both = calm.filter((r) => r.trine || (r.a.sign && r.b.sign))
  // 힘든 달 = 한 자리에라도 충이 있는 달 모두 + 둘 다 약한 달 가운데 연애 신호를 뺀 점수가 가장 낮은 달.
  const strain = (r: MonthRow) => r.a.month - r.a.love + r.b.month - r.b.love
  const light = rows.filter((r) => !r.a.clash && !r.b.clash && r.a.light && r.b.light)
  const least = Math.min(...light.map(strain))
  const rough = rows.filter(
    (r) => r.a.clash || r.b.clash || (light.includes(r) && strain(r) === least)
  )
  return {
    best: lead(both.length ? both : calm.filter((r) => r.a.sign || r.b.sign), 1, 1),
    hard: rough.map((r) => r.span).sort(),
  }
}
const spans = (list: Array<{ from: string; through: string }>) =>
  list.map((m) => `${m.from}~${m.through}`)

describeRealEphemeris('picked times for two (real calculation)', () => {
  it('200 random pairs: every date, year and age stands in the tables, and the picks recount', async () => {
    const seen = { best: 0, hard: 0, bothLight: 0, sooner: 0, tie: 0 }
    for (const p of pairs(200, 20261224)) {
      const table = await buildCoupleYears({ a: p.a, b: p.b, now: p.now, sources: p.sources })
      const today = ymdInTz(p.now, p.viewer)
      const id = `${p.a.birthDate} ${p.b.birthDate} ${today}`
      const picks = pickCoupleTimes(table, today, p.viewer)
      const natal = { a: table.a.period!, b: table.b.period! }
      const tableText = (rows: ReturnType<typeof buildCoupleMonths>) =>
        formatCoupleMonths({ rows, ...natal }, 'en', { love: true, today })

      // 앞으로 열두 달.
      const ahead = monthRows(tableText(buildCoupleMonths(today, p.viewer))).slice(1)
      expect(ahead, id).toHaveLength(12)
      const near = recountMonths(ahead, false)
      expect(spans(picks.months.best), id).toEqual(near.best)
      expect(spans(picks.months.hard), id).toEqual(near.hard)
      for (const m of [...picks.months.best, ...picks.months.hard])
        expect(m.score, id).toBe(ahead.find((r) => r.span === spans([m])[0])!.score)

      // 결혼할 해 — 앞으로 여섯 해를 커플 해마다의 줄에서 다시 센다.
      const yearRows = rowsOf(
        formatCoupleYears(table, 'en', { love: true }),
        /^\d{4} \S\S \| /
      ).map((l) => {
        const r = readRow(l)
        const score = r.a.love + r.b.love + (r.trine ? 3 : 0)
        return { ...r, year: Number(r.head.slice(0, 4)), score }
      })
      const looked = picks.years.map((y) => yearRows.find((r) => r.year === y.row.year)!)
      expect(looked, id).toHaveLength(6)
      expect(
        picks.years.map((y) => y.score),
        id
      ).toEqual(looked.map((r) => r.score))
      const top = Math.max(...looked.map((r) => r.score))
      const strongest = top >= 2 ? looked.filter((r) => r.score === top) : []
      const years = (list: Array<{ year: number }>) => list.map((r) => r.year)
      expect(
        picks.strongest.map((y) => y.row.year),
        id
      ).toEqual(years(strongest))
      const usable = looked.filter((r) => !(r.a.isVoid && r.b.isVoid))
      if (picks.sooner) {
        const s = looked.find((r) => r.year === picks.sooner!.row.year)!
        expect(s.year, id).toBeLessThan(strongest[0].year)
        expect(usable, id).toContain(s)
        const earlier = usable.filter((r) => r.year < s.year)
        const signed = (r: typeof s) => r.a.love > 0 && r.b.love > 0
        const calm = (r: typeof s) => !r.a.clash && !r.b.clash
        // 더 가까운 해가 있었다면 한 사람에게 신호가 없거나 배우자 자리가 충이다.
        if (signed(s) && calm(s))
          expect(
            earlier.filter((r) => signed(r) && calm(r)),
            id
          ).toEqual([])
        expect(signed(s) || s.score >= 2, id).toBe(true)
      } else if (strongest.length) {
        const before = usable.filter((r) => r.year < strongest[0].year)
        expect(
          before.filter((r) => r.score >= 2 || (r.a.love > 0 && r.b.love > 0)),
          id
        ).toEqual([])
      }
      if (picks.instead)
        expect(
          strongest.every((r) => r.a.isVoid && r.b.isVoid),
          id
        ).toBe(true)

      // 그 해의 결혼식.
      const weddingRows = picks.weddings.flatMap((w) => {
        const rows = monthRows(tableText(sajuYearMonths(w.year, p.viewer)))
        expect(rows, id).toHaveLength(12)
        const again = recountMonths(
          rows.filter((r) => r.span.slice(0, 10) > today),
          true
        )
        expect(spans(w.best), id).toEqual(again.best)
        expect(spans(w.hard), id).toEqual(again.hard)
        return rows
      })

      // 글 — 날짜·해·나이·토요일이 모두 표에 있다.
      const en = formatCouplePickedTimes(table, today, p.viewer, 'en')
      const ko = formatCouplePickedTimes(table, today, p.viewer, 'ko')
      const known = new Set([...ahead, ...weddingRows].flatMap((r) => r.span.split('~')))
      for (const text of [en, ko]) {
        for (const d of text.match(/\d{4}-\d{2}-\d{2}/g) ?? [])
          expect(known.has(d) || yearEnds(picks, p.viewer).has(d), `${id}: ${d}`).toBe(true)
        for (const y of text.match(/(?<![\d-])\d{4}(?![\d-])/g) ?? [])
          expect(years(looked), `${id}: ${y}`).toContain(Number(y))
      }
      const written = [
        ...en.matchAll(/(\d{4}) \([^)]*\) · \{A\} turns (\d+), \{B\} turns (\d+)/g),
        ...ko.matchAll(
          /(\d{4})년 \([^)]*\) · 그해 생일에 \{A\} 만 (\d+)세, \{B\} 만 (\d+)세가 됨/g
        ),
      ]
      expect(written.length, id).toBe(
        // 동점이 셋 이상이면 가까운 두 해만 나이까지 적는다.
        2 * (Math.min(2, picks.strongest.length) + (picks.sooner ? 1 : 0) + (picks.instead ? 1 : 0))
      )
      for (const [, y, a, b] of written)
        expect([Number(a), Number(b)], `${id}: ${y}`).toEqual(
          yearRows.find((r) => r.year === Number(y))!.ages
        )
      for (const [, from, through, list] of en.matchAll(
        /(\d{4}-\d{2}-\d{2})~(\d{4}-\d{2}-\d{2}) \(Saturdays ([^)]*)\)/g
      ))
        expect(list, id).toBe(saturdays(from, through))

      // 힘든 때가 몇 번인지 앞에 적힌 수와 줄의 때가 같다.
      for (const [, n, rest] of en.matchAll(
        /weeks (?:for the two of them to take with care|to avoid for a wedding) \((\d+) in all, nearest first\): (.*)/g
      ))
        expect(rest.match(/\d{4}-\d{2}-\d{2}~/g), id).toHaveLength(Number(n))
      expect(en, id).not.toMatch(/[\uac00-\ud7a3\u3131-\u318e]/)
      expect(poeticHit(en, 'en'), id).toBeNull()
      expect(poeticHit(ko, 'ko'), id).toBeNull()
      expect(formatCouplePickedTimes(table, today, p.viewer, 'en')).toBe(en)
      // 표의 줄 수와 언어가 달라도 고른 때는 같다.
      expect(ko.match(/\d{4}-\d{2}-\d{2}/g)).toEqual(en.match(/\d{4}-\d{2}-\d{2}/g))

      seen.best += picks.months.best.length ? 1 : 0
      seen.hard += picks.months.hard.length ? 1 : 0
      seen.bothLight += picks.months.hard.some((m) => m.a.seat === 'light' && m.b.seat === 'light')
        ? 1
        : 0
      seen.sooner += picks.sooner ? 1 : 0
      seen.tie += / \/ tied: /.test(en) ? 1 : 0
    }
    // 이 200쌍이 갈래마다 지나간다 — 한쪽도 안 지나가면 위의 확인이 헛돈 것이다.
    expect(seen.best).toBeGreaterThan(150)
    expect(seen.hard).toBe(200)
    expect(Math.min(seen.bothLight, seen.sooner, seen.tie)).toBeGreaterThan(5)
  }, 180_000)

  // ─── 컨텍스트 ───

  const ANN = { ...CITIES[0], name: 'Ann', date: '1990-05-15', time: '14:30', gender: 'F' }
  const BEN = { ...CITIES[2], name: 'Ben', date: '1988-11-02', time: '08:10', gender: 'M' }
  const ask = async (
    a: object,
    b: object,
    lang: 'en' | 'ko' = 'en',
    sources = { saju: true, astro: true }
  ) => {
    const parsed = compatibilityCounselorRequestSchema.parse({
      persons: [
        { timeUnknown: false, ...a },
        { timeUnknown: false, relation: 'lover', ...b },
      ],
      lang,
      sources,
      userTimezone: 'America/New_York',
      messages: [{ role: 'user', content: 'How are we?' }],
    })
    const { stable, cachedUserContext } = await buildCompatCounselorContext({
      persons: parsed.persons as never,
      seeds: parsed.persons.map((p) => buildPersonSeed(p as never)) as never,
      viewerTz: 'America/New_York',
      now: NOWS[0],
      lang,
      sources: resolveCounselorSources(parsed),
      withAstro: sources.astro,
    })
    const at = stable.search(/^== (?:PICKED BY THE CALCULATION|계산이 고른 때) ==$/m)
    const picks = at < 0 ? '' : stable.slice(at).split(/\n(?:== |# )/)[0]
    return { stable, picks, all: cachedUserContext }
  }
  const PICKED = /PICKED BY THE CALCULATION|계산이 고른 때/

  it('a romantic pair: once, right after the love years, with names and the sex that was given', async () => {
    const en = await ask(ANN, BEN)
    expect(en.all.split('== PICKED BY THE CALCULATION ==')).toHaveLength(2)
    const heads = en.stable.match(/^== .+ ==$/gm)!
    expect(heads.slice(heads.indexOf('== COUPLE LOVE YEARS ==')).slice(0, 2)).toEqual([
      '== COUPLE LOVE YEARS ==',
      '== PICKED BY THE CALCULATION ==',
    ])
    expect(en.picks).toMatch(/Ann turns \d+, Ben turns \d+/)
    expect(en.picks).not.toMatch(/\{[AB]\}|님/)
    expect(en.stable).toMatch(/^A \(Ann\): .* · woman$/m)
    expect(en.stable).toMatch(/^B \(Ben\): .* - Partner · man$/m)

    const ko = await ask({ ...ANN, name: '안나' }, { ...BEN, name: '도윤' }, 'ko')
    expect(ko.picks).toMatch(/안나 님 만 \d+세, 도윤 님 만 \d+세가 됨/)
    expect(ko.picks).not.toMatch(/\{[AB]\}|님 ?님/)
    expect(ko.stable).toMatch(/^A \(안나\): .* · 여자$/m)
    expect(ko.stable).toMatch(/^B \(도윤\): .* - 연인 · 남자$/m)
  })

  it('the same two people under other names: only the names change', async () => {
    const first = await ask(ANN, BEN)
    const second = await ask({ ...ANN, name: 'Mia' }, { ...BEN, name: 'Leo' })
    expect(second.picks).toBe(first.picks.replaceAll('Ann', 'Mia').replaceAll('Ben', 'Leo'))
  })

  it('somebody under 18, friends, family, colleagues: no rows and no empty heading', async () => {
    for (const [b, why] of [
      [{ ...BEN, date: '2011-05-02' }, 'under 18'],
      [{ ...BEN, relation: 'friend' }, 'friend'],
      [{ ...BEN, relation: 'sibling' }, 'sibling'],
      [{ ...BEN, relation: 'colleague' }, 'colleague'],
    ] as const)
      for (const lang of ['en', 'ko'] as const)
        expect((await ask(ANN, b, lang)).all, `${why} ${lang}`).not.toMatch(PICKED)
    // 영어에서 미성년자를 'woman/man'이라고 부르지 않는다.
    const { stable } = await ask({ ...ANN, date: '2011-05-02' }, BEN)
    expect(stable).toMatch(/^A \(Ann\): .* · girl$/m)
  })

  it('a sex that was not given is never written and never counted', async () => {
    const given = await ask(ANN, BEN)
    const { gender: _, ...noSex } = BEN
    const r = await ask(ANN, noSex)
    expect(r.stable).toMatch(/^A \(Ann\): .* · woman$/m)
    expect(r.stable).toMatch(/^B \(Ben\): .* - Partner$/m)
    // 근거 칸 — '[癸卯: Ann 신호들; Ben 신호들]'.
    const evidence = (text: string) => (text.match(/Ben [^;:\]]*(?=\])/g) ?? []).join('\n')
    expect(evidence(given.picks)).toContain('partner star')
    expect(evidence(r.picks)).not.toBe('')
    expect(evidence(r.picks)).not.toContain('partner star')
    expect(r.picks).toContain('Ben: sex not given, so the partner star is not counted')
    // 앞의 두 표는 그대로다.
    const tables = (s: string) => s.slice(s.indexOf('== COUPLE YEARS =='), s.search(PICKED))
    expect(tables(r.stable)).toBe(tables(given.stable))
  })

  it('saju only has months and years; astrology only has years by house, and nothing without a birth time', async () => {
    const saju = await ask(ANN, BEN, 'en', { saju: true, astro: false })
    expect(saju.picks).toMatch(/^next 12 months, best weeks/m)
    expect(saju.picks).toMatch(/^next 12 months, weeks for the two of them to take with care/m)
    expect(saju.picks).toMatch(/^marriage, the year with the most good signs/m)
    expect(saju.picks).not.toMatch(/\dth house|not known/)

    const astroOnly = { saju: false, astro: true }
    const astro = await ask(ANN, BEN, 'en', astroOnly)
    expect(astro.picks).toMatch(
      /^marriage, the year with the most good signs: .*(?:Jupiter|Saturn) in the/m
    )
    expect(astro.picks).not.toMatch(/weeks|[\u4e00-\u9fff]|void|partner star|February/)

    const unknown = { timeUnknown: true, time: '00:00' }
    const one = await ask(ANN, { ...BEN, ...unknown }, 'en', astroOnly)
    if (one.picks) expect(one.picks).toContain('Ben: not known without the birth time and place')
    const none = await ask({ ...ANN, ...unknown }, { ...BEN, ...unknown }, 'en', astroOnly)
    expect(none.all).not.toMatch(PICKED)
  })
})

/** 고른 해의 첫날과 끝날. */
function yearEnds(picks: ReturnType<typeof pickCoupleTimes>, viewer: string): Set<string> {
  const list = [...picks.strongest, picks.sooner, picks.instead].flatMap((y) => (y ? [y] : []))
  return new Set(
    list.flatMap((y) => {
      const m = sajuYearMonths(y.row.year, viewer)
      return [m[0].from, m[11].through]
    })
  )
}

/** 'March 6, 13, 20, 27, April 3' — 달력으로 다시 센 토요일. 12월 20일부터 1월 2일까지는 뒤에 따로. */
function saturdays(from: string, through: string): string {
  const lists: Record<'usual' | 'holiday', string[]> = { usual: [], holiday: [] }
  const last = { usual: '', holiday: '' }
  for (let t = Date.parse(from); t <= Date.parse(through); t += 86_400_000) {
    const d = new Date(t)
    if (d.getUTCDay() !== 6) continue
    const [month, day] = [d.getUTCMonth() + 1, d.getUTCDate()]
    const kind = (month === 12 && day >= 20) || (month === 1 && day <= 2) ? 'holiday' : 'usual'
    const name = d.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })
    lists[kind].push(name === last[kind] ? `${day}` : `${name} ${day}`)
    last[kind] = name
  }
  const usual = lists.usual.join(', ')
  return lists.holiday.length ? `${usual}; ${lists.holiday.join(', ')} are holiday weekends` : usual
}
