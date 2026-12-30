/**
 * The edges of a long answer's list, read back from its text: years after the last year of the Zi Wei tables,
 * a time that has to end by a certain day, a year further away than the days are counted for, people without a
 * birth time and people who read with saju only. Nobody loses the whole list, a good time says which month
 * inside it is hard, and what the code cannot work out has its reason.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const { sheetCases, describeCase } = await import('./lib/sheetPeople')
const { coupleCases, coupleInput, describeCouple } = await import('./lib/couplePeople')
const { linesOf, seasonDays } = await import('./lib/tellRef')
const { buildMustTell } = await import('@/lib/destiny/mustTell')
const { buildCoupleMustTell } = await import('@/lib/compatibility/coupleMustTell')
const { buildRawTables } = await import('@/lib/destiny/rawTables/person')
type SheetPerson = import('@/lib/destiny/sheetRows').SheetPerson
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
const today = '2026-12-25'
const LONG = {
  now: new Date(`${today}T10:00:00Z`),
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
const askTwo = (question: string, opts: SoloOptions = {}, relation = 'lover', input = pair) =>
  buildCoupleMustTell({ ...input, relation }, { ...LONG, question, ...opts })
const lines = (note: string) =>
  note ? linesOf(note.slice(Math.max(0, note.search(/\[(?:이 질문에|Facts for)/)))) : []
const topics = (note: string) => lines(note).map((x) => x.topic)
const langOf = (question: string) => (/[가-힣]/.test(question) ? 'ko' : 'en')
const NAMED =
  /^(?:(?:또 다른 )?좋은 때|그나마 나은 때|(?:Another )?good time|Least difficult time)/i
const ASKED = /^(?:물은 때|The time they ask about)$/
const INNER = /(?:그 안에서 힘든 때|hard inside it): ([^/]+)/
const dayIn = (timeZone: string, at: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone }).format(at)

describeRealEphemeris('the edges of a long answer', () => {
  it('a year after the last lunar year of the tables does not take the list away', async () => {
    const empty: string[] = []
    for (let year = 2027; year <= 2085; year += year < 2047 || year > 2053 ? 6 : 1) {
      for (const question of [`${year}년에는 어때요?`, `Should I retire in ${year}?`]) {
        const note = await ask(question, { lang: langOf(question) })
        // A year the days are not counted for stands there by its name, with nothing beside the question.
        const named = year < 2030 || topics(note).some((topic) => topic.includes(`${year}`))
        if (!named || lines(note).length < 2) empty.push(question)
        // Nor the lists after it.
        const next = await ask('돈은요?', { earlier: [question] })
        if (lines(next).length < 4) empty.push(`${question} → 돈은요?`)
      }
      const two = await askTwo(`${year}년에 저희 어때요?`)
      if (lines(two).length < 10) empty.push(`${year}, two people`)
    }
    expect(empty).toEqual([])
  }, 1_800_000)

  it('names the year they ask about, also when it is later than the days are counted for', async () => {
    const all = lines(await ask('2031년에 이직해도 될까요?'))
    expect(all[0].topic).toBe('2031년')
    expect(all[0].text).toMatch(/세운 2031 辛亥/)
    const two = lines(await askTwo('what about 2031 for us', { lang: 'en' }))
    expect(two[0].topic).toBe('The year 2031')
    for (const who of ['{A}', '{B}']) expect(two[0].text).toContain(`${who} year 2031 辛亥`)
    // Once in a talk, not for a year whose days are counted, and not beside a question about children.
    const earlier = ['2031년에 저희 어때요?']
    expect(topics(await askTwo('돈은요?', { earlier }))).not.toContain('2031년')
    expect(topics(await askTwo('2028년에 저희 어때요?'))).not.toContain('2028년')
    expect(topics(await askTwo('2031년에 아이가 생길까요?'))).not.toContain('2031년')
  })

  it('a time that has to end by a day ends by that day', async () => {
    const late: string[] = []
    const limits: Array<[string, string]> = [
      ['앞으로 6개월 안에 이직할 수 있을까요?', '2027-06-30'],
      ['내년 상반기에 이사하는 게 좋을까요?', '2027-06-30'],
      ['추석 전에 이사할까요?', '2027-09-30'],
      ['3년 안에 집 살 수 있나요?', '2030-02-28'],
      ['can i find a job within 6 months', '2027-06-30'],
      ['will i find love before i turn 44', '2029-02-28'],
    ]
    for (const [question, last] of limits)
      for (const c of sheetCases(8, 621)) {
        const person = { ...c.person, birthDate: `1985${c.person.birthDate.slice(4)}` }
        const note = await ask(question, { lang: langOf(question) }, person)
        const named = lines(note).filter((x) => NAMED.test(x.topic) || ASKED.test(x.topic))
        if (!named.length) late.push(`${question}: no time`)
        for (const line of named) {
          const [, through] = seasonDays(line, today)
          if (through > last) late.push(`${question} | ${line.topic}: ${through}`)
        }
      }
    expect(late).toEqual([])
  }, 1_800_000)

  it('a good time says which month inside it is hard when no days can be picked in it', async () => {
    const silent: string[] = []
    const seen = { told: 0, none: 0 }
    const CLASH =
      /(?:^|, )(?:\S+·)?(?:일|월|day|month)(?:·\S+)? \S+ [^,]*(?:천간충|지지충|충|형|clash|punishment)/
    for (const [i, c] of sheetCases(36, 622).entries()) {
      const only = i % 2 === 0
      const person = only ? c.person : { ...c.person, birthTimeUnknown: true }
      const lang = i % 4 < 2 ? 'ko' : 'en'
      const at = {
        ...LONG,
        now: c.now,
        viewerTimeZone: c.viewerTimeZone,
        lang,
        sources: { saju: true, astro: !only },
      } as const
      const day = dayIn(c.viewerTimeZone, c.now)
      const question = lang === 'ko' ? '이직은 언제가 좋아요?' : 'When should I change jobs?'
      const note = await buildMustTell(person, { ...at, question })
      const months = (await buildRawTables(person, at)).today
        .split(/\n\n+/)
        .find((b) => /^\[(?:월운|MONTHS)/.test(b))!
        .split('\n')
        .filter((x) => /^\d{4}-/.test(x) && CLASH.test(x.split(' | ').pop()!))
        .map((x) => [x.slice(0, 10), x.slice(11, 21)])
      for (const line of lines(note).filter((x) => NAMED.test(x.topic))) {
        expect(line.text).not.toMatch(/쓸 수 있는 동안|usable spans/)
        const [from, through] = seasonDays(line, day)
        const hard = months.filter(([a, b]) => {
          const [first, last] = [a > from ? a : from, b < through ? b : through]
          return (Date.parse(last) - Date.parse(first)) / 86_400_000 >= 14
        })
        const said = INNER.exec(line.text)?.[1]
        if (hard.length && !said) silent.push(`${describeCase(c)} | ${line.topic}`)
        if (hard.length) seen.told++
        else seen.none++
      }
    }
    expect(silent).toEqual([])
    expect(seen.told).toBeGreaterThan(10)
  }, 1_800_000)

  it('asked for the hard time it names that time first, also when it was named before', async () => {
    const care = /^(?:조심할 때|Time to be careful)$/
    const when = '언제 이직할까요?'
    const before = lines(await ask(when)).find((x) => care.test(x.topic))!
    for (const earlier of [[], [when]]) {
      const all = lines(await ask('제일 조심할 때는 언제예요?', { earlier }))
      const times = all.filter((x) => NAMED.test(x.topic) || /조심할 때/.test(x.topic))
      expect(times[0].topic).toBe('조심할 때')
    }
    const again = lines(await ask('이직하기 제일 안 좋은 때는요?', { earlier: [when] }))
    expect(again.find((x) => care.test(x.topic))?.text).toBe(before.text)
    const two = lines(await askTwo('what is the worst time for us to get married', { lang: 'en' }))
    expect(two.find((x) => NAMED.test(x.topic) || care.test(x.topic))?.topic).toMatch(care)
  })

  it('without a birth time it says why no weeks to sign are named', async () => {
    const bare = { ...owner, birthTimeUnknown: true }
    const why = /태어난 시간을 몰라서 고르지 않음|not picked, because the birth time is not known/
    expect(await ask('가게는 언제 여는 게 좋아요?', {}, bare)).toMatch(why)
    expect(await ask('When should I change jobs?', { lang: 'en' }, bare)).toMatch(why)
    expect(await ask('언제 결혼해요?', {}, bare)).not.toMatch(why)
    expect(await ask('가게는 언제 여는 게 좋아요?')).not.toMatch(why)
    const input = { a: { ...pair.a, birthTimeUnknown: true }, b: pair.b }
    expect(await askTwo('저희 언제 같이 살까요?', {}, 'lover', input)).toMatch(why)
  })

  it('no time without a reason, no meaning said twice for the same days, no empty brackets', async () => {
    const wrong: string[] = []
    const seen = { least: 0 }
    const check = (note: string, name: string) => {
      if (/\(\)|\( |undefined|NaN/.test(note)) wrong.push(`${name}: empty brackets`)
      for (const line of lines(note).filter((x) => NAMED.test(x.topic))) {
        const facts = line.text
          .split(' / ')
          .slice(1)
          .filter((x) => !/^(?:물은 때|(?:not as good|about as good|better) )/.test(x))
        if (/^(?:그나마|Least)/.test(line.topic)) seen.least++
        const first = facts[0] ?? ''
        if (!first || /^(?:그때 힘든|hard then|그 안|hard inside|그 앞|weeks|준비)/.test(first))
          wrong.push(`${name} | ${line.topic}: no reason`)
      }
      // 'work clashes (month 癸 clash), work clashes (month 丑 clash)' on the same days is one thing.
      for (const row of note.split(/\n| \/ | \| | \/\/ /)) {
        const parts = row
          .replace(/^[^:]+: /, '')
          .split(/, (?=\d{4}-|[^()]*\([^()]*\)(?:, |$))/)
          .map((x) => x.replace(/ ?\([^()]*\)$/, ''))
          .filter((x) => /^\d{4}-\d\d-\d\d~/.test(x))
        const twice = parts.find((x, i) => parts.indexOf(x) !== i)
        if (twice) wrong.push(`${name}: twice ${twice}`)
      }
    }
    for (const [i, c] of sheetCases(30, 623).entries()) {
      const sources = [
        { saju: true, astro: true },
        { saju: true, astro: false },
        { saju: false, astro: true },
      ][i % 3]
      const lang = i % 2 ? 'ko' : 'en'
      for (const question of lang === 'ko'
        ? ['이직은 언제가 좋아요?', '제 삶은 언제부터 편해질까요?']
        : ['When should I move?', 'When does life get easier?'])
        check(
          await buildMustTell(c.person, {
            ...LONG,
            now: c.now,
            viewerTimeZone: c.viewerTimeZone,
            lang,
            sources,
            question,
          }),
          `${describeCase(c)} | ${question}`
        )
    }
    for (const c of coupleCases(10, 624))
      check(
        await buildCoupleMustTell(
          { ...coupleInput(c), relation: 'lover' },
          {
            ...LONG,
            now: c.now,
            viewerTimeZone: c.viewerTimeZone,
            question: '저희 언제 같이 살까요?',
          }
        ),
        describeCouple(c)
      )
    expect(wrong).toEqual([])
    expect(seen.least).toBeGreaterThan(3)
  }, 1_800_000)
})
