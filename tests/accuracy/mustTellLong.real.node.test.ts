/**
 * The must-tell list of the long form (src/lib/destiny/mustTell/long.ts and longTimes.ts), read back from
 * its text: every month and every exact contact of a named season is there and stands in the tables of the
 * same request, a season called good is good in its months as well, and a follow-up brings only new things.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const { sheetCases, describeCase } = await import('./lib/sheetPeople')
const { coupleCases, coupleInput, describeCouple } = await import('./lib/couplePeople')
const { isTime, linesOf, seasonOf } = await import('./lib/tellRef')
const { buildMustTell } = await import('@/lib/destiny/mustTell')
const { buildCoupleMustTell } = await import('@/lib/compatibility/coupleMustTell')
const { buildRawTables } = await import('@/lib/destiny/rawTables/person')
const { buildCoupleRawTables } = await import('@/lib/compatibility/coupleRawTables')
const { ziweiOff } = await import('@/lib/destiny/rawTables/ziwei')
type SheetPerson = import('@/lib/destiny/sheetRows').SheetPerson
type RawTables = import('@/lib/destiny/rawTables/person').RawTables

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

/** First and last day of a named season, the first not before today. */
function daysOf(line: { topic: string; text: string }, day: string): [string, string] {
  const [from, to] = seasonOf(line, day)
  const [y, m] = to.split('-').map(Number)
  const first = `${from}-01`
  return [first < day ? day : first, new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)]
}
const dayCount = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1

describeRealEphemeris('the must-tell list of the long form', () => {
  /** What is wrong with the seasons of one note, against the tables of the same request. */
  function wrongIn(note: string, tables: string, day: string, people: string[]): string[] {
    const { above, list } = split(note)
    const blocks = blocksOf(above)
    const seasons = linesOf(list).filter((x) => isTime(x) || /^(?:그나마|Least)/.test(x.topic))
    const wrong: string[] = []
    if (blocks.length !== seasons.length) wrong.push(`${blocks.length} blocks`)
    seasons.forEach((line, i) => {
      const block = blocks[i]
      if (!block?.title.startsWith(`${line.topic}, `)) return wrong.push(`no block: ${line.topic}`)
      const [from, to] = daysOf(line, day)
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
        const count = (label: RegExp) =>
          new Set(rows.filter((r) => label.test(r.label)).flatMap((r) => r.items.map(words))).size
        hard += count(/^(?:힘든|hard)/)
        soft += count(/^(?:도움|helpful)/)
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
          const inside = dayCount(first > from ? first : from, last < to ? last : to)
          if (inside < 10) continue
          const relations = row.split(' | ').pop()!
          const clash = /(?:^|, )(?:\S+·)?(?:일|day)(?:·\S+)? \S+ [^,]*(?:충|형|clash|punishment)/
          const id = first.slice(0, 7)
          months.set(id, !!months.get(id) || clash.test(relations))
        }
        if (saju.length && (saju[0].slice(0, 10) > from || next < to)) wrong.push('months missing')
      }
      if (!/^(?:좋은|Good)/.test(line.topic)) return
      const bad = [...months.values()].filter(Boolean).length
      if (months.size && bad * 2 >= months.size) wrong.push(`${line.text}: ${bad} clashing months`)
      if (hard > soft) wrong.push(`${line.text}: ${hard} hard, ${soft} helpful`)
    })
    return wrong
  }

  it('names every month and contact of a time, and calls no season good that is not', async () => {
    const wrong: string[] = []
    let [seasons, least] = [0, 0]
    const questions = {
      ko: ['내 사주 봐줘', '이직 언제가 좋아?', '언제 결혼해?', '돈 많이 벌까?'],
      en: [
        'Read my chart',
        'When should I change jobs?',
        'When will I marry?',
        'Will I have money?',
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
        wrong.push(...wrongIn(note, tables, day, ['']).map((x) => `${describeCase(c)} | ${x}`))
      }
    }
    expect(wrong).toEqual([])
    expect(seasons).toBeGreaterThan(150)
    expect(least).toBeGreaterThan(0)
  }, 240_000)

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
      for (const question of ['우리 언제 결혼하면 좋아?', '우리 왜 자꾸 싸워?']) {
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
      const hard = contacts.filter(
        (c) => /사각|대립/.test(c) || (/ 합 /.test(c) && /토성|명왕성/.test(c.split(' ')[1]))
      )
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
    // A third question goes on from both, and asking "when" brings the times back.
    const third = await ask('돈은 어때요?', { earlier: [first, '그럼 3월에 옮기면 어때요?'] })
    const before = [...topics(told), ...topics(then)]
    expect(topics(third).filter((t) => !/때/.test(t) && before.includes(t))).toEqual([])
    const named = (note: string) =>
      linesOf(split(note).list)
        .filter(isTime)
        .map((x) => x.text.split(' / ')[0])
    expect(named(third).filter((x) => named(told).includes(x))).toEqual([])
    const when = await ask('그럼 언제가 제일 좋아요?', { earlier: [first] })
    expect(topics(when).join()).toMatch(/좋은 때/)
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
        linesOf(split(note).list).map((x) => isTime(x) && seasonOf(x, today)),
        blocksOf(split(note).above).map((x) => x.rows.map((r) => r.items.length)),
      ]
      expect(shape(b)).toEqual(shape(a))
    }
  })
})
