/**
 * The must-tell list (src/lib/destiny/mustTell, src/lib/compatibility/coupleMustTell.ts): the seasons are
 * counted as the rules say, every fact of every list stands in the printed tables of the same request
 * (lib/tellRef.ts reads it back), and nothing is said that the birth data, the age or the mode do not allow.
 *
 * @vitest-environment node
 */
import { beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const { sheetCases, describeCase } = await import('./lib/sheetPeople')
const { coupleCases, coupleInput, describeCouple } = await import('./lib/couplePeople')
const { isTime, linesOf, notInTables, seasonOf } = await import('./lib/tellRef')
const { buildMustTell } = await import('@/lib/destiny/mustTell')
const { loadTellPerson } = await import('@/lib/destiny/mustTell/facts')
const { countSeasons, pickSeasons } = await import('@/lib/destiny/mustTell/times')
const { buildCoupleMustTell } = await import('@/lib/compatibility/coupleMustTell')
const { buildRawTables } = await import('@/lib/destiny/rawTables/person')
const { buildCoupleRawTables } = await import('@/lib/compatibility/coupleRawTables')
const { mayBeACouple } = await import('@/lib/compatibility/counselor/relationConfig')
type SheetPerson = import('@/lib/destiny/sheetRows').SheetPerson
type SheetLang = import('@/lib/destiny/sheetWords').SheetLang
type RawTables = import('@/lib/destiny/rawTables/person').RawTables

const LANGS = ['ko', 'en'] as const
const BOTH = { saju: true, astro: true }
const textOf = (t: RawTables) => `${t.birth}\n\n${t.today}`
const dayIn = (now: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone }).format(now)
const topics = (list: string) => (list ? linesOf(list).map((x) => x.topic) : [])
const facts = (list: string) =>
  linesOf(list)
    .filter((x) => !isTime(x))
    .flatMap((x) => x.text.split(' / ').flatMap((half) => half.replace(/^\S+ /, '').split(', ')))

const born = (
  birthDate: string,
  birthTime: string | null,
  sex: 'female' | 'male',
  latitude: number,
  longitude: number
): SheetPerson => ({
  birthDate,
  birthTime: birthTime ?? '12:00',
  birthTimeUnknown: !birthTime,
  birthCityUnknown: false,
  sex,
  timeZone: 'Asia/Seoul',
  latitude,
  longitude,
})
// Four made-up people whose seasons were counted by hand from the same rules.
const now = new Date('2026-12-26T03:00:00Z')
const her = born('1988-08-21', '07:30', 'female', 36.99472, 127.08889)
const him = born('1979-07-06', '22:05', 'male', 36.11, 128.34)
const pair = {
  a: born('1998-06-17', '20:45', 'female', 35.19278, 128.08472),
  b: born('1995-09-05', null, 'male', 36.8065, 127.1522),
  relation: 'lover',
}
const teen = born('2011-03-02', '09:10', 'female', 37.57, 126.98)
const ask = (
  person: SheetPerson,
  question: string,
  opts: Partial<Parameters<typeof buildMustTell>[1]> = {}
) => buildMustTell(person, { now, sources: BOTH, lang: 'ko', earlier: [], question, ...opts })
const askTwo = (question: string, opts: Partial<Parameters<typeof buildCoupleMustTell>[1]> = {}) =>
  buildCoupleMustTell(pair, { now, sources: BOTH, lang: 'ko', earlier: [], question, ...opts })

