/**
 * The must-tell list of the long form (src/lib/destiny/mustTell/long.ts and longTimes.ts), read back from
 * its text: every month and every exact contact of a named season is there and stands in the tables of the
 * same request, a time called good is good in its months as well, the time they ask about comes first, and a
 * follow-up brings only new things.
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
  const at = note.search(/\[(?:빠지면|Must not)/)
  return { above: note.slice(0, at).trim(), list: note.slice(at) }
}
const topics = (note: string) => linesOf(split(note).list).map((x) => x.topic)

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
const isSoft = (c: string) =>
  /삼각|육분|trine|sextile/.test(c) || (isJoined(c) && /목성|Jupiter/.test(planetOf(c)))
interface Block {
  title: string
  rows: Array<{ who: string; label: string; items: string[] }>
}
const LABELS =
  /^(\{[AB]\} )?(월운|유월|도움 되는 각|힘든 각|그 밖의 각|saju months|Zi Wei months|helpful contacts|hard contacts|other contacts): (.+)$/
/** The blocks above the list, one for every named time. */
function blocksOf(above: string): Block[] {
  const out: Block[] = []
  for (const line of above.split('\n').slice(1)) {
    const m = LABELS.exec(line)
    if (m)
      out[out.length - 1].rows.push({
        who: (m[1] ?? '').trim(),
        label: m[2],
        items: m[3].split(' // '),
      })
    else out.push({ title: line, rows: [] })
  }
  return out
}
const isContacts = (label: string) => /각$|contacts$/.test(label)
const isSaju = (label: string) => /월운|saju/.test(label)

