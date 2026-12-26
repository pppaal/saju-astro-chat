/**
 * What a long answer must be able to rely on, read back from the text of the must-tell list: the weeks named
 * for a signature are free of what goes wrong with papers and promises, or the list says that no weeks are;
 * the first year begins on the first day of that time that can be used; a home beside a wedding has its weeks
 * to move in; a month that is hard for both people is told once, with both names; an element that comes for
 * the third year is called so; two people who ask about their whole life get later years as well; and no
 * question comes out with an empty list.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const { sheetCases, describeCase } = await import('./lib/sheetPeople')
const { coupleCases, coupleInput, describeCouple } = await import('./lib/couplePeople')
const { isTime, linesOf, seasonDays } = await import('./lib/tellRef')
const { buildMustTell } = await import('@/lib/destiny/mustTell')
const { buildCoupleMustTell } = await import('@/lib/compatibility/coupleMustTell')
const { buildRawTables } = await import('@/lib/destiny/rawTables/person')
const { buildCoupleRawTables } = await import('@/lib/compatibility/coupleRawTables')
type SheetPerson = import('@/lib/destiny/sheetRows').SheetPerson
type RawTables = import('@/lib/destiny/rawTables/person').RawTables
type SoloOptions = Partial<Parameters<typeof buildMustTell>[1]>

const born = (birthDate: string, birthTime: string, sex: 'female' | 'male'): SheetPerson => ({
  birthDate,
  birthTime,
  birthTimeUnknown: false,
  birthCityUnknown: false,
  sex,
  timeZone: 'Asia/Seoul',
  latitude: 37.27,
  longitude: 127.03,
})
const now = new Date('2026-12-25T10:00:00Z')
const today = '2026-12-25'
const LONG = {
  now,
  sources: { saju: true, astro: true },
  lang: 'ko' as const,
  earlier: [] as string[],
  long: true,
  ziwei: true,
}
const owner = born('1985-05-09', '13:20', 'female')
const pair = { a: born('1992-06-14', '08:40', 'female'), b: born('1989-11-03', '21:15', 'male') }
const ask = (question: string, opts: SoloOptions = {}, person = owner) =>
  buildMustTell(person, { ...LONG, question, ...opts })
const askTwo = (question: string, opts: SoloOptions = {}, relation = 'lover') =>
  buildCoupleMustTell({ ...pair, relation }, { ...LONG, question, ...opts })
const listOf = (note: string) => note.slice(Math.max(0, note.search(/\[(?:빠지면|Must not)/)))
const lines = (note: string) => (note ? linesOf(listOf(note)) : [])
const topics = (note: string) => lines(note).map((x) => x.topic)
const textOf = (t: RawTables) => `${t.birth}\n\n${t.today}`

type Span = readonly [from: string, through: string]
const DAY = 86_400_000
const plusDays = (ymd: string, n: number) =>
  new Date(Date.parse(ymd) + n * DAY).toISOString().slice(0, 10)
const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY)
const block = (tables: string, who: string, title: string) =>
  (
    tables
      .split(/\n\n+/)
      .find((b) => new RegExp(`^\\[${who ? `${who}: ` : ''}(?:${title})`).test(b)) ?? ''
  ).split('\n')
const rowSpan = (row: string): Span => [row.slice(0, 10), row.slice(11, 21)]

/** The Zi Wei months of the tables in which papers have mistakes or spoken promises slip, in any palace. */
const paperMonths = (tables: string, who: string) =>
  block(tables, who, '자미두수 유월|ZI WEI MONTHS').filter((x) =>
    /화기 문[창곡]\(|Ji Literary (?:Brilliance|Song) \(/.test(x)
  )
/** The days on which a slow planet is hard on Mercury, and on anything else. */
function hardDays(tables: string, who: string): { papers: string[]; other: string[] } {
  const rows = block(tables, who, '트랜짓|TRANSITS')
    .slice(1)
    .filter((x) => /\d{4}-/.test(x))
  const all = rows.flatMap((row) => {
    const [, body, cells] = /^(\S+): (.+)$/.exec(row)!
    return cells.split(' / ').flatMap((cell) => {
      const [, target, aspect, days] = /^(\D+?) ([^\s\d(]+)(?:\(\d+°\))? (\d{4}-.+)$/.exec(cell)!
      const joined = /^(?:합|conjunction)$/.test(aspect)
      const hard =
        /사각|대립|square|opposition/.test(aspect) ||
        (joined && /토성|명왕성|Saturn|Pluto/.test(body))
      return hard ? days.split(', ').map((day) => ({ day, target })) : []
    })
  })
  const of = (papers: boolean) =>
    all.filter((x) => /수성|Mercury/.test(x.target) === papers).map((x) => x.day)
  return { papers: of(true), other: of(false) }
}
const DAY_CLASH = /(?:^|, )(?:\S+·)?(?:일|day)(?:·\S+)? (\S)\S* [^,]*(?:충|형|clash|punishment)/
/** What makes a day unfit for a signature, or only the papers, or only the days (to move in): of both people. */
const unfit = (
  tables: string,
  people: readonly string[],
  only: 'papers' | 'days' | null = null
): Span[] =>
  people.flatMap((who) => {
    const { papers, other } = hardDays(tables, who)
    const around = (n: number) => (d: string) => [plusDays(d, -n), plusDays(d, n)] as const
    return [
      ...(only === 'days' ? [] : paperMonths(tables, who).map(rowSpan)),
      ...papers.map(around(only === 'days' ? 7 : 14)),
      ...(only === 'papers' ? [] : other.map(around(7))),
      ...block(tables, who, '월운|MONTHS')
        .filter(
          (x) => only !== 'papers' && /^\d{4}-/.test(x) && DAY_CLASH.test(x.split(' | ').pop()!)
        )
        .map(rowSpan),
    ]
  })
/** The tables hold the months of about two years; a time after that cannot be read back from them. */
const inTables = (tables: string, people: readonly string[], day: string): boolean =>
  people.every((who) => (block(tables, who, '월운|MONTHS').at(-1) ?? '').slice(11, 21) >= day)
/** The longest run of days without any of them. */
function longestFree([from, through]: Span, bad: readonly Span[]): number {
  let [run, most] = [0, 0]
  for (let d = from; d <= through; d = plusDays(d, 1)) {
    run = bad.some(([a, b]) => a <= d && d <= b) ? 0 : run + 1
    most = Math.max(most, run)
  }
  return most
}

const SIGN =
  /(?:그 앞에 계약하고 서명하기 (?:가장 나은 때|(좋은 때는 없음), 그나마 나은 때)|(?:best weeks|(no good weeks)) before it to sign(?:, the least difficult)?): (\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d)([^/]*)/
const signOf = (text: string) => {
  const m = SIGN.exec(text)
  return m && { none: !!(m[1] ?? m[2]), span: [m[3], m[4]] as Span, sides: m[5] }
}
/** The first day of a time that can be used: the weeks before it are counted from here, not from its season. */
const USABLE = /(?:쓸 수 있는 동안|usable spans): (\d{4}-\d\d-\d\d)/
const begins = (line: ReturnType<typeof lines>[number], day: string) =>
  USABLE.exec(line.text)?.[1] ?? seasonDays(line, day)[0]
/** From the first day of the fourth month before it. */
function fourMonthsBefore(start: string, day: string): string {
  const early = new Date(Date.parse(`${start.slice(0, 7)}-01`))
  early.setUTCMonth(early.getUTCMonth() - 4)
  const from = early.toISOString().slice(0, 10)
  return from > day ? from : day
}
const MOVE =
  /(?:서명하고 나서 이사하기 가장 나은 때|(서명하고 나서 결혼 전에 이사하기 좋은 때는 없음), 그나마 나은 때|best weeks to move in after signing|(no good weeks to move in between signing and the wedding), the least difficult): (\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d)([^/]*)/
const AHEAD =
  /(?:준비하는 앞 넉 달에 힘든 때|hard in the four months of preparing before it): ([^/]+)/

describeRealEphemeris('what a long answer relies on', () => {
  it('names no week for a signature in which papers or promises go wrong, or says that none is good', async () => {
    const wrong: string[] = []
    const seen = { clean: 0, none: 0, papers: 0, saved: 0 }
    function check(note: string, tables: string, people: string[], day: string, name: string) {
      for (const line of lines(note)) {
        const said = signOf(line.text)
        if (!said) continue
        const at = `${name} | ${line.topic} ${said.span.join('~')}`
        // From the first day of the fourth month before it to four weeks before it begins.
        const start = begins(line, day)
        const bad = unfit(tables, people)
        const months: Span = [fourMonthsBefore(start, day), plusDays(start, -28)]
        if (!inTables(tables, people, months[1])) continue
        const free = longestFree(months, bad)
        const touches = (xs: readonly Span[]) =>
          xs.some(([a, b]) => a <= said.span[1] && b >= said.span[0])
        // Weeks free of all that, in which something is hard and nothing helps, are not the best weeks either.
        const poor = !/도움:|for:/.test(said.sides) && /힘듦:|against:/.test(said.sides)
        if (said.none !== (free < 14 || poor)) wrong.push(`${at}: none ${said.none}, free ${free}`)
        if (free >= 14 && touches(bad)) wrong.push(`${at}: bad`)
        if (said.none) {
          seen.none++
          // Something is hard in every two weeks; it is the papers only when no two weeks are free of that.
          const papers = unfit(tables, people, 'papers')
          if (longestFree(months, papers) >= 14) {
            seen.saved++
            if (touches(papers)) wrong.push(`${at}: papers, though other weeks have none`)
          }
        } else {
          seen.clean++
        }
        // Whatever goes wrong with papers inside the weeks is told with them.
        for (const who of people)
          for (const row of paperMonths(tables, who)) {
            const [a, b] = rowSpan(row)
            if (a > said.span[1] || b < said.span[0]) continue
            seen.papers++
            const star = /화기 문[창곡]|Ji Literary \w+/.exec(row)![0]
            if (!said.sides.includes(star)) wrong.push(`${at}: without ${star}`)
          }
      }
    }
    for (const [i, c] of sheetCases(24, 611).entries()) {
      if (c.person.birthTimeUnknown) continue
      const lang = i % 2 ? 'ko' : 'en'
      const at = { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone, lang } as const
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      const question =
        lang === 'ko' ? '내년 가을에 가게를 열어도 될까요?' : 'Should I open my own shop next fall?'
      const note = await buildMustTell(c.person, { ...at, question })
      check(note, textOf(await buildRawTables(c.person, at)), [''], day, describeCase(c))
    }
    for (const c of coupleCases(16, 43)) {
      const input = { ...coupleInput(c), relation: 'lover' }
      if (input.a.birthTimeUnknown || input.b.birthTimeUnknown) continue
      const at = { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone } as const
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      const question = '저희 내년 가을에 같이 살아도 될까요?'
      const note = await buildCoupleMustTell(input, { ...at, question })
      const tables = textOf(await buildCoupleRawTables(input, at))
      check(note, tables, ['{A}', '{B}'], day, describeCouple(c))
    }
    expect(wrong).toEqual([])
    expect(seen.clean).toBeGreaterThan(10)
    expect(seen.none).toBeGreaterThan(5)
    expect(seen.saved).toBeGreaterThan(5)
    expect(seen.papers).toBeGreaterThan(0)
  }, 1_800_000)

  it('tells every day on which papers are late in the months before a signature', async () => {
    const wrong: string[] = []
    let seen = 0
    for (const c of sheetCases(24, 612)) {
      if (c.person.birthTimeUnknown) continue
      const at = { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone } as const
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      const note = await buildMustTell(c.person, {
        ...at,
        question: '내년 가을에 가게를 열어도 될까요?',
      })
      const { papers } = hardDays(textOf(await buildRawTables(c.person, at)), '')
      for (const line of lines(note)) {
        if (!signOf(line.text)) continue
        const start = begins(line, day)
        const from = fourMonthsBefore(start, day)
        const said = AHEAD.exec(line.text)?.[1] ?? ''
        for (const d of papers.filter((x) => x >= from && x < start)) {
          seen++
          if (!said.includes(d)) wrong.push(`${describeCase(c)} | ${line.topic}: without ${d}`)
        }
      }
    }
    expect(wrong).toEqual([])
    expect(seen).toBeGreaterThan(5)
  }, 1_800_000)

  it('the shop of the everyday example: clean weeks near the opening, or an honest word', async () => {
    const note = await ask('내년 여름에 제 가게를 열어도 될까요? 대출도 받아야 해요.')
    const tables = textOf(await buildRawTables(owner, LONG))
    const good = lines(note).find((x) => /^좋은 때 1/.test(x.topic))!
    const said = signOf(good.text)!
    const bad = unfit(tables, [''])
    expect(said.none).toBe(bad.some(([a, b]) => a <= said.span[1] && b >= said.span[0]))
    // The month of paper mistakes before that spring is told, wherever its palace is.
    expect(AHEAD.exec(good.text)![1]).toMatch(/문창/)
  })

  it('the weeks for a signature are close to the move, not three months before it', async () => {
    const far: number[] = []
    for (const c of coupleCases(30, 47)) {
      const input = { ...coupleInput(c), relation: 'lover' }
      if (input.a.birthTimeUnknown || input.b.birthTimeUnknown) continue
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      const at = { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone } as const
      const note = await buildCoupleMustTell(input, {
        ...at,
        question: 'Should we move in together next fall?',
        lang: 'en',
      })
      for (const line of lines(note)) {
        const said = signOf(line.text)
        if (said && !said.none) far.push(between(said.span[1], begins(line, day)))
      }
    }
    expect(far.length).toBeGreaterThan(8)
    // Four weeks at least; more than half of them no longer than two months before it.
    expect(Math.min(...far)).toBeGreaterThanOrEqual(28)
    expect(far.filter((n) => n <= 62).length / far.length).toBeGreaterThan(0.5)
  }, 1_800_000)

  it('the first year is the year of the time it recommends', async () => {
    const seen = { better: 0, asked: 0 }
    for (const c of sheetCases(30, 613)) {
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      const at = { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone } as const
      for (const question of ['내년 여름에 가게를 열어도 될까요?', '내년 3월에 이사해도 될까요?']) {
        const all = lines(await buildMustTell(c.person, { ...at, question }))
        const year = all.find((x) => /첫해/.test(x.topic))
        if (!year) continue
        const month = (line: (typeof all)[number]) => {
          const [y, m] = begins(line, day).split('-').map(Number)
          return `${y}년 ${m}월`
        }
        const better = all.find((x) => /물은 때보다 나음/.test(x.text))
        // Three months with nothing to say are left out, so the first row can be a later one.
        const [, y, m] = /^(\d+)년 (\d+)월/.exec(year.text)!.map(Number)
        const late = (from: string) => {
          const [y0, m0] = from.split(/년 |월/).map(Number)
          return y * 12 + m - y0 * 12 - m0
        }
        if (better) {
          seen.better++
          // And it says so: the year named is not the one they asked about.
          expect([0, 3, 6, 9]).toContain(late(month(better)))
          expect(year.topic).toMatch(
            new RegExp(
              `^시작하고 나서 첫해\\((?:좋은|그나마 나은) 때(?: 1)?, ${month(better)}에 시작`
            )
          )
        } else {
          seen.asked++
          const march = `${c.now.getUTCFullYear() + 1}-03-01`
          const [y1, m1] = (USABLE.exec(all[0].text)?.[1] ?? march).split('-').map(Number)
          const from = /여름/.test(question) ? month(all[0]) : `${y1}년 ${m1}월`
          expect([0, 3, 6, 9]).toContain(late(from))
          expect(year.topic).toBe('시작하고 나서 첫해')
        }
      }
    }
    expect(seen.better).toBeGreaterThan(5)
    expect(seen.asked).toBeGreaterThan(5)
  }, 1_800_000)

  it('the first year begins on the first usable day and lasts twelve months', async () => {
    const wedding = '저희 내년에 결혼해도 될까요? 집은 언제 구하는 게 좋아요?'
    const all = lines(await askTwo(wedding))
    const good = all.find((x) => /^좋은 때 1/.test(x.topic))!
    const start = begins(good, today)
    // The weeks to marry in begin two months after the season does.
    expect(between(seasonDays(good, today)[0], start)).toBeGreaterThan(50)
    const year = all.find((x) => /첫해/.test(x.topic))!
    expect(year.text.startsWith(`${start.slice(0, 4)}년 ${Number(start.slice(5, 7))}월~`)).toBe(
      true
    )

    const wrong: string[] = []
    let seen = 0
    function check(note: string, day: string, name: string) {
      const list = lines(note)
      const time = list.find((x) => /^(?:좋은 때|그나마 나은 때)/.test(x.topic))
      const first = list.find((x) => /첫해/.test(x.topic))
      if (!time || !first || !USABLE.test(time.text)) return
      const from = begins(time, day)
      const days = [...first.text.matchAll(/\d{4}-\d\d-\d\d/g)].map((m) => m[0])
      seen++
      if (days.some((d) => d < from)) wrong.push(`${name}: ${from} but ${days.sort()[0]}`)
      // The last three months end when a year is over, not a month before.
      const rows = first.text.split(' // ').map((x) => /^\d+년 \d+월~(\d+)년 (\d+)월/.exec(x)!)
      const [y, m] = rows.at(-1)!.slice(1).map(Number)
      const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
      if (rows.length === 4 && between(from, end) < 357) wrong.push(`${name}: ${from} to ${end}`)
    }
    for (const c of coupleCases(24, 48)) {
      const at = { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone } as const
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      const input = { ...coupleInput(c), relation: 'lover' }
      check(await buildCoupleMustTell(input, { ...at, question: wedding }), day, describeCouple(c))
    }
    for (const c of sheetCases(24, 614)) {
      const at = { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone } as const
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      const note = await buildMustTell(c.person, { ...at, question: '언제 가게를 열면 좋을까요?' })
      check(note, day, describeCase(c))
    }
    expect(wrong).toEqual([])
    expect(seen).toBeGreaterThan(15)
  }, 1_800_000)

  it('a home beside a wedding: weeks to move in after signing, clean or called hard, with both sides', async () => {
    const wrong: string[] = []
    const seen = { clean: 0, none: 0, short: 0 }
    // Every pair twice: as they are, and as if it were half a year later.
    const days = coupleCases(24, 49).flatMap((c) => [
      c,
      { ...c, now: new Date(c.now.getTime() + 180 * DAY) },
    ])
    for (const [i, c] of days.entries()) {
      const input = { ...coupleInput(c), relation: 'lover' }
      if (input.a.birthTimeUnknown || input.b.birthTimeUnknown) continue
      const at = { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone } as const
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      const question =
        i % 2
          ? '저희 내년에 결혼해도 될까요? 집은 언제 구하는 게 좋아요?'
          : 'Should we get married next year? When should we look for a home?'
      const note = await buildCoupleMustTell(input, { ...at, question, lang: i % 2 ? 'ko' : 'en' })
      const tables = textOf(await buildCoupleRawTables(input, at))
      const bad = unfit(tables, ['{A}', '{B}'], 'days')
      for (const line of lines(note)) {
        const sign = signOf(line.text)
        if (!sign) continue
        const name = `${describeCouple(c)} | ${line.topic}`
        const m = MOVE.exec(line.text)
        if (!m) {
          seen.short++
          if (!/이사까지 하기에는 날이 모자람|too few weeks/.test(line.text))
            wrong.push(`${name}: none`)
          continue
        }
        const start = begins(line, day)
        if (!inTables(tables, ['{A}', '{B}'], start)) continue
        const [from, through] = [m[3], m[4]]
        if (between(sign.span[1], from) < 28) wrong.push(`${name}: ${from} right after signing`)
        if (between(through, start) < 14) wrong.push(`${name}: ${through}, wedding ${start}`)
        const free = longestFree([plusDays(sign.span[1], 28), plusDays(start, -15)], bad)
        const touches = bad.some(([a, b]) => a <= through && b >= from)
        const none = !!(m[1] ?? m[2])
        const poor = !/도움:|for:/.test(m[5]) && /힘듦:|against:/.test(m[5])
        if (none !== (free < 14 || poor)) wrong.push(`${name}: none ${none}, free ${free}`)
        if (free >= 14 && touches) wrong.push(`${name}: bad`)
        if (free < 14 && !/힘듦:|against:/.test(m[5])) wrong.push(`${name}: nothing hard told`)
        if (none) seen.none++
        else seen.clean++
      }
    }
    expect(wrong).toEqual([])
    expect(seen.clean).toBeGreaterThan(5)
    expect(seen.none).toBeGreaterThan(0)
    // The wedding itself is the only change of those two who ask about a wedding alone.
    expect(await askTwo('저희 내년에 결혼해도 될까요?')).not.toMatch(/이사하기 가장 나은 때/)
    expect(await askTwo('저희 언제 이사하면 좋을까요?')).not.toMatch(/서명하고 나서/)
  }, 1_800_000)

  it('a month that is hard for both people is told once, with both names', async () => {
    const wrong: string[] = []
    let seen = 0
    for (const c of coupleCases(30, 50)) {
      const input = { ...coupleInput(c), relation: 'lover' }
      const at = { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone } as const
      const question = '저희 언제 같이 살면 좋을까요?'
      const note = await buildCoupleMustTell(input, { ...at, question })
      const tables = textOf(await buildCoupleRawTables(input, at))
      const months = (who: string) =>
        block(tables, who, '월운')
          .filter((x) => /^\d{4}-/.test(x) && DAY_CLASH.test(x.split(' | ').pop()!))
          .map((x) => rowSpan(x)[0])
      const both = months('{A}').filter((x) => months('{B}').includes(x))
      for (const line of lines(note)) {
        const hard = AHEAD.exec(line.text)?.[1] ?? ''
        for (const from of both) {
          const told = new RegExp(`(\\S+) [\\d~·-]*${from}~[\\d~·-]+ 가장 가까운 사람`, 'g')
          const names = [...hard.matchAll(told)].map((m) => m[1])
          if (!names.length) continue
          seen++
          if (names.join() !== '{A}·{B}') wrong.push(`${describeCouple(c)}: ${from} ${names}`)
        }
      }
    }
    expect(wrong).toEqual([])
    expect(seen).toBeGreaterThan(5)
  }, 1_800_000)

  it('an element that comes for the third year is called so', async () => {
    const ko = await ask('내년 여름에 제 가게를 열어도 될까요?')
    expect(ko).toMatch(/丁 화 [가-힣]+ 2025년부터 세 해째/)
    expect(ko).not.toMatch(/丁 화 [가-힣]+ 2026년에도/)
    const en = await ask('Should I open my own shop next summer?', { lang: 'en' })
    expect(en).toMatch(/丁 Fire [a-z ]+ for the third year in a row since 2025/)
    // The short form stays as it was.
    expect(await ask('이직 언제가 좋아요?', { long: false })).not.toMatch(/해째/)
  })

  it('two people who ask about their whole life get several good times, later years and later periods', async () => {
    for (const lang of ['ko', 'en'] as const) {
      const question =
        lang === 'ko'
          ? '저희 둘의 인생 전체를 봐 주세요.'
          : 'Please look at our whole life together.'
      const note = await askTwo(question, { lang })
      const all = lines(note)
      expect(all.length).toBeGreaterThan(15)
      expect(all.filter((x) => /^(?:좋은 때|Good time) \d/.test(x.topic)).length).toBe(2)
      expect(all.filter(isTime).length).toBeGreaterThan(2)
      // The whole life has their work in it, of both.
      const work = all.find((x) => /^(?:일과 재능|Work)/.test(x.topic))!
      expect(work.text).toMatch(/\{A\}[^{]*.*\{B\}/)
      const later = all.find((x) => /^(?:앞으로의 10년들|The ten-year periods)/.test(x.topic))!
      for (const who of ['{A}', '{B}'])
        expect(later.text.split(who).length, later.text).toBeGreaterThan(2)
      expect(topics(note)).toContain(lang === 'ko' ? '그 뒤의 해들' : 'The years after that')
      // A question about the two of them, not about all their years, has none of this.
      const plain = await askTwo(lang === 'ko' ? '저희 잘 맞나요?' : 'Do we fit together?', {
        lang,
      })
      expect(topics(plain).join()).not.toMatch(/그 뒤의|after th/)
    }
  })

  it('no question comes out with an empty list, not even one the code cannot read', async () => {
    const thin: string[] = []
    const count = (name: string, note: string, least: number) => {
      const n = topics(note).length
      if (n < least) thin.push(`${name}: ${n}`)
    }
    for (const question of [
      '그냥 답답해요',
      '앞으로 어떻게 될까요?',
      '사람들이 저를 어떻게 봐요?',
      '차를 바꿔도 될까요?',
      '제 상사는 어떤 사람이에요?',
      '아이는 언제 생길까요?',
      '운전면허 딸 수 있을까요?',
      '오늘 운세 어때요?',
      'What should I focus on?',
      'What will my forties be like?',
      'What about March?',
    ])
      count(question, await ask(question, { lang: /[가-힣]/.test(question) ? 'ko' : 'en' }), 5)
    for (const question of [
      '저희 앞으로 어떻게 될까요?',
      '저희 언제 이사하면 좋을까요?',
      '남편이 돈을 너무 써요',
      '와이프랑 자꾸 싸워요',
      '애인이 저를 좋아할까요?',
      '민재가 저를 어떻게 생각할까요?',
      '그럼 돈은 어떻게 합치는 게 좋을까요?',
      '아이는 언제 갖는 게 좋을까요?',
      '시댁이랑은 잘 지낼 수 있을까요?',
      '저희 내년에 결혼해도 될까요? 집은 언제 구하는 게 좋아요?',
      '그냥 답답해요',
      'When should we get married?',
      'What should I do?',
    ])
      count(question, await askTwo(question, { lang: /[가-힣]/.test(question) ? 'ko' : 'en' }), 10)
    // Friends have no home and no wedding, and still the talk between the two of them.
    count('friends', await askTwo('저희 같이 가게를 열어도 될까요?', {}, 'friend'), 8)
    // However often they ask on, something is left to say.
    const talk = (questions: string[], send: typeof ask | typeof askTwo) =>
      questions.reduce(async (before, question, i) => {
        await before
        const note = await send(question, { earlier: questions.slice(0, i) })
        count(`${i + 1}. ${question}`, note, 3)
      }, Promise.resolve())
    await talk(
      [
        '내년 여름에 가게를 열어도 될까요?',
        '직원은 몇 명이 좋을까요?',
        '더 자세히 말해 주세요',
        '제가 뭘 조심해야 해요?',
        '돈은요?',
        '일은요?',
      ],
      ask
    )
    await talk(
      [
        '저희 내년에 결혼해도 될까요?',
        '돈은 어떻게 합칠까요?',
        '아이는요?',
        '왜 자꾸 싸울까요?',
        '더 자세히 말해 주세요',
        '언제가 제일 좋아요?',
      ],
      askTwo
    )
    expect(thin).toEqual([])
  }, 1_800_000)

  it('"when" always gets a time, even when every good time was told before', async () => {
    const asked = [
      '이직 언제가 좋아요?',
      '그럼 언제가 제일 좋아요?',
      '또 언제가 좋아요?',
      '그 뒤에는 언제요?',
    ]
    for (let i = 1; i <= asked.length; i++) {
      const note = await ask(asked[i - 1], { earlier: asked.slice(0, i - 1) })
      expect(topics(note).join(), asked[i - 1]).toMatch(/좋은 때|그나마 나은 때/)
    }
    const wed = [
      '저희 언제 결혼하면 좋을까요?',
      '언제가 제일 좋아요?',
      '또 언제가 좋아요?',
      '그 뒤에는 언제요?',
    ]
    for (let i = 1; i <= wed.length; i++) {
      const note = await askTwo(wed[i - 1], { earlier: wed.slice(0, i - 1) })
      expect(topics(note).join(), wed[i - 1]).toMatch(/좋은 때|그나마 나은 때/)
    }
  }, 1_800_000)

  it('money, a home and children between two people: their own topic first, and no day for children', async () => {
    const first = async (question: string) =>
      lines(await askTwo(question)).filter((x) => !isTime(x))[0]
    expect((await first('그럼 돈은 어떻게 합치는 게 좋을까요?')).topic).toBe('돈')
    expect((await first('저희 언제 이사하면 좋을까요?')).topic).toBe('함께 사는 집과 돈')
    expect((await first('둘이 가게를 같이 열어도 될까요?')).topic).toBe('일과 재능')
    for (const question of ['아이는 언제 갖는 게 좋을까요?', 'When should we have kids?']) {
      const note = await askTwo(question, { lang: /[가-힣]/.test(question) ? 'ko' : 'en' })
      expect(topics(note)[0]).toMatch(/가족과 집|Family and home/)
      expect(note).not.toMatch(
        /좋은 때|good time|5하우스 시작|5th house (?:begins|starts)|\d{4}-\d\d-\d\d/i
      )
    }
    // A home beside a wedding: the weeks to sign before it are there.
    const both = await askTwo('저희 내년에 결혼해도 될까요? 집은 언제 구하는 게 좋아요?')
    expect(lines(both).some((x) => /^좋은 때/.test(x.topic) && signOf(x.text))).toBe(true)
    expect(today < '2027').toBe(true)
  })
})
