/**
 * The must-tell list of the long form (src/lib/destiny/mustTell/long.ts and longTimes.ts), read back from
 * its text: every month and every exact contact of a named season is there and stands in the tables of the
 * same request, a time called good is good in its months as well, a usable span keeps away from every
 * clashing month and hard contact and tells both of its sides, the time they ask about comes first, the later
 * years have both halves of their table row, and a follow-up stays with its own question without a fact told
 * before.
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
const { ziweiOff } = await import('@/lib/destiny/rawTables/ziwei')
type SheetPerson = import('@/lib/destiny/sheetRows').SheetPerson
type RawTables = import('@/lib/destiny/rawTables/person').RawTables
type TellLine = import('./lib/tellRef').TellLine

const BOTH = { saju: true, astro: true }
const now = new Date('2026-12-26T03:00:00Z')
const today = '2026-12-26'
const textOf = (t: RawTables) => `${t.birth}\n\n${t.today}`
const born = (
  birthDate: string,
  birthTime: string | null,
  sex: 'female' | 'male'
): SheetPerson => ({
  birthDate,
  birthTime: birthTime ?? '12:00',
  birthTimeUnknown: !birthTime,
  birthCityUnknown: false,
  sex,
  timeZone: 'Asia/Seoul',
  latitude: 37.57,
  longitude: 126.98,
})
const her = born('1988-08-21', '07:30', 'female')
const pair = { a: born('1998-06-17', '20:45', 'female'), b: born('1995-09-05', null, 'male') }
type SoloOptions = Partial<Parameters<typeof buildMustTell>[1]>
const LONG = { now, sources: BOTH, lang: 'ko' as const, earlier: [], long: true, ziwei: true }
const ask = (question: string, opts: SoloOptions = {}, person = her) =>
  buildMustTell(person, { ...LONG, question, ...opts })
const askTwo = (question: string, opts: SoloOptions = {}, relation = 'lover') =>
  buildCoupleMustTell({ ...pair, relation }, { ...LONG, question, ...opts })

/** The list without the months and days that stand above it, and those. */
const split = (note: string): { above: string; list: string } => {
  const at = note.search(/\[(?:이 질문에|Facts for)/)
  return { above: note.slice(0, at).trim(), list: note.slice(at) }
}
const topics = (note: string) => linesOf(split(note).list).map((x) => x.topic)
const langOf = (question: string) => (/[가-힣]/.test(question) ? 'ko' : 'en') as 'ko' | 'en'

// ─── readers ───────────────────────────────────────────────────────────────────────────

/** '2027-02-20 목성 화성 60' for every contact of the transit table of one person ('' or '{A}'). */
function tableContacts(tables: string, who: string): string[] {
  const title = who ? `\\[${who}: ` : '\\['
  const table = tables
    .split(/\n\n+/)
    .find((b) => new RegExp(`^${title}(?:트랜짓|TRANSITS), `).test(b))
  // A planet that touches nothing in these years has a dash.
  const rows = (table?.split('\n').slice(1) ?? []).filter((row) => /\d{4}-/.test(row))
  return rows.flatMap((row) => {
    const [, body, cells] = /^(\S+): (.+)$/.exec(row)!
    return cells.split(' / ').flatMap((cell) => {
      const [, target, aspect, days] = /^(\D+?) ([^\s\d(]+)(?:\(\d+°\))? (\d{4}-.+)$/.exec(cell)!
      return days.split(', ').map((d) => `${d} ${body} ${aspect} ${target}`)
    })
  })
}
const planetOf = (c: string) => c.split(' ')[1]
const isJoined = (c: string) => / (?:합|conjunction) /.test(c)
const isHard = (c: string) =>
  /사각|대립|square|opposition/.test(c) ||
  (isJoined(c) && /토성|명왕성|Saturn|Pluto/.test(planetOf(c)))
/** '2027-06-19 말과 서류가 …(목성 삼각 수성)' → '2027-06-19 목성 삼각 수성': the meaning comes first, the chart after it. */
const DATE =
  /^(?:\{[AB]\} )?((?:around )?(?:\d{4}-\d\d-\d\d(?:~\d{4}-\d\d-\d\d)?|\d{4}년 \d+월쯤?|[A-Z][a-z]+ \d{4})) /
const chartOf = (item: string) => {
  const named = /\(([^()]+)\)$/.exec(item)?.[1]
  return named ? `${DATE.exec(item)![1]} ${named}` : item
}
const isSoft = (c: string) =>
  /삼각|육분|trine|sextile/.test(c) || (isJoined(c) && /목성|Jupiter/.test(planetOf(c)))
interface Usable {
  from: string
  through: string
  mixed: boolean
  plus: string[]
  minus: string[]
}
interface Block {
  title: string
  usable: Usable[]
  /** The four months before it. */
  ahead?: Usable
  rows: Array<{ who: string; label: string; items: string[] }>
}
const USABLE = /^(?:쓸 수 있는 동안|usable spans): (.+)$/
const SPAN = /(\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d)( ?\((?:엇갈림|mixed)\))?/
/** '2027-06-06~2027-07-23(엇갈림) | 도움: … | 힘듦: …' */
function usableOf(text: string): Usable {
  const [head, ...sides] = text.split(' | ')
  const [, from, through, mixed] = SPAN.exec(head)!
  const side = (words: RegExp) =>
    sides
      .filter((x) => words.test(x))
      .flatMap((x) => x.replace(words, '').split(/, (?=(?:\{|\d{4}|[A-Z][a-z]+ \d{4}))/))
  return {
    from,
    through,
    mixed: !!mixed,
    plus: side(/^(?:도움|for): /),
    minus: side(/^(?:힘듦|against): /),
  }
}
/** The spans at the end of a line of the list. */
const usableIn = (line: TellLine): string[] =>
  /(?:쓸 수 있는 동안|usable spans): ([^/]+)/.exec(line.text)?.[1].trim().split(', ') ?? []
/** The best weeks for a signature in the months before a time; one of the first groups is there when none are good. */
const SIGN =
  /(?:그 앞에 계약하고 서명하기 (?:가장 나은 때|(좋은 때는 없음), 그나마 나은 때)|(?:best weeks|(no good weeks)) before it to sign(?:, the least difficult)?): ([^/]+)/
const signOf = (text: string) => {
  const m = SIGN.exec(text)
  return m && { none: !!(m[1] ?? m[2]), weeks: usableOf(m[3].trim()) }
}
const AHEAD = /^(?:그 앞 넉 달|four months before it): (.+)$/
const LABELS =
  /^(\{[AB]\} )?(월운|유월|도움 되는 각|힘든 각|그 밖의 각|saju months|Zi Wei months|helpful contacts|hard contacts|other contacts): (.+)$/
const TEN_YEARS = /^(?:앞으로 열 해를 하나씩|The next ten years one by one)/
/** The rows of the ten years after the named times. */
const yearRows = (note: string): string[] => {
  const lines = split(note).above.split('\n')
  const at = lines.findIndex((x) => TEN_YEARS.test(x))
  return at < 0 ? [] : lines.slice(at + 1)
}
/** The blocks above the list, one for every named time. */
function blocksOf(above: string): Block[] {
  const out: Block[] = []
  for (const line of above.split('\n').slice(1)) {
    if (TEN_YEARS.test(line)) break
    const m = LABELS.exec(line)
    const usable = USABLE.exec(line)?.[1]
    const ahead = AHEAD.exec(line)?.[1]
    if (ahead) out[out.length - 1].ahead = usableOf(ahead)
    else if (usable) out[out.length - 1].usable = usable.split(' // ').map(usableOf)
    else if (m)
      out[out.length - 1].rows.push({
        who: (m[1] ?? '').trim(),
        label: m[2],
        items: m[3].split(' // ').map((x) => (isContacts(m[2]) ? chartOf(x) : x)),
      })
    else out.push({ title: line, usable: [], rows: [] })
  }
  return out
}
const isContacts = (label: string) => /각$|contacts$/.test(label)
const isSaju = (label: string) => /월운|saju/.test(label)

/** A clash or a punishment with the day pillar, and the letter it meets. */
const DAY_CLASH = /(?:^|, )(?:\S+·)?(?:일|day)(?:·\S+)? (\S)\S* [^,]*(?:충|형|clash|punishment)/
/** The month rows of the saju table of one person. */
const monthTable = (tables: string, who: string): string[] =>
  (
    tables
      .split(/\n\n+/)
      .find((b) => new RegExp(`^\\[${who ? `${who}: ` : ''}(?:월운|MONTHS)\\]`).test(b)) ?? ''
  )
    .split('\n')
    .filter((x) => /^\d{4}-\d\d-\d\d~/.test(x))
const dayCount = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1
/** First and last day of a named time, the first not before today. */
function daysOf(line: TellLine, day: string): [string, string] {
  // '물은 때: 2027년 여름(6월~8월), 6월 6일부터 좋은 때' — the days are before the verdict.
  const text = isAsked(line) ? line.text.replace(VERDICT, '') : line.text
  const [from, to] = seasonDays({ ...line, text }, day)
  return [from < day ? day : from, to]
}
/** The first day a plan can begin: the first usable one, where the days are counted. */
const beginsOn = (line: TellLine, block: Block, day: string): string =>
  block.usable[0]?.from ?? daysOf(line, day)[0]
/** What is said about one person; a month that is hard for both has both names in front. */
const about = (all: string[], who: string): string[] =>
  all.filter((f) => !who || f.startsWith(`${who} `) || f.includes(`(${who} `))
/** The time the question names, or the next months when it is about something of now. */
const isAsked = ({ topic }: TellLine) =>
  /^(?:물은 때|지금부터 두세 달|The time they ask|The next two or three)/.test(topic)
const VERDICT =
  /, (?:[^,(]*좋은 때|조심할 때|좋은 점과[^/]+반반|a (?:good )?time [^/]+|a good time|as much [^/]+)(?= \/|$)/
/** The days of a line that are called good: a good time, or the part of the asked time that is one. */
function goodPart(line: TellLine, day: string): [string, string] | null {
  const [from, to] = daysOf(line, day)
  if (/좋은 때|good time/i.test(line.topic)) return [from, to]
  const said = isAsked(line) ? (VERDICT.exec(line.text)?.[0] ?? '') : ''
  if (!/좋은 때|good time/.test(said)) return null
  const iso = (text: string) => {
    const at = seasonDays({ topic: '', text: /월/.test(text) ? `(${text}~${text})` : text }, day)
    return at[0]
  }
  const ko = /, (?:(\d+월 \d+일)(부터|~|까지))?(?:(\d+월 \d+일)이)?/.exec(said)
  const en = / (from|until) (\w+ \d+)(?: to (\w+ \d+))?/.exec(said)
  const [first, last] = /[가-힣]/.test(said)
    ? [ko?.[2] === '까지' ? undefined : ko?.[1], ko?.[2] === '까지' ? ko[1] : ko?.[3]]
    : [en?.[1] === 'from' ? en[2] : undefined, en?.[1] === 'until' ? en[2] : en?.[3]]
  /** The year is the one that puts the day inside the asked time. */
  const at = (text: string) =>
    [from, to]
      .map((x) => x.slice(0, 4))
      .map((y) => iso(/월/.test(text) ? `${y}년 ${text}` : `${text}, ${y} to ${text}, ${y}`))
      .find((x) => x >= from && x <= to)!
  return [first ? at(first) : from, last ? at(last) : to]
}

describeRealEphemeris('the must-tell list of the long form', () => {
  const spans = { all: 0, mixed: 0, ahead: 0 }
  /**
   * The four months before a time: from the first of the fourth month before its first usable day (or today)
   * to the day before that, with every contact of the tables on its side and every month that clashes for half a month.
   */
  function wrongAhead(
    line: TellLine,
    block: Block,
    tables: string,
    people: string[],
    day: string,
    first: boolean
  ) {
    const { ahead } = block
    if (!ahead) return []
    const start = beginsOn(line, block, day)
    const wrong: string[] = []
    const early = new Date(Date.parse(`${start.slice(0, 7)}-01`))
    early.setUTCMonth(early.getUTCMonth() - 4)
    const from = early.toISOString().slice(0, 10)
    if (ahead.from !== (from > day ? from : day)) wrong.push(`ahead from ${ahead.from}`)
    if (dayCount(ahead.through, start) !== 2) wrong.push(`ahead through ${ahead.through}`)
    for (const who of people) {
      const mine = (all: string[]) => about(all, who).join()
      for (const c of tableContacts(tables, who)) {
        if (c.slice(0, 10) < ahead.from || c.slice(0, 10) > ahead.through) continue
        const words = c.split(' ').slice(1).join(' ')
        if (isHard(c) && !mine(ahead.minus).includes(words)) wrong.push(`ahead without ${c}`)
        // The later times only say what is hard before them.
        if (first && isSoft(c) && !mine(ahead.plus).includes(words))
          wrong.push(`ahead without ${c}`)
      }
      for (const row of monthTable(tables, who)) {
        const [a, b] = [row.slice(0, 10), row.slice(11, 21)]
        const days = dayCount(
          a > ahead.from ? a : ahead.from,
          b < ahead.through ? b : ahead.through
        )
        const [letter] = DAY_CLASH.exec(row.split(' | ').pop()!)?.slice(1) ?? []
        if (days >= 15 && letter && !new RegExp(`(?:일|day) ${letter} `).test(mine(ahead.minus)))
          wrong.push(`ahead without ${row}`)
      }
    }
    // The line has at most three of the hard ones, the same as above. What goes wrong with papers and
    // promises is all in it (mustTellLongAnswers.real.node.test.ts), and one more thing at least.
    const said =
      /(?:준비하는 앞 넉 달에 힘든 때|hard in the four months of preparing before it): ([^/]+)/
    const listed = said.exec(line.text)?.[1].trim() ?? ''
    if (!listed !== !ahead.minus.length) wrong.push(`ahead: ${listed} <> ${ahead.minus.join()}`)
    const items = listed.match(/\([^()]+\)/g) ?? []
    // A paper month of two people is one item, without the palace.
    const known = items.filter((x) => ahead.minus.join(', ').includes(x.slice(0, -1)))
    const papers = items.filter((x) => /화기 문[창곡]|Ji Literary|(?:수성|Mercury)\)$/.test(x))
    // Two meanings of one month for two people are one thing: '…({A} …)·…({B} …)'.
    const things = items.length - (listed.match(/\)·/g) ?? []).length
    if (things > Math.max(3, papers.length + 1) || known.length < items.length)
      wrong.push(`ahead: ${listed}`)
    return wrong
  }
  /** What is wrong with the usable spans of one time: too near to something hard, or a side left out. */
  function wrongSpans(line: TellLine, block: Block, tables: string, people: string[]): string[] {
    const [from, to] = daysOf(line, block.usable[0]?.from ?? today)
    const said = block.usable.map((x) => `${x.from}~${x.through}${x.mixed ? '!' : ''}`)
    const listed = usableIn(line).map((x) => x.replace(/ ?\((?:엇갈림|mixed)\)/, '!'))
    const wrong = said.join() === listed.join() ? [] : [`${listed.join()} <> ${said.join()}`]
    for (const x of block.usable) {
      spans.all++
      if (x.mixed) spans.mixed++
      if (x.mixed !== (x.plus.length > 0 && x.minus.length > 0)) wrong.push(`${x.from}: mark`)
      if (x.from < from || x.through > to) wrong.push(`${x.from}: outside`)
      if (dayCount(x.from, x.through) < (isAsked(line) ? 7 : 14)) wrong.push(`${x.from}: short`)
      const overlap = (a: string, b: string) =>
        dayCount(a > x.from ? a : x.from, b < x.through ? b : x.through)
      for (const who of people) {
        const mine = (all: string[]) => about(all, who).join()
        for (const c of tableContacts(tables, who)) {
          const [day, ...words] = c.split(' ')
          const near = dayCount(x.from, day) > -6 && dayCount(day, x.through) > -6
          if (isHard(c) && near) wrong.push(`${x.from}: near ${c}`)
          const inside = day >= x.from && day <= x.through
          const [planet, aspect, target] = words
          const told = [`${planet} ${aspect} ${target}`, `${planet} ${target}`]
          if (isSoft(c) && inside && !told.some((f) => mine(x.plus).includes(f)))
            wrong.push(`${x.from}: without ${c}`)
        }
        const months = block.rows.find((r) => r.who === who && isSaju(r.label))?.items ?? []
        for (const row of months) {
          const days = overlap(row.slice(0, 10), row.slice(11, 21))
          const relations = row.split(' | ').pop()!
          const at = (pillar: string, kinds: string) =>
            new RegExp(`(?:^|, )(?:\\S+·)?(?:${pillar})(?:·\\S+)? \\S [^,]*(?:${kinds})`).test(
              relations
            )
          if (days > 0 && at('일|day', '충|형|clash|punishment'))
            wrong.push(`${x.from}: clashing month ${row}`)
          if (days >= 5 && at('월|month', '충|형|clash|punishment'))
            if (
              !/월 \S (?:충|형|삼형|자형)|month \S [a-z -]*(?:clash|punishment)/.test(mine(x.minus))
            )
              wrong.push(`${x.from}: without ${relations}`)
        }
      }
    }
    return wrong
  }
  /** What is wrong with the seasons of one note, against the tables of the same request. */
  function wrongIn(
    note: string,
    tables: string,
    day: string,
    people: string[],
    // They did not ask when: the time is one line, without its months and days.
    bare = false
  ): string[] {
    const { above, list } = split(note)
    const blocks = blocksOf(above)
    const seasons = linesOf(list).filter(
      (x) => isTime(x) || isAsked(x) || /^(?:그나마|Least)/.test(x.topic)
    )
    const wrong: string[] = []
    if (blocks.length !== (bare ? 0 : seasons.length)) wrong.push(`${blocks.length} blocks`)
    // Nothing is said to be missing: a side without a fact is not in the line.
    if (/(?:^|[/:,]) *(?:없음|none)? *(?:\/|$)/m.test(list.replace(/ \/\/ /g, ' | ')))
      wrong.push('an empty fact')
    seasons.forEach((line, i) => {
      const block: Block = bare ? { title: `${line.topic}, `, usable: [], rows: [] } : blocks[i]
      if (!block?.title.startsWith(`${line.topic}, `)) return wrong.push(`no block: ${line.topic}`)
      const [from, to] = daysOf(line, day)
      const called = goodPart(line, day)
      wrong.push(...wrongSpans(line, block, tables, people).map((x) => `${line.topic} ${x}`))
      wrong.push(
        ...wrongAhead(line, block, tables, people, day, !i).map((x) => `${line.topic} ${x}`)
      )
      if (block.ahead) spans.ahead++
      // Only the first time has its exact days: many dates in the data become many dates in the answer.
      const dated = block.rows.some((r) => isContacts(r.label) && /^\d{4}-/.test(r.items[0]))
      if (dated && i) wrong.push(`${line.topic}: exact days again`)
      let [hard, soft] = [0, 0]
      const months = new Map<string, boolean>()
      for (const who of people) {
        const rows = block.rows.filter((r) => r.who === who)
        // Every contact of the table inside the season, and none beside it.
        const want = tableContacts(tables, who).filter((c) => c >= from && c.slice(0, 10) <= to)
        const got = rows.filter((r) => isContacts(r.label)).flatMap((r) => r.items)
        // Without a birth time, and about money, only the months are said.
        const words = (c: string) => c.split(' ').slice(-3).join(' ')
        const exact = got.every((c) => /^\d{4}-\d\d-\d\d /.test(c))
        const [a, b] = exact ? [want, got] : [want, got].map((xs) => [...new Set(xs.map(words))])
        if (!bare && [...a].sort().join() !== [...b].sort().join())
          wrong.push(`${line.topic} ${who}: ${a.join()} <> ${b.join()}`)
        const [start, end] = called ?? [from, to]
        const near = want.filter((c) => c >= start && c.slice(0, 10) <= end)
        hard += new Set(near.filter(isHard).map(words)).size
        soft += new Set(near.filter(isSoft).map(words)).size
        // Month rows: no gap, and the rows the tables have are the same rows.
        const saju = rows.filter((r) => isSaju(r.label)).flatMap((r) => r.items)
        const own = monthTable(tables, who)
        let next = ''
        for (const row of saju) {
          const [first, last] = row.slice(0, 21).split('~')
          if (next && dayCount(next, first) !== 2) wrong.push(`gap before ${row}`)
          next = last
          const same = own.find((x) => x.startsWith(`${first}~`))
          if (same && same !== row) wrong.push(`row ${row} <> ${same}`)
          const inside = dayCount(first > start ? first : start, last < end ? last : end)
          if (inside < 1) continue
          const clash = DAY_CLASH.test(row.split(' | ').pop()!)
          // A good time does not begin or end in a month that clashes with their day.
          const edge = (first <= start && start <= last) || (first <= end && end <= last)
          if (called && edge && clash) wrong.push(`${line.text}: edge ${row}`)
          if (inside < 10) continue
          const id = first.slice(0, 7)
          months.set(id, !!months.get(id) || clash)
        }
        if (saju.length && (saju[0].slice(0, 10) > from || next < to)) wrong.push('months missing')
      }
      if (!called) return
      const bad = [...months.values()].filter(Boolean).length
      if (months.size && bad * 2 >= months.size) wrong.push(`${line.text}: ${bad} clashing months`)
      if (hard > soft) wrong.push(`${line.text}: ${hard} hard, ${soft} helpful`)
    })
    return wrong
  }

  it('names every month and contact of a time, and calls no season good that is not', async () => {
    const wrong: string[] = []
    let [seasons, least, asked, cut] = [0, 0, 0, 0]
    const questions = {
      ko: [
        '내 사주 봐줘',
        '이직 언제가 좋아?',
        '언제 결혼해?',
        '돈 많이 벌까?',
        '내년 여름에 가게를 열어도 될까? 대출도 받아야 해.',
        '지난주에 회사에서 크게 혼났어. 계속 다녀도 될까?',
      ],
      en: [
        'Read my chart',
        'When should I change jobs?',
        'When will I marry?',
        'Will I have money?',
        'Should I open my own shop next summer? I would need a loan too.',
        'My ex texted me last week. Should I answer?',
      ],
    }
    for (const [i, c] of sheetCases(32, 4711).entries()) {
      const lang = i % 2 ? 'ko' : 'en'
      const own = { now: c.now, viewerTimeZone: c.viewerTimeZone, sources: BOTH, lang } as const
      const tables = textOf(await buildRawTables(c.person, own))
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      for (const question of questions[lang]) {
        const note = await buildMustTell(c.person, { ...own, ...LONG, ...own, question })
        if (!note) continue
        const lines = linesOf(split(note).list)
        seasons += lines.filter(isTime).length
        least += lines.filter((x) => /^(?:그나마|Least)/.test(x.topic)).length
        asked += lines.filter((x) => isAsked(x) && goodPart(x, day)).length
        cut += lines.filter((x) => isTime(x) && !/-01$/.test(daysOf(x, day)[0])).length
        const bare = /돈 많이|have money|texted/.test(question)
        wrong.push(
          ...wrongIn(note, tables, day, [''], bare).map((x) => `${describeCase(c)} | ${x}`)
        )
      }
    }
    expect(wrong).toEqual([])
    expect(seasons).toBeGreaterThan(150)
    expect(least).toBeGreaterThan(0)
    expect(asked).toBeGreaterThan(5)
    expect(cut).toBeGreaterThan(10)
    expect(spans.all).toBeGreaterThan(60)
    expect(spans.mixed).toBeGreaterThan(20)
    expect(spans.mixed).toBeLessThan(spans.all)
    expect(spans.ahead).toBeGreaterThan(100)
  }, 1_800_000)

  it('the season they name comes first, for and against, with other times only around it', async () => {
    for (const [question, lang, first] of [
      ['내년 여름에 제 가게를 열어도 될까요? 대출도 받아야 해요.', 'ko', /^2027년 여름\(6월~8월\)/],
      [
        'Should I open my own shop next summer? I would need a loan too.',
        'en',
        /^June to August 2027/,
      ],
    ] as const) {
      const note = await ask(question, { lang })
      const lines = linesOf(split(note).list)
      expect(lines[0].topic).toMatch(/^(?:물은 때|The time they ask about)$/)
      expect(lines[0].text).toMatch(first)
      expect(lines[0].text).toMatch(/그때 도움 되는 점: |helpful then: /)
      expect(lines[0].text).toMatch(/그때 힘든 점: |hard then: /)
      expect(blocksOf(split(note).above)[0].title).toMatch(/^(?:물은 때|The time they ask about), /)
      // Two matters in one question: the work and the money both have their facts.
      const said = lines.map((x) => x.topic).join()
      expect(said).toMatch(/일과 재능|Work and talent/)
      expect(said).toMatch(/돈|Money/)
      for (const x of lines.filter(isTime))
        expect(daysOf(x, today)[0] < '2028-06-01', x.text).toBe(true)
    }
    // A season alone goes on with the question before it.
    const next = await ask('그럼 여름은 어때요?', { earlier: ['내년 봄에 이직해도 될까요?'] })
    expect(topics(next)[0]).toBe('물은 때')
  })

  it('a thing of now gets the next two or three months, a thing of the past does not', async () => {
    const text = await ask('지난주에 전 남자친구한테 연락이 왔어요. 답할까요?')
    const lines = linesOf(split(text).list)
    expect(lines[1].topic).toBe('지금부터 두세 달')
    expect(daysOf(lines[1], today)).toEqual([today, '2027-02-28'])
    const two = linesOf(split(await askTwo('어제 크게 싸웠어. 어떻게 하지?')).list)
    expect(two[0].topic).toBe('지금부터 두세 달')
    for (const question of ['작년에 왜 그렇게 힘들었을까요?', '제 인생 전체를 봐 주세요.'])
      expect(topics(await ask(question)).join()).not.toMatch(/지금부터/)
  })

  it('a small step gets a day of the next ten, with its reason, and no calendar', async () => {
    for (const [question, lang] of [
      ['지난주에 전 남자친구한테 연락이 왔어요. 답할까요?', 'ko'],
      ['My ex texted me last week. Should I answer?', 'en'],
    ] as const) {
      for (const c of sheetCases(14, 321)) {
        const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
        const own = { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone, lang }
        const note = await buildMustTell(c.person, { ...own, question })
        if (!note) continue
        const [{ above }, lines] = [split(note), linesOf(split(note).list)]
        expect(above).toBe('')
        const days = [...lines[0].text.matchAll(/\d{4}-\d\d-\d\d/g)].map((m) => m[0])
        expect(days.length).toBeGreaterThan(0)
        expect(days.length).toBeLessThan(3)
        for (const x of days) {
          expect(dayCount(day, x)).toBeGreaterThan(1)
          expect(dayCount(day, x)).toBeLessThan(12)
          expect(x).not.toMatch(/-(?:12-24|12-25|12-31|01-01)$/)
        }
        // Each day has its reason, and the hard months are for big decisions.
        for (const part of lines[0].text.split(' / ').slice(0, days.length))
          expect(part).toMatch(/\((?:일|day) \S .+\)|걸리는 것이 없음|nothing against it/)
        expect(lines[0].text).toMatch(/답장을 미룰 까닭이 아님$|not a reply$/)
        expect(lines.filter(isTime)).toEqual([])
      }
    }
    // Not after they told of violence, and not for a big decision.
    expect(topics(await ask('회사에서 크게 혼났어요. 계속 다녀도 될까요?')).join()).not.toMatch(
      /작은 일/
    )
    expect(
      await ask('상사한테 월급 얘기를 꺼내도 될까요?', { earlier: ['남자친구가 자꾸 때려요'] })
    ).not.toMatch(/작은 일|가장 나은 날/)
  }, 1_800_000)

  it('the months before a shop or a home look at the premises, and the weeks to sign have both sides', async () => {
    const wrong: string[] = []
    const seen = { all: 0, mixed: 0, none: 0, snag: 0 }
    /** The days in which money gets stuck at the premises, from the Zi Wei months of the tables. */
    const stuck = (tables: string, who: string) =>
      (
        tables
          .split(/\n\n+/)
          .find((b) =>
            new RegExp(`^\\[${who ? `${who}: ` : ''}(?:자미두수 유월|ZI WEI MONTHS)`).test(b)
          ) ?? ''
      )
        .split('\n')
        .filter((x) => /화기 [^,|]+\(전택궁\)|Ji [A-Z][\w ]+ \(Property\)/.test(x))
        .map((x) => [x.slice(0, 10), x.slice(11, 21)] as const)
    const shared = (a: readonly [string, string], b: readonly [string, string]) =>
      dayCount(a[0] > b[0] ? a[0] : b[0], a[1] < b[1] ? a[1] : b[1])
    function check(note: string, tables: string, people: string[], day: string, name: string) {
      const { above, list } = split(note)
      for (const block of blocksOf(above)) {
        const { ahead } = block
        const line = linesOf(list).find((x) => block.title.startsWith(`${x.topic}, `))!
        const said = signOf(line.text)
        const start = beginsOn(line, block, day)
        if (!ahead || dayCount(ahead.from, start) < 28 + 14) {
          if (said) wrong.push(`${name} | ${line.topic}: weeks to sign without months before it`)
          continue
        }
        for (const who of people)
          for (const row of stuck(tables, who))
            if (shared(row, [ahead.from, ahead.through]) >= 15) {
              seen.snag++
              if (!about(ahead.minus, who).some((f) => /전택궁|Property/.test(f)))
                wrong.push(`${name} | ${line.topic}: premises left out ${row.join()}`)
            }
        if (!said) {
          wrong.push(`${name} | ${line.topic}: no weeks to sign`)
          continue
        }
        const { weeks } = said
        const days = [weeks.from, weeks.through] as const
        seen.all++
        if (said.none) seen.none++
        if (weeks.mixed) seen.mixed++
        const at = `${name} | ${line.topic} ${days.join('~')}`
        if (weeks.mixed !== (weeks.plus.length > 0 && weeks.minus.length > 0))
          wrong.push(`${at}: mark`)
        const length = dayCount(...days)
        if (length < 14 || length > 31) wrong.push(`${at}: ${length} days`)
        // Time is left for the loan, the works and the boxes.
        if (weeks.from < ahead.from || dayCount(weeks.through, start) < 29)
          wrong.push(`${at}: outside`)
        for (const who of people) {
          for (const row of stuck(tables, who))
            if (
              shared(row, days) >= 5 &&
              !about(weeks.minus, who).some((f) => /전택궁|Property/.test(f))
            )
              wrong.push(`${at}: the premises are not in it`)
          if (said.none) continue
          const near = tableContacts(tables, who).filter(
            (c) =>
              isHard(c) &&
              dayCount(weeks.from, c.slice(0, 10)) > -6 &&
              dayCount(c.slice(0, 10), weeks.through) > -6
          )
          if (near.length) wrong.push(`${at}: near ${near.join()}`)
          for (const row of monthTable(tables, who))
            if (
              DAY_CLASH.test(row.split(' | ').pop()!) &&
              shared([row.slice(0, 10), row.slice(11, 21)], days) > 0
            )
              wrong.push(`${at}: in a clashing month`)
        }
      }
    }
    for (const [i, c] of sheetCases(24, 505).entries()) {
      if (c.person.birthTimeUnknown) continue
      const lang = i % 2 ? 'ko' : 'en'
      const own = {
        now: c.now,
        viewerTimeZone: c.viewerTimeZone,
        sources: BOTH,
        ziwei: true,
        lang,
      } as const
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      const question =
        lang === 'ko' ? '내년 가을에 가게를 열어도 될까요?' : 'Should I open my own shop next fall?'
      const note = await buildMustTell(c.person, { ...LONG, ...own, question })
      if (!note) continue
      check(note, textOf(await buildRawTables(c.person, own)), [''], day, describeCase(c))
    }
    for (const c of coupleCases(16, 41)) {
      const input = coupleInput(c)
      if (input.a.birthTimeUnknown || input.b.birthTimeUnknown) continue
      const own = {
        now: c.now,
        viewerTimeZone: c.viewerTimeZone,
        sources: BOTH,
        ziwei: true,
        lang: 'ko',
      } as const
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      const question = '우리 내년 가을에 같이 살아도 될까요?'
      const note = await buildCoupleMustTell(
        { ...input, relation: 'lover' },
        { ...LONG, ...own, question }
      )
      if (!note) continue
      const tables = textOf(await buildCoupleRawTables({ ...input, relation: 'lover' }, own))
      check(note, tables, ['{A}', '{B}'], day, describeCouple(c))
    }
    expect(wrong).toEqual([])
    expect(seen.all).toBeGreaterThan(25)
    expect(seen.mixed).toBeGreaterThan(5)
    expect(seen.snag).toBeGreaterThan(5)
    // Nothing to sign: no such weeks. About money no day is said.
    expect(await ask('언제 결혼해?')).not.toMatch(SIGN)
    expect(await ask('돈은 언제 좋아져요?')).not.toMatch(SIGN)
  }, 1_800_000)

  it('the next answer brings no new warning about the weeks the first one gave for signing', async () => {
    const owner = born('1985-05-09', '13:20', 'female')
    const first = '내년 여름에 제 가게를 열어도 될까요? 대출도 받아야 해요.'
    const told = linesOf(split(await ask(first, {}, owner)).list)
    const good = told.find((x) => /^좋은 때 1/.test(x.topic))!
    const { weeks } = signOf(good.text)!
    // One good and one hard thing about them, and the snag at the premises is told in the first answer.
    expect(weeks.plus.length).toBeGreaterThan(0)
    expect(weeks.minus.length).toBeGreaterThan(0)
    expect(good.text).toMatch(/준비하는 앞 넉 달에 힘든 때: [^/]*전택궁/)
    const [start] = daysOf(good, today)
    const early = new Date(Date.parse(`${start.slice(0, 7)}-01`))
    early.setUTCMonth(early.getUTCMonth() - 4)
    const from = early.toISOString().slice(0, 10)
    const next = await ask('그럼 돈은 언제부터 좀 편해질까요?', { earlier: [first] }, owner)
    const care = linesOf(split(next).list).filter((x) => /조심할 때/.test(x.topic))
    for (const x of care) {
      const [a, b] = daysOf(x, today)
      expect(b < from || a >= start, x.text).toBe(true)
    }
  })

  it('nothing stands beside the question: no home, rest, helpers or first year they did not ask about', async () => {
    const beside =
      /돕는 사람|그동안의 집|첫해|People who help|Home, loved ones and rest|first year after/
    const asked: Array<[string, readonly string[]]> = [
      ['내년 여름에 제 가게를 열어도 될까요? 대출도 받아야 해요.', []],
      ['이직해도 될까요?', []],
      ['시험 붙을까요?', []],
      ['강아지 키워도 될까요?', []],
      ['What work fits me?', []],
      ['Should I get a dog?', []],
      ['엄마랑 자꾸 싸워요', []],
      ['요즘 잠을 잘 못 자요', []],
      ['그럼 언제가 제일 좋아요?', ['이직해도 될까요?']],
      ['돈은요?', ['이직해도 될까요?']],
    ]
    for (const [question, earlier] of asked)
      expect(topics(await ask(question, { lang: langOf(question), earlier })).join()).not.toMatch(
        beside
      )
    for (const question of ['우리 결혼해도 될까요?', 'Why do we keep fighting?'])
      expect(topics(await askTwo(question, { lang: langOf(question) })).join()).not.toMatch(beside)
    // What does bear on it is there: who comes back to a shop, what stays of the money, who suits them.
    const shop = topics(await ask(asked[0][0]))
    expect(shop).toEqual(
      expect.arrayContaining(['손님과 다시 오는 까닭', '돈이 남는 곳과 새는 곳'])
    )
    expect(topics(await ask('이직해도 될까요?'))).not.toContain('손님과 다시 오는 까닭')
    const love = '좋아하는 사람이 저를 좋아할까요?'
    expect(topics(await ask(love))).toContain('어떤 사람이 잘 맞나')
    // Under eighteen the partner is not in it.
    const teen = await ask('시험 붙을까?', {}, born('2011-03-02', '09:10', 'female'))
    expect(teen).not.toMatch(/배우자|부부궁|연인/)
  })

  it('no meaning is left out where a sign is named, and no sign stands for its own meaning', async () => {
    const wrong: string[] = []
    for (const lang of ['ko', 'en'] as const)
      for (const question of lang === 'ko'
        ? ['내 사주 봐줘', '이직 언제가 좋아?', '내년 여름에 가게를 열어도 될까?']
        : ['Read my chart', 'When should I change jobs?', 'Should I open a shop next summer?']) {
        const note = await ask(question, { lang })
        const text = note.replace(/^.*\[(?:MONTHS|고르라고).*$/m, '')
        // A change of the Zi Wei chart is always in brackets, behind what it means.
        for (const line of text.split('\n').filter((x) => !/^(?:유월|Zi Wei months):/.test(x)))
          for (const m of line.matchAll(
            /화[록기] [가-힣]{2} [가-힣]{2}궁|\b(?:Lu|Ji) [A-Z][\w ]+ in [\w-]+/g
          ))
            if (line[m.index - 1] !== '(') wrong.push(line.slice(m.index - 20, m.index + 40))
        if (/\((?:gain|snag)\)|이득|걸림/.test(text)) wrong.push(question)
      }
    expect(wrong).toEqual([])
  })

  it('what they are good at comes together with the work it is asked with', async () => {
    const work = topics(await ask('어떤 일이 맞을까요?'))
    const both = topics(await ask('제가 뭘 제일 잘하나요? 어떤 일이 맞을까요?'))
    const added = both.filter((x) => !work.includes(x))
    expect(added).toEqual(expect.arrayContaining(['속마음', '생각하고 말하는 방식', '작은 별']))
    expect(added).not.toContain('하루 습관과 쉼')
    expect(work.filter((x) => !both.includes(x))).toEqual([])
    expect(new Set(both).size).toBe(both.length)
  })
  it('two people who ask about a home get both Property Palaces', async () => {
    const both = { ...pair, b: { ...pair.b, birthTime: '10:20', birthTimeUnknown: false } }
    const note = await buildCoupleMustTell(
      { ...both, relation: 'lover' },
      { ...LONG, lang: 'en', question: 'Should we move in together this summer?' }
    )
    const lines = linesOf(split(note).list)
    expect(lines[0].topic).toBe('The time they ask about')
    expect(split(note).list).toMatch(/\{A\} Property Palace: .+\{B\} Property Palace: /)
  })

  it('two people drifting apart get the coming weeks and a day to talk, not a home and money', async () => {
    const lists = await Promise.all(
      ['연락이 뜸해졌어요. 왜 그럴까요?', '연락이 뜸해졌어요 왜 그럴까요?'].map(async (question) =>
        topics(await buildCoupleMustTell({ ...pair, relation: 'lover' }, { ...LONG, question }))
      )
    )
    expect(lists[0]).toEqual(lists[1])
    expect(lists[0]).toEqual(expect.arrayContaining(['말과 다툼', '지금 지나는 10년']))
    expect(lists[0].join()).toMatch(/작은 일,지금부터 두세 달/)
    expect(lists[0]).not.toContain('함께 사는 집과 돈')
    expect(
      topics(
        await buildCoupleMustTell(
          { ...pair, relation: 'lover' },
          { ...LONG, question: '우리 잘 맞아요?' }
        )
      )
    ).toContain('함께 사는 집과 돈')
  })

  it('living, working and family of two people is told with what is between them', async () => {
    const between = ['두 사람의 타고난 모습', '말과 다툼', '오래 함께하는 점']
    const asked: Array<[string, readonly string[]]> = [
      ['같이 사업해도 될까요?', ['일과 재능', '돈', '서로 채워 주는 점']],
      ['시댁 문제로 힘들어요', ['가족과 집']],
      ['저희 아이를 가져도 될까요?', ['가족과 집']],
      ['이사 문제로 의견이 안 맞아요', ['집과 사는 곳']],
    ]
    for (const [question, own] of asked)
      expect(topics(await askTwo(question)), question).toEqual(
        expect.arrayContaining([...own, ...between])
      )
    // Two friends as well, and nothing of love comes with it.
    const friends = topics(await askTwo(asked[0][0], {}, 'friend'))
    expect(friends).toEqual(expect.arrayContaining([...asked[0][1], ...between]))
    expect(friends.join()).not.toMatch(/끌리는|부부궁|짝을 대하는|함께 사는 집/)
    // The money of each of them is no question about the two.
    expect(topics(await askTwo('제 돈은 어떻게 모을까요?'))).not.toContain('말과 다툼')
  })

  it('wordings of one question to two people get one list', async () => {
    const same: ReadonlyArray<readonly string[]> = [
      ['Should we move in together?', 'Should I move in with him?', 'should we live together'],
      ['Can we work together?', 'Would we be good business partners?'],
      ['돈 때문에 자꾸 싸워요', '돈 때문에 자꾸 싸워요. 어떻게 하죠?'],
      ['Should we get married in 2027?', 'We want to get married in 2027. Good idea?'],
      ['같이 살아도 될까요?', '대화가 줄었어요. 같이 살아도 될까요?'],
      ['왜 자꾸 싸울까요?', '자꾸 싸워요. 왜 그럴까요?'],
    ]
    for (const [first, ...others] of same) {
      const lang = langOf(first)
      const list = split(await askTwo(first, { lang })).list
      for (const question of others)
        expect(split(await askTwo(question, { lang })).list, question).toBe(list)
    }
    // A quarrel about money has the money line, a wedding in a year they name the lines of a wedding.
    expect(topics(await askTwo(same[2][0]))).toEqual(
      expect.arrayContaining(['다툼이 생기는 자리', '돈'])
    )
    expect(topics(await askTwo(same[3][0], { lang: 'en' }))).toContain('Marriage')
  })

  it('a partner who changed takes no season from a question about marriage or the years ahead', async () => {
    const times = async (question: string) =>
      linesOf(split(await askTwo(question, { lang: langOf(question) })).list).filter(isTime)
    const small = /작은 일|small thing/
    for (const [question, plain] of [
      ['대화가 줄었어요. 결혼해도 될까요?', '결혼해도 될까요?'],
      ['He has gotten distant. Should we get married?', 'Should we get married?'],
      ['I am getting cold feet. Should we get married?', 'Should we get married?'],
    ])
      expect(await times(question), question).toEqual(await times(plain))
    for (const question of [
      '마음이 식었어요. 저희 미래가 있을까요?',
      'We have gotten distant. Will it get better?',
    ]) {
      const all = topics(await askTwo(question, { lang: langOf(question) })).join()
      expect(all, question).toMatch(/그 뒤의 해들|The years after that/)
      expect(all, question).not.toMatch(small)
    }
    // Back together after a silence is a season, and why he went quiet is a day in these weeks.
    const back = topics(await ask('전남친이랑 연락이 끊겼어요. 다시 만날 수 있을까요?')).join()
    expect(back).toMatch(/좋은 때/)
    expect(back).not.toMatch(small)
    for (const question of [
      '남자친구가 왜 변했을까요?',
      '남자친구가 차가워요',
      '남자친구가 답장을 안 해요',
    ])
      expect(topics(await ask(question)).join(), question).toMatch(/작은 일.*지금부터 두세 달/)
  })

  it('a month told as background is not the month they ask about', async () => {
    for (const [question, plain] of [
      ['My lease ends next month. When should I move?', 'When should I move?'],
      ['다음 달에 계약이 끝나는데 언제 이사할까요?', '언제 이사할까요?'],
    ]) {
      const lang = langOf(question)
      expect(split(await ask(question, { lang })).list, question).toBe(
        split(await ask(plain, { lang })).list
      )
    }
    // What they ask about it, or a season they plan for, stays.
    for (const question of [
      '다음 달에 이사하려고 해요. 언제가 좋을까요?',
      '다음 달에 이사하려고 해요. 언제 이사할까요?',
      '내년 여름에 이사하려고 해요. 언제 이사할까요?',
    ])
      expect(topics(await ask(question))[0], question).toMatch(/^물은 (?:달|때)/)
  })

  it('the people a question names have their line', async () => {
    const asked: Array<[string, readonly string[]]> = [
      ['회사 동료들과 사이가 안 좋아요', ['일과 재능', '사람들 사이에서의 나']],
      ['상사가 저를 싫어하는 것 같아요', ['일과 재능', '사람들 사이에서의 나']],
      ['친구랑 동업해도 될까요?', ['일과 재능', '사람들 사이에서의 나']],
      ['엄마랑 대화가 안 통해요', ['가족과 집', '생각하고 말하는 방식']],
      ['남자친구한테 제 마음을 어떻게 말할까요?', ['연애할 때의 나', '생각하고 말하는 방식']],
      ['부모님이 남자친구를 반대해요. 어떻게 하죠?', ['연애할 때의 나', '가족과 집']],
      ['친구랑 싸웠어요. 먼저 연락할까요?', ['사람들 사이에서의 나', '생각하고 말하는 방식']],
    ]
    for (const [question, own] of asked)
      expect(topics(await ask(question)), question).toEqual(expect.arrayContaining([...own]))
    expect(await ask('언니랑 자꾸 싸워요')).toMatch(/형제궁/)
    // Without them the lines stay out.
    expect(topics(await ask('이직해도 될까요?'))).not.toContain('사람들 사이에서의 나')
    expect(topics(await ask('언제 연애할까요?'))).not.toContain('가족과 집')
  })

  it('does the same for two people', async () => {
    const wrong: string[] = []
    let seasons = 0
    for (const c of coupleCases(22, 99)) {
      const input = coupleInput(c)
      const own = {
        now: c.now,
        viewerTimeZone: c.viewerTimeZone,
        sources: BOTH,
        lang: 'ko',
      } as const
      const tables = textOf(await buildCoupleRawTables(input, own))
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      for (const question of [
        '우리 언제 결혼하면 좋아?',
        '우리 왜 자꾸 싸워?',
        '우리 내년 여름에 같이 살아도 될까?',
      ]) {
        const note = await buildCoupleMustTell(input, { ...own, ...LONG, ...own, question })
        if (!note) continue
        seasons += linesOf(split(note).list).filter(isTime).length
        wrong.push(
          ...wrongIn(note, tables, day, ['{A}', '{B}'], /왜/.test(question)).map(
            (x) => `${describeCouple(c)} | ${x}`
          )
        )
      }
    }
    expect(wrong).toEqual([])
    expect(seasons).toBeGreaterThan(30)
  }, 1_800_000)

  it('says which of two times is better, and only near a time they did not ask for', async () => {
    const lines = linesOf(split(await ask('내년 여름에 가게를 열어도 될까요?')).list)
    const others = lines.filter((x) => isTime(x) && !/조심/.test(x.topic))
    expect(others.length).toBeGreaterThan(0)
    for (const x of others) expect(x.text).toMatch(/ \/ 물은 때(?:보다 나음|와 비슷함|만 못함) \/ /)
    // No "when" in the question: one time, and it begins within a year and a half.
    let [near, far] = [0, 0]
    for (const c of sheetCases(12, 88)) {
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      const own = { ...LONG, now: c.now, viewerTimeZone: c.viewerTimeZone }
      const good = async (question: string) =>
        linesOf(split(await buildMustTell(c.person, { ...own, question })).list).filter(
          (x) => isTime(x) && !/조심/.test(x.topic)
        )
      const unasked = await good('어떤 일이 저한테 맞을까요?')
      expect(unasked.length).toBeLessThan(2)
      for (const x of unasked) expect(dayCount(day, daysOf(x, day)[0])).toBeLessThan(549)
      near += unasked.length
      far += (await good('이직 언제가 좋아?')).length
      // Something of now: the next months come first, and no good time later than four months away.
      for (const x of await good('지난주에 회사에서 크게 혼났어. 계속 다녀도 될까?'))
        expect(dayCount(day, daysOf(x, day)[0])).toBeLessThan(122)
    }
    expect(near).toBeGreaterThan(5)
    expect(far).toBeGreaterThan(near)
  }, 1_800_000)

  it('the later years have both halves of their row, and the ten-year periods go on to old age', async () => {
    const good = /용신|희신|helpful|합|combine|union|trine|화록|Lu /
    for (const lang of ['ko', 'en'] as const) {
      const tables = textOf(
        await buildRawTables(her, { now, sources: BOTH, lang, long: true, ziwei: true })
      )
      const question = lang === 'ko' ? '제 인생 전체를 봐 주세요.' : 'Tell me about my whole life'
      const note = await ask(question, { lang })
      const rows = yearRows(note)
      expect(rows).toHaveLength(10)
      rows.forEach((row, i) => {
        const year = 2027 + i
        const [head, pillar, plus, minus, house] = row.split(' | ')
        expect(head).toBe(
          lang === 'ko' ? `${year}년 ${year - 1988}세` : `${year}, age ${year - 1988}`
        )
        const own = tables.split('\n').filter((x) => x.startsWith(`${year} `))
        const [saju, ziwei] = [own.find((x) => !/~/.test(x))!, own.find((x) => /~/.test(x))!]
        const [, pair, gods] = saju.split(' | ')
        expect(pillar.replace(/^(?:세운|year) /, '')).toMatch(
          new RegExp(`^${pair.slice(0, 2)}.*${gods}$`)
        )
        expect(plus).toMatch(good)
        // The table says '화록 태음(자녀궁)' and 'Lu Moon (Children)', the row 'Lu Moon in Children Palace'.
        const flat = ziwei.replace(/ ?\(([^()]*)\)/g, ' $1')
        for (const half of [plus, minus]) {
          const change = half
            .match(/\([^()]+\)/g)!
            .map((x) => x.slice(1, -1))
            .find((x) => /^화|^Lu |^Ji /.test(x))!
          expect(flat).toContain(change.replace(/ in | Palace/g, (x) => (x === ' in ' ? ' ' : '')))
        }
        expect(house).toMatch(new RegExp(`${year - 1988}`))
      })
      const lines = linesOf(split(note).list)
      const later = lines.find((x) =>
        /^(?:그 뒤의 10년들|The ten-year periods after)/.test(x.topic)
      )!
      const cycles = [...later.text.matchAll(/(?:대운|cycle ages) (\d+)~(\d+)/g)].map((m) =>
        Number(m[1])
      )
      expect(cycles.length).toBeGreaterThan(2)
      expect(cycles.at(-1)! + 10).toBeGreaterThan(80)
      // The years they are pointed to come after the named times, and are not called two things.
      const years = lines.find((x) => /^(?:그 뒤의 해들|The years after)/.test(x.topic))!
      const named = [...years.text.matchAll(/\d{4}/g)].map((m) => Number(m[0]))
      expect(named.length).toBeGreaterThan(1)
      expect(new Set(named).size).toBe(named.length)
      expect(Math.min(...named)).toBeGreaterThan(2028)
    }
    // Not for a question about one matter without "when does it get better".
    expect(yearRows(await ask('이직 언제가 좋아?'))).toEqual([])
  })

  it('a follow-up about money stays with money and looks past the next three years', async () => {
    const first = '내년 여름에 제 가게를 열어도 될까요? 대출도 받아야 해요.'
    const told = await ask(first)
    const then = await ask('그럼 돈은 언제부터 좀 편해질까요?', { earlier: [first] })
    expect(topics(told)).toContain('돈')
    expect(topics(then)[0]).toBe('돈')
    expect(topics(then).join()).toMatch(/앞으로의 10년들.*그 뒤의 해들/)
    // Nothing about character, which this question is not about.
    expect(topics(then).join()).not.toMatch(
      /타고난 나|속마음|사람 사이|끌어당기는|하루 습관|작은 별/
    )
    expect(yearRows(then)).toHaveLength(10)
    // About money no day is said, only months.
    expect(blocksOf(split(then).above).flatMap((b) => b.usable)).toEqual([])
  })

  it('a follow-up leaves out the facts told before and brings new ones', async () => {
    const first = '올해 말이나 내년에 이직해도 될까요?'
    const [told, then] = [
      await ask(first),
      await ask('그럼 3월에 옮기면 어때요?', { earlier: [first] }),
    ]
    // The month they name comes first, with the three months after it, then the matter they ask about.
    expect(topics(then)[0]).toBe('물은 달(2027년 3월)')
    expect(blocksOf(split(then).above)[0].title).toBe(
      '물은 달과 그다음 석 달, 2027년 3월~2027년 6월'
    )
    expect(topics(then)[1]).toBe('일과 재능')
    // The month, the work and what they are good at in it: nothing else bears on it.
    expect(topics(then).length).toBeGreaterThan(2)
    expect(topics(then).join()).not.toMatch(/(?:^|,)(?:좋은 때|조심할 때)/)
    const facts = (note: string) =>
      linesOf(split(note).list)
        .filter((x) => !/때|달\(/.test(x.topic))
        .flatMap((x) => x.text.split(/ \/ |, (?![^(]*\))/))
        .map((x) => x.replace(/^(?:사주|점성|자미두수) /, ''))
    expect(facts(then).length).toBeGreaterThan(4)
    expect(facts(then).filter((f) => facts(told).includes(f))).toEqual([])
    // A third question goes on from both.
    const third = await ask('돈은 어때요?', { earlier: [first, '그럼 3월에 옮기면 어때요?'] })
    expect(topics(third)[0]).toBe('돈')
    const before = [...facts(told), ...facts(then)]
    expect(facts(third).filter((f) => before.includes(f))).toEqual([])
    const named = (note: string) =>
      linesOf(split(note).list)
        .filter(isTime)
        .map((x) => x.text.split(' / ')[0])
    expect(named(third).filter((x) => named(told).includes(x))).toEqual([])
    // Asking "when" brings times, and none of those told before: they are called further ones.
    const when = await ask('그럼 언제가 제일 좋아요?', { earlier: [first] })
    expect(topics(when).join()).toMatch(/또 다른 좋은 때/)
    expect(topics(when).join()).not.toMatch(/(?:^|,)(?:좋은 때|조심할 때)/)
    const seasons = (note: string) => named(note).map((x) => x.slice(0, 8))
    expect(seasons(when).filter((x) => seasons(told).includes(x))).toEqual([])
    // The answer before looked at other sources: it told nothing of this.
    const fresh = await ask('이직 말이에요', { earlier: [first], fresh: true })
    expect(topics(fresh)).toContain('타고난 나')
  })

  it('has the Zi Wei chart only where the request has its tables', async () => {
    const ziwei = /자미두수|Zi Wei|유월:/
    expect(ziweiOff(her)).toBeNull()
    expect(await ask('내 사주 봐줘')).toMatch(ziwei)
    expect(await ask('내 사주 봐줘', { ziwei: false })).not.toMatch(ziwei)
    for (const sources of [
      { saju: true, astro: false },
      { saju: false, astro: true },
    ])
      expect(await ask('내 사주 봐줘', { sources })).not.toMatch(ziwei)
    const noTime = { ...her, birthTime: '12:00', birthTimeUnknown: true }
    const note = await ask('내 사주 봐줘', {}, noTime)
    expect(note).not.toMatch(ziwei)
    expect(note).not.toMatch(/하우스|상승점|중천점|프로펙션|시주/)
    // Only one of the two has a birth time.
    const two = split(await askTwo('우리 잘 맞아?')).list
    expect(two).toMatch(/자미두수 \{A\} 명궁/)
    expect(two).not.toMatch(/\{B\} (?:명궁|부부궁|지금 대한)/)
  })

  it('without the long form there is nothing of all this', async () => {
    const note = await ask('이직 언제가 좋아?', { long: false })
    expect(note).toBe(await ask('이직 언제가 좋아?', { long: undefined, ziwei: undefined }))
    expect(note.split('\n')[0]).toMatch(/^\[/)
    expect(note).not.toMatch(/자미두수|월운|힘든 각|그때 힘든 점/)
  })

  it('under 18 nothing of love, and nobody who is not a couple is read as one', async () => {
    const teen = born('2011-03-02', '09:10', 'female')
    for (const question of ['언제 결혼할까?', '나 연애 언제 해?'])
      expect(await ask(question, {}, teen)).toBe('')
    const all = await Promise.all(
      ['내 사주 봐줘', '나는 어떤 사람이야?', '시험 붙을까?'].map((q) => ask(q, {}, teen))
    )
    expect(all.every(Boolean)).toBe(true)
    expect(all.join()).not.toMatch(/사랑|연애|배우자|결혼|부부궁|짝을/)
    const friends = await askTwo('우리 왜 자꾸 싸워?', {}, 'friend')
    expect(friends).not.toBe('')
    expect(friends).not.toMatch(/끌리는|함께 사는 집|결혼|부부궁|짝을 대하는/)
  })

  it('adds nothing they did not ask about after they told of violence', async () => {
    const calm = await ask('그 사람은 왜 그럴까요?', { earlier: ['남자친구랑 자꾸 싸워요'] })
    const hurt = await ask('그 사람은 왜 그럴까요?', { earlier: ['남자친구가 자꾸 때려요'] })
    expect(hurt.length).toBeLessThanOrEqual(calm.length)
    expect(hurt).not.toMatch(/좋은 때|그나마/)
  })

  it('says the same in both languages, and the same every time', async () => {
    for (const [ko, en] of [
      ['내 사주 봐줘', 'Read my chart'],
      ['이직 언제가 좋아?', 'When should I change jobs?'],
    ]) {
      const [a, b] = [await ask(ko), await ask(en, { lang: 'en' })]
      expect(await ask(ko)).toBe(a)
      expect(b).not.toMatch(/[가-힣]/)
      const shape = (note: string) => [
        linesOf(split(note).list).map((x) => isTime(x) && seasonDays(x, today)),
        blocksOf(split(note).above).map((x) => x.rows.map((r) => r.items.length)),
      ]
      expect(shape(b)).toEqual(shape(a))
    }
  })
})