const dayCount = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1
/** First and last day of a named time, the first not before today. */
function daysOf(line: TellLine, day: string): [string, string] {
  // '물은 때: 2027년 여름(6월~8월), 6월 6일부터 좋은 때' — the days are before the verdict.
  const text = isAsked(line) ? line.text.replace(VERDICT, '') : line.text
  const [from, to] = seasonDays({ ...line, text }, day)
  return [from < day ? day : from, to]
}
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
  /** What is wrong with the seasons of one note, against the tables of the same request. */
  function wrongIn(note: string, tables: string, day: string, people: string[]): string[] {
    const { above, list } = split(note)
    const blocks = blocksOf(above)
    const seasons = linesOf(list).filter(
      (x) => isTime(x) || isAsked(x) || /^(?:그나마|Least)/.test(x.topic)
    )
    const wrong: string[] = []
    if (blocks.length !== seasons.length) wrong.push(`${blocks.length} blocks`)
    // Nothing is said to be missing: a side without a fact is not in the line.
    if (/(?:^|[/:,]) *(?:없음|none)? *(?:\/|$)/m.test(list)) wrong.push('an empty fact')
    seasons.forEach((line, i) => {
      const block = blocks[i]
      if (!block?.title.startsWith(`${line.topic}, `)) return wrong.push(`no block: ${line.topic}`)
      const [from, to] = daysOf(line, day)
      const called = goodPart(line, day)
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
        if ([...a].sort().join() !== [...b].sort().join())
          wrong.push(`${line.topic} ${who}: ${a.join()} <> ${b.join()}`)
        const [start, end] = called ?? [from, to]
        const near = want.filter((c) => c >= start && c.slice(0, 10) <= end)
        hard += new Set(near.filter(isHard).map(words)).size
        soft += new Set(near.filter(isSoft).map(words)).size
        // Month rows: no gap, and the rows the tables have are the same rows.
        const saju = rows.filter((r) => isSaju(r.label)).flatMap((r) => r.items)
        const own =
          tables
            .split(/\n\n+/)
            .find((b) => new RegExp(`^\\[${who ? `${who}: ` : ''}(?:월운|MONTHS)\\]`).test(b)) ?? ''
        let next = ''
        for (const row of saju) {
          const [first, last] = row.slice(0, 21).split('~')
          if (next && dayCount(next, first) !== 2) wrong.push(`gap before ${row}`)
          next = last
          const same = own.split('\n').find((x) => x.startsWith(`${first}~`))
          if (same && same !== row) wrong.push(`row ${row} <> ${same}`)
          const inside = dayCount(first > start ? first : start, last < end ? last : end)
          if (inside < 1) continue
          const relations = row.split(' | ').pop()!
          const clash = /(?:^|, )(?:\S+·)?(?:일|day)(?:·\S+)? \S+ [^,]*(?:충|형|clash|punishment)/
          // A good time does not begin or end in a month that clashes with their day.
          const edge = (first <= start && start <= last) || (first <= end && end <= last)
          if (called && edge && clash.test(relations)) wrong.push(`${line.text}: edge ${row}`)
          if (inside < 10) continue
          const id = first.slice(0, 7)
          months.set(id, !!months.get(id) || clash.test(relations))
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
        wrong.push(...wrongIn(note, tables, day, ['']).map((x) => `${describeCase(c)} | ${x}`))
      }
    }
    expect(wrong).toEqual([])
    expect(seasons).toBeGreaterThan(150)
    expect(least).toBeGreaterThan(0)
    expect(asked).toBeGreaterThan(5)
    expect(cut).toBeGreaterThan(10)
  }, 240_000)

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
    const lines = linesOf(
      split(await ask('지난주에 전 남자친구한테 연락이 왔어요. 답할까요?')).list
    )
    expect(lines[0].topic).toBe('지금부터 두세 달')
    expect(daysOf(lines[0], today)).toEqual([today, '2027-02-28'])
    const two = linesOf(split(await askTwo('어제 크게 싸웠어. 어떻게 하지?')).list)
    expect(two[0].topic).toBe('지금부터 두세 달')
    for (const question of ['작년에 왜 그렇게 힘들었을까요?', '제 인생 전체를 봐 주세요.'])
      expect(topics(await ask(question)).join()).not.toMatch(/지금부터/)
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
          ...wrongIn(note, tables, day, ['{A}', '{B}']).map((x) => `${describeCouple(c)} | ${x}`)
        )
      }
    }
    expect(wrong).toEqual([])
    expect(seasons).toBeGreaterThan(30)
  }, 240_000)

  it('the days it offers have no hard contact near them', async () => {
    let days = 0
    for (const question of ['이직 언제가 좋아?', '언제 결혼해?', '내 사주 봐줘']) {
      const note = await ask(question)
      const contacts = tableContacts(
        textOf(await buildRawTables(her, { now, sources: BOTH, lang: 'ko' })),
        ''
      )
      const hard = contacts.filter(isHard)
      for (const line of linesOf(split(note).list)) {
        const said = /힘든 각이 없는 날: (.+)$/.exec(line.text)?.[1] ?? ''
        for (const [ymd] of said.matchAll(/\d{4}-\d\d-\d\d/g)) {
          days++
          const near = hard.filter((c) => Math.abs(dayCount(ymd, c.slice(0, 10)) - 1) <= 10)
          expect(near, `${ymd} ${question}`).toEqual([])
        }
      }
    }
    expect(days).toBeGreaterThan(0)
  })

  it('a follow-up leaves out what was told and brings facts for the new question', async () => {
    const first = '올해 말이나 내년에 이직해도 될까요?'
    const [told, then] = [
      await ask(first),
      await ask('그럼 3월에 옮기면 어때요?', { earlier: [first] }),
    ]
    // The month they name comes first, with the three months after it.
    expect(topics(then)[0]).toBe('물은 달(2027년 3월)')
    expect(blocksOf(split(then).above).map((b) => b.title)).toEqual([
      '물은 달과 그다음 석 달, 2027년 3월~2027년 6월',
    ])
    expect(topics(then).length).toBeGreaterThan(3)
    expect(topics(then).filter((t) => topics(told).includes(t))).toEqual([])
    expect(topics(then).join()).not.toMatch(/좋은 때|조심할 때/)
    const facts = (note: string) =>
      linesOf(split(note).list)
        .slice(note === then ? 1 : 0)
        .flatMap((x) => x.text.split(/ \/ |, (?![^(]*\))/))
        .map((x) => x.replace(/^(?:사주|점성|자미두수) /, ''))
    expect(facts(then).filter((f) => facts(told).includes(f))).toEqual([])
    // A third question goes on from both.
    const third = await ask('돈은 어때요?', { earlier: [first, '그럼 3월에 옮기면 어때요?'] })
    const before = [...topics(told), ...topics(then)]
    expect(topics(third).filter((t) => !/때/.test(t) && before.includes(t))).toEqual([])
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