/** The same questions in both languages, every kind of list. */
const QUESTIONS: Record<SheetLang, string[]> = {
  ko: [
    '내 사주 봐줘',
    '나는 어떤 사람이야?',
    '언제 결혼해?',
    '언제 연애해?',
    '돈 많이 벌까?',
    '이직 언제가 좋아?',
    '시험 붙을까?',
    '잠이 안 와',
    '이사 언제 가면 좋아?',
    '엄마랑 사이가 안 좋아',
    '내년 어때?',
    '2028년에 이직해도 돼?',
  ],
  en: [
    'Read my chart',
    'Who am I?',
    'When will I marry?',
    'When will I find love?',
    'Will I have money?',
    'When should I change jobs?',
    'Will I pass my exam?',
    'How do I sleep better?',
    'When should I move to a new city?',
    'How do I get along with my mom?',
    'What will next year be like?',
    'Should I quit my job in 2028?',
  ],
}
const PAIR_QUESTIONS: Record<SheetLang, string[]> = {
  ko: ['우리 잘 맞아?', '우리 언제 결혼하면 좋아?'],
  en: ['Are we compatible?', 'When should we marry?'],
}

describeRealEphemeris('the must-tell list', () => {
  it('counts the coming seasons as the rules say', async () => {
    const own = { now, sources: BOTH }
    const [w2, w6] = [await loadTellPerson(her, own), await loadTellPerson(him, own)]
    const a = await loadTellPerson(pair.a, { ...own, name: '{A}' })
    const b = await loadTellPerson(pair.b, { ...own, name: '{B}' })
    const counted = [
      countSeasons([w2], 'general'),
      countSeasons([w6], 'general'),
      countSeasons([a, b], 'wedding'),
    ]
    expect(
      counted[0].map((s, i) =>
        [
          `${s.year}-${s.month}`,
          ...counted.map((xs) => `${xs[i].plus.length}-${xs[i].minus.length}`),
        ].join(' ')
      )
    ).toEqual([
      '2026-12 4-1 3-0 6-3',
      '2027-3 4-0 1-3 4-2',
      '2027-6 6-2 3-4 6-3',
      '2027-9 5-0 3-3 9-2',
      '2027-12 4-0 1-2 4-4',
      '2028-3 5-0 3-1 6-3',
      '2028-6 5-0 2-2 5-5',
      '2028-9 3-1 2-2 5-4',
      '2028-12 4-0 2-1 6-3',
      '2029-3 4-0 3-2 9-2',
      '2029-6 3-0 2-2 5-3',
      '2029-9 6-0 4-4 7-3',
    ])
    const picked = (
      [
        [[w2], 'general'],
        [[w6], 'general'],
        [[a, b], 'wedding'],
      ] as const
    ).map(([people, topic]) => {
      const { good, care } = pickSeasons(people, topic)
      return [...good, ...care].map((s) => `${s.year}-${s.month}`)
    })
    expect(picked).toEqual([
      ['2029-9', '2027-9', '2028-9'],
      ['2026-12', '2028-3', '2027-3'],
      ['2027-9', '2029-3', '2027-12'],
    ])
  })

  it('every fact stands in the tables of the same request', async () => {
    const lost: string[] = []
    let [lists, foreign, checked] = [0, 0, 0]
    let before: { list: string; today: string } | null = null
    for (const [i, c] of sheetCases(40, 20290).entries())
      for (const lang of LANGS) {
        const { person, viewerTimeZone } = c
        const own = { now: c.now, viewerTimeZone, sources: BOTH, lang }
        const tables = textOf(await buildRawTables(person, own))
        const today = dayIn(c.now, viewerTimeZone)
        for (const step of [0, 4, 8]) {
          const question = QUESTIONS[lang][(i + step + (lang === 'en' ? 2 : 0)) % 12]
          const list = await buildMustTell(person, { ...own, question, earlier: [] })
          if (!list) continue
          lists++
          lost.push(
            ...notInTables(list, tables, today).map(
              (x) => `${describeCase(c)} | ${lang} ${question} | ${x}`
            )
          )
          // The reader is strict: the list of one person does not stand in the tables of the next.
          if (before) {
            checked++
            if (notInTables(before.list, tables, before.today).length) foreign++
          }
          before = { list, today }
        }
      }
    expect(lost).toEqual([])
    expect(lists).toBeGreaterThan(200)
    expect(foreign / checked).toBeGreaterThan(0.3)
  }, 240_000)

  it('every fact about two people stands in the tables of both', async () => {
    const lost: string[] = []
    let lists = 0
    for (const c of coupleCases(22, 777))
      for (const lang of LANGS) {
        const input = coupleInput(c)
        const own = { now: c.now, viewerTimeZone: c.viewerTimeZone, sources: BOTH, lang }
        const tables = textOf(await buildCoupleRawTables(input, own))
        for (const question of PAIR_QUESTIONS[lang]) {
          const list = await buildCoupleMustTell(input, { ...own, question, earlier: [] })
          if (!list) continue
          lists++
          lost.push(
            ...notInTables(list, tables, dayIn(c.now, c.viewerTimeZone)).map(
              (x) => `${describeCouple(c)} | ${lang} ${question} | ${x}`
            )
          )
          if (!mayBeACouple(input.relation)) {
            expect(topics(list).join()).not.toMatch(
              /끌리는|함께 사는|결혼|좋은 때|조심할 때|draws|Home and money|marriage|Good time|careful/
            )
          }
        }
      }
    expect(lost).toEqual([])
    expect(lists).toBeGreaterThan(40)
  }, 240_000)
  it('says the same in both languages, and the same every time', async () => {
    for (const [i, question] of QUESTIONS.ko.entries()) {
      const ko = await ask(her, question)
      const en = await ask(her, QUESTIONS.en[i], { lang: 'en' })
      expect(ko, question).not.toBe('')
      expect(await ask(her, question)).toBe(ko)
      const shape = (list: string) =>
        linesOf(list).map((x) => [
          isTime(x) && seasonOf(x, '2026-12-26'),
          x.text.split(/, | \/ /).length,
        ])
      expect(shape(en), question).toEqual(shape(ko))
      expect(en).not.toMatch(/[가-힣]/)
    }
    for (const [i, question] of PAIR_QUESTIONS.ko.entries()) {
      const [ko, en] = [await askTwo(question), await askTwo(PAIR_QUESTIONS.en[i], { lang: 'en' })]
      expect(topics(en)).toHaveLength(topics(ko).length)
      expect(en).not.toMatch(/[가-힣]/)
    }
  })

  it('a year in the question leaves only its own seasons', async () => {
    const spans = async (question: string) =>
      linesOf(await ask(her, question))
        .filter(isTime)
        .map((x) => seasonOf(x, '2026-12-26')[0].slice(0, 4))
    expect(new Set(await spans('2028년에 이직해도 돼?'))).toEqual(new Set(['2028']))
    expect(new Set(await spans('내년 운세 어때?'))).toEqual(new Set(['2027']))
    expect(await spans('2045년에 이직해도 돼?')).toEqual([])
  })

  it('a mode of one system has only its half', async () => {
    for (const question of ['내 사주 봐줘', '언제 결혼해?', '돈 많이 벌까?']) {
      const saju = await ask(her, question, { sources: { saju: true, astro: false } })
      const sky = await ask(her, question, { sources: { saju: false, astro: true } })
      expect(linesOf(saju).length).toBeGreaterThan(2)
      expect(linesOf(sky).length).toBeGreaterThan(2)
      expect(saju.split('\n').slice(1).join()).not.toMatch(/점성|\S자리|하우스|트랜짓|회귀|성-/)
      expect(sky.split('\n').slice(1).join()).not.toMatch(/사주 |[一-鿿]|용신|대운|세운/)
    }
    const sky = await askTwo('우리 잘 맞아?', { sources: { saju: false, astro: true } })
    expect(sky.split('\n').slice(1).join()).not.toMatch(/사주 |[一-鿿]|용신|오행/)
  })

  it('under 18 nothing of love, partner or wedding', async () => {
    for (const question of ['언제 결혼할까?', '나 연애 언제 해?', '우리 잘 맞아?'])
      expect(await ask(teen, question), question).toBe('')
    for (const question of ['When will I marry?', 'Does my crush like me?'])
      expect(await ask(teen, question, { lang: 'en' }), question).toBe('')
    const all = [
      ...(await Promise.all(QUESTIONS.ko.map((q) => ask(teen, q)))),
      ...(await Promise.all(QUESTIONS.en.map((q) => ask(teen, q, { lang: 'en' })))),
    ]
    expect(all.filter(Boolean).length).toBeGreaterThan(14)
    expect(all.join()).not.toMatch(/사랑|연애|배우자|결혼|짝을|Love|love|partner|arriage/)
    const young = { ...pair, b: teen }
    for (const question of PAIR_QUESTIONS.ko)
      expect(
        await buildCoupleMustTell(young, { now, sources: BOTH, lang: 'ko', earlier: [], question })
      ).toBe('')
  })

  it('without a birth time nothing that needs it', async () => {
    const noTime = { ...her, birthTime: '12:00', birthTimeUnknown: true }
    const all = (await Promise.all(QUESTIONS.ko.map((q) => ask(noTime, q)))).join('\n')
    expect(all).not.toMatch(/하우스|상승점|중천점|프로펙션|시주|신약|신강|중화|격/)
    // One of two without a time: his house and angle never, hers only for his planets.
    const two = await askTwo('우리 잘 맞아?')
    expect(two).not.toMatch(/\{B\} (?:상승점|중천점|시 )|\{B\}의 \d+하우스|\{B\} \d+하우스/)
    expect(two).toMatch(/\{B\}의 \S+은 \{A\}의 \d+하우스/)
  })

  it('a pillar that may change that day carries no star and no ten-year cycle', async () => {
    // Month or year pillar changes on the birthday: without a time the cycles and stars are not known.
    const unsure = [
      born('1990-02-04', null, 'female', 37.57, 126.98),
      born('1997-02-04', null, 'male', 37.57, 126.98),
      born('1984-03-05', null, 'male', 37.57, 126.98),
    ]
    for (const person of unsure) {
      const all = (await Promise.all(QUESTIONS.ko.map((q) => ask(person, q)))).join('\n')
      expect(all).toMatch(/타고난 나: 사주 일간/)
      expect(all, person.birthDate).not.toMatch(/대운|귀인|문창|문곡|암록|금여|이 밖에도/)
      const en = (await Promise.all(QUESTIONS.en.map((q) => ask(person, q, { lang: 'en' })))).join(
        '\n'
      )
      expect(en, person.birthDate).not.toMatch(/ten-year cycle|Small stars|among others/)
      const own = { now, sources: BOTH }
      const p = await loadTellPerson(person, own)
      const rows = countSeasons([p], 'general').flatMap((s) => [...s.plus, ...s.minus])
      expect(rows.filter((h) => 'row' in h && h.row === 'cycle')).toEqual([])
      // The helpful element is just as unsure, so no season is good or bad because of it.
      expect(rows.filter((h) => h.what === 'letter')).toEqual([])
    }
    // The pillars of an ordinary day are known, and so are their stars.
    const sure = await ask({ ...her, birthTime: '12:00', birthTimeUnknown: true }, '내 사주 봐줘')
    expect(sure).toMatch(/작은 별: 사주/)
    expect(sure).toMatch(/지금 대운 \d{4}년쯤/)
  })

  it('under 18 no partner star and no partner house in any list', async () => {
    const girls = [
      born('2009-12-26', '09:10', 'female', 37.57, 126.98),
      born('2020-03-03', '09:10', 'female', 37.57, 126.98),
      born('2009-12-26', '15:40', 'female', 37.57, 126.98),
    ]
    const more = ['What about 2027?', 'What about 2028?', 'What about 2029?', 'What about 2030?']
    for (const girl of girls)
      for (const question of [...QUESTIONS.en, ...more]) {
        const list = await ask(girl, question, { lang: 'en' })
        expect(list, question).not.toMatch(/\(profection\) at age \d+ house [57] /)
        const people = list ? linesOf(list).filter((x) => x.topic === 'With other people') : []
        expect(people.map((x) => x.text).join()).not.toMatch(/Officer|house 7/)
      }
    // A grown woman has both.
    expect(await ask(her, 'Who am I?', { lang: 'en' })).toMatch(/With other people: .*Officer star/)
  })

  it("counts an age in a couple from that person's own birth year", async () => {
    const own = { lang: 'en' as const, names: ['Mina', 'Tom'] }
    const list = await askTwo('Will we still be good together when Tom is 33?', own)
    const seasons = list.split('\n').filter((l) => /^- (?:Good time|Time to be careful)/.test(l))
    expect(seasons).toHaveLength(3)
    for (const l of seasons) expect(l).toMatch(/^- [^:]+: \w+(?: 2028)? to \w+ (?:2028|2029) \//)
  })

  it('a question that gets no times gets no coming years either', async () => {
    const past = await ask(her, '2019년에 결혼한 거 잘한 선택이었어?')
    expect(past).not.toBe('')
    expect(past).not.toMatch(/좋은 때|조심할 때|짝과 이어지는 해/)
    const two = await askTwo('우리 다음 달 언제 결혼하면 좋아?')
    expect(two).toMatch(/결혼 자리/)
    expect(two).not.toMatch(/좋은 때|조심할 때|짝과 이어지는 해/)
  })

  it('asked about meeting someone, the years Jupiter is in house 7 are named', async () => {
    // Made up: Jupiter goes through her house 7 in 2026 and 2027.
    const mia = {
      ...born('1993-02-17', '05:40', 'female', 37.57, 126.98),
      timeZone: 'America/New_York',
      latitude: 40.71,
      longitude: -74.0,
    }
    const p = await loadTellPerson(mia, { now, sources: BOTH })
    const inSeven = (p.view.map?.years ?? [])
      .filter((y) => y.year >= 2026 && y.year <= 2031 && y.jupiter?.includes(7))
      .map((y) => y.year)
    expect(inSeven.length).toBeGreaterThan(0)
    const said = `transiting Jupiter in house 7 in ${inSeven.join(' and ')}`
    for (const sources of [BOTH, { saju: false, astro: true }])
      expect(await ask(mia, 'When will I meet someone?', { lang: 'en', sources })).toContain(said)
  })

  it('a set of letters that makes the unhelpful element is no reason for a good time', async () => {
    // Strong Yang Earth, Fire is unhelpful: 午 of his cycle, his day 寅 and month 戌 are the set of Fire.
    const dan = {
      ...born('1981-10-27', '16:15', 'male', 45.52, -122.68),
      timeZone: 'America/Los_Angeles',
    }
    const p = await loadTellPerson(dan, { now, sources: BOTH })
    expect(p.view.saju!.natal.roles).toMatchObject({ 화: 'burdening' })
    const plus = countSeasons([p], 'money').flatMap((s) => s.plus)
    const met = plus.flatMap((h) => (h.what === 'day' ? h.meetings : []))
    expect(met.filter((m) => m.kind !== '천간합' && m.extra?.element === '화')).toEqual([])
    const list = await ask(dan, 'Will I ever have enough money?', { lang: 'en' })
    expect(list).toMatch(/Good time 1/)
    expect(linesOf(list).filter(isTime).slice(0, 2).join()).not.toMatch(/trine\)/)
  })

  it('a letter that was there the year before says so', async () => {
    // 2026 丙午 is a year of Fire as well: 2027 丁 does not bring the first Fire.
    const list = await ask(her, '이직 언제가 좋아?')
    expect(list).toMatch(/세운 2027 丁未\(정미\) [^(]+\(丁 화 용신 2026년에도/)
    const en = await ask(her, 'When should I change jobs?', { lang: 'en' })
    expect(en).toMatch(/year 2027 丁未 [^(]+\(丁 Fire helpful element as in 2026/)
  })

  it('why two people fight: the arguments first, no wedding and no house', async () => {
    const list = await askTwo('우리 자꾸 싸우는데 왜 그럴까?')
    expect(topics(list)).toEqual([
      '두 사람의 타고난 모습',
      '속마음과 서로에게 어떤 사람인지',
      '다툼이 생기는 자리',
      '오래 함께하는 점',
      '서로 채워 주는 점',
    ])
    const [, sky] = linesOf(list)[2].text.split(' / ')
    expect(sky.split(', ').length).toBeGreaterThan(2)
    // After the question whether they fit, only what was not said.
    const next = await askTwo('우리 자꾸 싸우는데 왜 그럴까?', { earlier: ['우리 잘 맞아?'] })
    const were = new Set(facts(await askTwo('우리 잘 맞아?')))
    expect(topics(next)).toContain('다툼이 생기는 자리')
    expect(facts(next).filter((x) => were.has(x))).toEqual([])
  })

  it('two people: another mode starts anew, and no name is a label', async () => {
    const sky = { saju: false, astro: true }
    const question = '우리 잘 맞아?'
    const first = await askTwo(question, { sources: sky })
    expect(first).not.toBe('')
    expect(await askTwo(question, { sources: sky, earlier: [question] })).not.toContain('끌리는 점')
    expect(await askTwo(question, { sources: sky, earlier: [question], fresh: true })).toBe(first)
    for (const lang of LANGS) {
      const wedding = await askTwo(PAIR_QUESTIONS[lang][1], { lang })
      expect(wedding).toMatch(/\{A\}[^\n]*\{B\}/)
      expect(topics(wedding).join()).not.toMatch(/[{}]/)
    }
  })

  it('a follow-up brings only what the question before did not have', async () => {
    const first = await ask(her, '요즘 너무 지치는데 이직해도 될까?')
    const next = await ask(her, '그럼 언제가 좋아?', {
      earlier: ['요즘 너무 지치는데 이직해도 될까?'],
    })
    expect(next).not.toBe('')
    const seen = new Set(topics(first))
    expect(linesOf(next).filter((x) => !isTime(x) && seen.has(x.topic))).toEqual([])
    const told = new Set(facts(first))
    expect(facts(next).filter((x) => told.has(x))).toEqual([])
    // Another subject after a whole reading: its facts are not used again.
    const reading = new Set(facts(await ask(her, '내 사주 봐줘')))
    const love = await ask(her, '언제 연애해?', { earlier: ['내 사주 봐줘'] })
    expect(topics(love)).toContain('연애할 때의 나')
    expect(facts(love).filter((x) => reading.has(x))).toEqual([])
    // An answer that read other tables does not count as told.
    expect(await ask(her, '내 사주 봐줘', { earlier: ['내 사주 봐줘'], fresh: true })).toBe(
      await ask(her, '내 사주 봐줘')
    )
    // Two people: asking again drops the topics.
    const again = await askTwo('우리 언제 결혼하면 좋아?', { earlier: ['우리 잘 맞아?'] })
    const were = new Set(topics(await askTwo('우리 잘 맞아?')))
    expect(linesOf(again).filter((x) => !isTime(x) && were.has(x.topic))).toEqual([])
  })

  it('small stars left out are mentioned, never counted', async () => {
    const line = (list: string) =>
      linesOf(list).find((x) => /^(?:작은 별|Small stars)$/.test(x.topic))
    expect(line(await ask(him, '내 사주 봐줘'))?.text).toMatch(/이 밖에도 있음$/)
    expect(line(await ask(him, 'Read my chart', { lang: 'en' }))?.text).toMatch(/among others$/)
  })

  it('a question about nothing here gets no list', async () => {
    for (const question of ['안녕하세요', '고마워', '오늘 점심 뭐 먹을까?', ''])
      expect(await ask(her, question)).toBe('')
    expect(await askTwo('안녕하세요')).toBe('')
  })
})
