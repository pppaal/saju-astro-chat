/**
 * The facts and times of a long answer, one block per part of life (mustTell/menu.ts), read back from the text
 * with the real planet tables. No question goes in: the AI reads the question and takes the parts that answer
 * it. So every part has to be there for everybody, a time that is recommended has to stand on the right side of
 * the seasons, and what must not be talked about (love under 18, a wedding between friends) is not in the text.
 *
 * @vitest-environment node
 */
import { expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const { buildSoloMenu } = await import('@/lib/destiny/mustTell/soloMenu')
const { buildCoupleMenu } = await import('@/lib/compatibility/coupleMustTell')
const { LiveDays } = await import('@/lib/destiny/mustTell/liveDays')
type SheetPerson = import('@/lib/destiny/sheetRows').SheetPerson

// Made-up births.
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
const PEOPLE = [
  born('1985-05-09', '13:20', 'female'),
  born('1978-10-27', '04:45', 'male'),
  born('1999-01-30', '22:10', 'female'),
]
/** Born so that the seasons are close calls: careful against half and half, and weeks to sign in a hard season. */
const CLOSE_CALLS = [
  born('2004-01-11', '00:04', 'female'),
  born('1994-04-25', '13:12', 'male'),
  born('2002-10-15', '21:23', 'female'),
  born('1966-03-18', '00:16', 'female'),
  // No good season in three years: the least difficult one is picked, and it is a careful one by its own count.
  born('1981-06-10', '05:23', 'male'),
]
const pair = { a: born('1992-06-14', '08:40', 'female'), b: born('1989-11-03', '21:15', 'male') }
const child = born('2011-03-08', '09:30', 'female')
const BOTH = { saju: true, astro: true }
const BASE = { now: new Date('2026-12-25T10:00:00Z'), sources: BOTH, ziwei: true }
type Over = Partial<Parameters<typeof buildSoloMenu>[1]>
const solo = async (person: SheetPerson, over: Over = {}) =>
  (await buildSoloMenu(person, { ...BASE, lang: 'ko', ...over })).text
const two = async (relation: string, over: Over = {}, input = pair) =>
  (await buildCoupleMenu({ ...input, relation }, { ...BASE, lang: 'ko', ...over })).text

/** Heading → its lines, each as [name, text]. */
const partsOf = (menu: string) =>
  Object.fromEntries(
    menu
      .split(/\n\n+/)
      .filter((block) => block.startsWith('## '))
      .map((block) => {
        const [head, ...rows] = block.split('\n')
        return [
          head.slice(3),
          rows.map((r) => /^- (.+?): (.*)$/.exec(r)!.slice(1) as [string, string]),
        ]
      })
  )
const names = (menu: string) => Object.keys(partsOf(menu))
const SOLO =
  '타고난 모습,사랑,결혼,일과 사업,돈,공부와 시험,건강과 쉼,이사와 사는 곳,가족,친구와 사람들,인생 전체,지금 벌어진 일이나 작은 일'.split(
    ','
  )
const SEASON = /(20\d\d)년 (봄|여름|가을|겨울)/g
/** Side → the seasons the line of every season puts there. */
const sidesOf = (text: string) => {
  const out: Record<string, string> = {}
  for (const group of text.split(' // ')) {
    const [side, seasons] = [group.slice(0, group.indexOf(': ')), group.slice(group.indexOf(': '))]
    for (const [, year, season] of seasons.matchAll(SEASON)) out[`${year} ${season}`] = side
  }
  return out
}
const textOf = (rows: Array<[string, string]>, name: string) =>
  rows.find(([n]) => n === name)?.[1] ?? ''

/** The menus of everybody here, made once. */
let made: Promise<string[]> | undefined
const everyone = () =>
  (made ??= Promise.all([
    ...[...PEOPLE, ...CLOSE_CALLS].map((p) => solo(p)),
    two('lover'),
    two('lover', {}, { a: CLOSE_CALLS[0], b: CLOSE_CALLS[1] }),
  ]))
/** The parts that have times, with the side of every season. */
const timedParts = (menu: string) =>
  Object.entries(partsOf(menu)).flatMap(([part, rows]) => {
    const every = textOf(rows, '철마다')
    return every ? [{ part, rows, every, sides: sidesOf(every) }] : []
  })
/** 'the first day of the season' of a date, as the season is named: 2028-01-10 → 2027 겨울. */
const seasonAt = (ymd: string) => {
  const [y, m] = ymd.split('-').map(Number)
  const names = ['겨울', '봄', '여름', '가을']
  return `${m < 3 ? y - 1 : y} ${names[Math.floor((m % 12) / 3)]}`
}

describeRealEphemeris('the facts and times for every part of life', () => {
  it('has every part for everybody, in one order, and no empty line', async () => {
    for (const person of PEOPLE) {
      const menu = await solo(person)
      expect(names(menu)).toEqual(SOLO)
      for (const [part, rows] of Object.entries(partsOf(menu))) {
        expect(rows.length, part).toBeGreaterThan(0)
        for (const [name, text] of rows) expect(text.trim(), `${part} ${name}`).not.toBe('')
      }
    }
  }, 60_000)

  it('is the same every time, and has the same parts and lines in English', async () => {
    const [person] = PEOPLE
    const ko = await solo(person)
    expect(await solo(person)).toBe(ko)
    const en = await solo(person, { lang: 'en' })
    expect(en).not.toMatch(/[가-힣]/)
    const shape = (menu: string) => Object.values(partsOf(menu)).map((rows) => rows.length)
    expect(shape(en)).toEqual(shape(ko))
  }, 60_000)

  it('a good time is never in a season its own part calls hard, and the hard time never in a good one', async () => {
    let [seen, least] = [0, 0]
    for (const menu of await everyone()) {
      for (const { part, rows, sides } of timedParts(menu)) {
        // Three years and the season they are in.
        expect(Object.keys(sides).length, part).toBeGreaterThanOrEqual(12)
        for (const [name] of rows) {
          // One season has one word: 'careful' in one line and 'half and half' in another is two answers.
          const word = /^좋은 때/.test(name)
            ? /좋은 때$/
            : /^조심할 때/.test(name)
              ? /^조심할 때$/
              : /^그나마 나은 때/.test(name)
                ? /^그나마 나은 때$/
                : null
          if (!word) continue
          if (/^그나마/.test(name)) least += 1
          // 'early 2027' is what is left of the winter that began in 2026.
          const said = textOf(rows, name).replace(/^2027년 초/, '2026년 겨울')
          const [[, year, season] = []] = [...said.matchAll(SEASON)]
          expect(sides[`${year} ${season}`], `${part}: ${name}, ${year} ${season}`).toMatch(word)
          seen += 1
        }
      }
    }
    expect(seen).toBeGreaterThan(40)
    expect(least).toBeGreaterThan(5)
  }, 120_000)

  it('weeks to sign in a season that is hard for the matter itself are named in that season', async () => {
    let inside = 0
    for (const menu of await everyone())
      for (const { part, rows, every, sides } of timedParts(menu))
        for (const [name, text] of rows) {
          const weeks = /계약하고 서명하기[^/]*?: (\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d)/.exec(text)
          if (!weeks) continue
          const [, from, through] = weeks
          for (const season of new Set([seasonAt(from), seasonAt(through)])) {
            if (sides[season] !== '조심할 때') continue
            inside += 1
            const [year, own] = season.split(' ')
            const marked = `계약과 서명은 ${from}~${through}에`
            const at = every.indexOf(`${year}년 ${own}`)
            expect(every.slice(at, at + 90), `${part} ${name} ${season}`).toContain(marked)
            const row = rows.find(([n]) => n.startsWith(`${year}년 ${own}`))?.[1]
            if (row) expect(row.split(' / ')[0], `${part} ${season}`).toContain(marked)
            // And it is not the season the part warns of.
            expect(textOf(rows, '조심할 때'), `${part} ${name}`).not.toMatch(
              new RegExp(`^${year}년 ${own}`)
            )
          }
        }
    expect(inside).toBeGreaterThan(1)
  }, 120_000)

  it('the later years begin where the seasons end', async () => {
    let seen = 0
    for (const menu of await everyone())
      for (const { part, rows, sides } of timedParts(menu)) {
        const last = Math.max(...Object.keys(sides).map((x) => Number(x.split(' ')[0])))
        const later = textOf(rows, '그 뒤의 해들')
        for (const [, year] of later.matchAll(/(20\d\d)년: /g)) {
          expect(Number(year), `${part} ${year}`).toBeGreaterThan(last)
          seen += 1
        }
      }
    expect(seen).toBeGreaterThan(50)
  }, 120_000)

  it('a season called good names the clashing month inside it', async () => {
    const DAY = /(?:^|, )(?:\S+·)?일(?:·\S+)? \S\S* [^,]*(?:충|형)/
    let named = 0
    for (const menu of await everyone()) {
      const months = menu.split(/ \/\/ |\n/).flatMap((row) => {
        const m = /(\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d) \|.* \| ([^|]+)$/.exec(row)
        return m && DAY.test(m[3]) ? [m] : []
      })
      for (const { part, rows, sides } of timedParts(menu))
        for (const [name, text] of rows) {
          const [, year, season] = /^(20\d\d)년 (\S+)\(/.exec(name) ?? []
          if (!year || sides[`${year} ${season}`] !== '좋은 때') continue
          for (const [, from, through] of months) {
            const [a, b] = [seasonAt(from), seasonAt(through)]
            if (a !== b || a !== `${year} ${season}`) continue
            named += 1
            expect(text, `${part} ${name}: ${from}`).toMatch(/그 안에서 힘든 때: /)
            expect(text, `${part} ${name}`).toContain(from)
          }
        }
    }
    expect(named).toBeGreaterThan(5)
  }, 120_000)

  it('a reason is never only the name of a year, also when the birth time is not known', async () => {
    const noTime = [
      { ...born('1981-07-08', '', 'female'), birthTimeUnknown: true },
      { ...born('1983-03-14', '', 'male'), birthTimeUnknown: true },
    ]
    for (const menu of [
      ...(await everyone()),
      ...(await Promise.all(noTime.map((p) => solo(p)))),
      await two('lover', {}, { a: noTime[0], b: noTime[1] }),
    ])
      for (const { part, rows } of timedParts(menu))
        for (const [name, text] of rows) {
          if (!/때|20\d\d년 (?:봄|여름|가을|겨울)|두세 달/.test(name)) continue
          // '세운 2029 己酉(기유) 편관/편인' and then nothing in brackets.
          expect(text, `${part} ${name}`).not.toMatch(
            /(?:세운 20\d\d|대운 \d+~\d+세) \S+\([가-힣]+\) [가-힣]+\/[가-힣]+(?= \/|, |$)/
          )
        }
  }, 120_000)

  it('no time for an operation, a pregnancy, a bet, a breakup or somebody in danger', async () => {
    const [person] = PEOPLE
    const [ko, en] = [await solo(person), await solo(person, { lang: 'en' })]
    expect(ko).toContain(
      '질문이 집에서의 폭력이나 두려움, 병이나 수술·치료, 임신, 투자나 내기, 헤어질지 말지에 관한 것이면 아래의 해·철·달·날을 준비하거나 정할 때로도 쓰지 않아요.'
    )
    expect(en).toContain(
      'If the question is about violence or fear at home, illness, surgery or treatment, pregnancy, investing or betting, or whether to break up, use no year, season, month or day from below, not even to prepare or decide.'
    )
    for (const menu of [ko, await two('lover'), await two('friend')]) {
      const parts = partsOf(menu)
      expect(textOf(parts['돈'], '여기서 좋은 때')).toMatch(/투자하거나 내기할 때가 아님/)
      expect(textOf(parts['가족'], '아이라는 말')).toMatch(/임신이나 출산의 말이 아님/)
    }
    expect(textOf(partsOf(ko)['건강과 쉼'], '수술과 치료')).toMatch(/의사가 정함/)
    expect(textOf(partsOf(en)['Health and rest'], 'Surgery and treatment')).toMatch(/doctor sets/)
    expect(textOf(partsOf(en)['Money'], 'A good time here')).toMatch(/never .*betting/)
    expect(textOf(partsOf(en)['Family'], 'Children here')).toMatch(/never a pregnancy or a birth/)
  }, 60_000)

  it('days that cannot be counted cost only the days, and the text says it is not whole', async () => {
    const count = vi.spyOn(LiveDays.prototype, 'count').mockRejectedValue(new Error('no table'))
    try {
      const { text, whole } = await buildSoloMenu(PEOPLE[0], { ...BASE, lang: 'ko' })
      expect(whole).toBe(false)
      expect(names(text)).toEqual(SOLO)
      expect(text).not.toContain('고를 날: ')
    } finally {
      count.mockRestore()
    }
    expect((await buildSoloMenu(PEOPLE[0], { ...BASE, lang: 'ko' })).whole).toBe(true)
  }, 60_000)

  it('says why for every season of the coming year, where the question is about time', async () => {
    const near = ['2026 겨울', '2027 봄', '2027 여름', '2027 가을']
    let reasons = 0
    for (const menu of [...(await Promise.all(PEOPLE.map((p) => solo(p)))), await two('lover')]) {
      const timed = Object.entries(partsOf(menu)).filter(([, rows]) => textOf(rows, '철마다'))
      expect(timed.length).toBeGreaterThan(4)
      for (const [part, rows] of timed) {
        const sides = sidesOf(textOf(rows, '철마다'))
        const chosen = rows.filter(([name]) => /때(?: \d)?$/.test(name)).map(([, text]) => text)
        for (const season of near) {
          const [year, name] = season.split(' ')
          const own = rows.find(([n]) => n.startsWith(`${year}년 ${name}`))?.[1]
          const isChosen = chosen.some((text) => text.startsWith(`${year}년 ${name}`))
          // A chosen time has its own, longer line; every other season says which side it is on and why.
          expect(!!own !== isChosen || /초|말/.test(chosen.join()), `${part} ${season}`).toBe(true)
          if (!own) continue
          expect(own.split(' / ')[0].split(', 계약과')[0], `${part} ${season}`).toBe(sides[season])
          if (/그때 (?:도움 되는|힘든) 점: /.test(own)) reasons += 1
        }
      }
      // The months of those seasons stand once, in one block.
      expect(menu.split('2027-03-').length).toBeGreaterThan(2)
      expect(menu.indexOf('[고르라고 적은 달과 날]')).toBeLessThan(menu.indexOf('[부분마다'))
    }
    expect(reasons).toBeGreaterThan(20)
  }, 120_000)

  it('two people: where the days were not counted, it says so for the days that suit both', async () => {
    const ko = await two('lover')
    expect(ko).toContain('두 사람이 함께 좋은 날은 세지 않음, 주 단위로만 말하기')
    expect(ko).not.toContain('하루하루를 다 세지는')
    const en = await two('lover', { lang: 'en' })
    expect(en).toContain('days good for both of them were not worked out, name only the weeks')
    expect(en).not.toContain('not all checked')
  }, 60_000)

  it('two people: when they clash easily in the coming year, without the months at work', async () => {
    const dates = (menu: string) => textOf(partsOf(menu)['다툼'], '가까운 한 해에 부딪히기 쉬운 때')
    const lovers = dates(await two('lover'))
    expect(lovers).toMatch(/\{A\}.*\{B\}|\{B\}.*\{A\}/)
    expect(lovers).not.toMatch(/일터|20(?:28|29|3\d)-/)
    expect(dates(await two('friend'))).not.toMatch(/배우자|연인|일터/)
  }, 60_000)

  it('names a system only where the request has its tables', async () => {
    const [person] = PEOPLE
    expect(await solo(person)).toMatch(/자미두수/)
    expect(await solo(person, { ziwei: false })).not.toMatch(/자미두수/)
    const saju = await solo(person, { sources: { saju: true, astro: false }, ziwei: false })
    expect(saju).not.toMatch(/점성|하우스|자미두수/)
    const astro = await solo(person, { sources: { saju: false, astro: true }, ziwei: false })
    expect(astro).not.toMatch(/사주|일간|자미두수/)
  }, 60_000)

  it('without a birth time every part is still there', async () => {
    const [person] = PEOPLE
    const menu = await solo(
      { ...person, birthTime: '12:00', birthTimeUnknown: true },
      { ziwei: false }
    )
    expect(names(menu)).toEqual(SOLO)
    expect(menu).not.toMatch(/상승점|시주/)
  }, 60_000)

  it('under 18 there is nothing of love or marriage', async () => {
    const menu = await solo(child)
    expect(names(menu)).toEqual(SOLO.filter((x) => x !== '사랑' && x !== '결혼'))
    expect(menu).not.toMatch(/연애|결혼|배우자|부부궁|좋아하는 사람/)
    expect(await solo(child, { lang: 'en' })).not.toMatch(/affection|romance|dating|marriage/i)
    expect(await two('lover', {}, { a: pair.a, b: child })).toBe('')
  }, 60_000)

  it('two people: a wedding only where the two are a couple who can have one', async () => {
    const couple = names(await two('lover'))
    const friends = await two('friend')
    expect(couple).toContain('결혼')
    expect(names(friends)).toEqual(couple.filter((x) => x !== '결혼'))
    expect(friends).not.toMatch(/연애|결혼|배우자|좋아하는 사람/)
    expect(await two('friend', { lang: 'en' })).not.toMatch(/affection|romance|dating|marriage/i)
  }, 60_000)
})
