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
const { collectSajuFacts } = await import('@/lib/destiny/sajuFacts')
const { loadTellPerson } = await import('@/lib/destiny/mustTell/facts')
const { smallStep } = await import('@/lib/destiny/mustTell/smallStep')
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

// ─── the letters of a day, written here and not taken from the code ───────────────────

const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'
const at = (ymd: string, cycle: number) =>
  ((((Date.parse(ymd) - Date.parse('2027-08-22')) / 86_400_000 + 9) % cycle) + cycle) % cycle
/** 22 August 2027 is a 癸酉 day. */
const lettersOf = (ymd: string) => ['甲乙丙丁戊己庚辛壬癸'[at(ymd, 10)], BRANCHES[at(ymd, 12)]]
const AGAINST =
  '甲庚 乙辛 丙壬 丁癸 子午 丑未 寅申 卯酉 辰戌 巳亥 寅巳 巳申 丑戌 戌未 子卯 辰辰 午午 酉酉 亥亥 子酉 丑辰 寅亥 卯午 戌未'.split(
    ' '
  )
/** A day against this pillar: its stem clashes, or its branch clashes with, punishes or breaks the branch. */
const isAgainst = (ymd: string, pillar: { stem: string; branch: string }) => {
  const [stem, branch] = lettersOf(ymd)
  return AGAINST.some((x) =>
    [
      stem + pillar.stem,
      pillar.stem + stem,
      branch + pillar.branch,
      pillar.branch + branch,
    ].includes(x)
  )
}
const pillarsOf = (p: SheetPerson) =>
  collectSajuFacts({
    birthDate: p.birthDate,
    birthTime: p.birthTime,
    birthTimeUnknown: p.birthTimeUnknown,
    gender: p.sex ?? 'male',
    timezone: p.timeZone,
    longitude: p.longitude,
  }).pillars
const isWeekend = (ymd: string) => [0, 6].includes(new Date(ymd).getUTCDay())
/** The best day and the day to skip of one line about a small step, each with its good and its hard side. */
const stepOf = (text: string) => {
  const day = (label: string) => {
    const said = text.split(' / ').find((x) => x.startsWith(label))
    if (!said) return null
    const [good, hard = ''] = said.split(/, 힘든 점: /)
    return { ymd: /\d{4}-\d\d-\d\d/.exec(said)![0], good, hard, said }
  }
  return { best: day('앞으로 열흘 가운데 가장 나은 날')!, skip: day('피할 날') }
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

  it('a small step has its own day for someone close, for work and for elders, and tells what is against it', async () => {
    const ROWS = [
      ['가까운 사람에게', 'day'],
      ['회사나 상사에게', 'month'],
      ['부모나 어른에게', 'year'],
    ] as const
    let [seen, told, differ] = [0, 0, 0]
    for (const person of [...PEOPLE, ...CLOSE_CALLS])
      for (const now of ['2026-12-25T10:00:00Z', '2026-12-30T03:00:00Z', '2027-02-10T03:00:00Z']) {
        const rows = partsOf(await solo(person, { now: new Date(now) }))[
          '지금 벌어진 일이나 작은 일'
        ]
        const pillars = pillarsOf(person)
        const best = ROWS.map(([label, pillar]) => {
          const text = rows.find(([n]) => n.includes(label))?.[1] ?? ''
          expect(text, label).not.toBe('')
          const step = stepOf(text)
          seen += 1
          // A best day that has letters against this very relation says so.
          if (isAgainst(step.best.ymd, pillars[pillar]!)) {
            told += 1
            expect(step.best.hard, `${label} ${text}`).not.toBe('')
          }
          // Nor does a day for work or for elders keep quiet about what it has against whoever is closest.
          if (isAgainst(step.best.ymd, pillars.day!))
            expect(step.best.hard, `${label} ${text}`).toContain('(일 ')
          if (pillar === 'month') {
            expect(isWeekend(step.best.ymd), text).toBe(false)
            expect(step.skip ? isWeekend(step.skip.ymd) : false, text).toBe(false)
          }
          if (step.skip) expect(step.skip.ymd).not.toBe(step.best.ymd)
          // Never with a day of the ten that has nothing against it left aside.
          expect(text).toMatch(
            new RegExp(`\\(${{ day: '일', month: '월', year: '연' }[pillar]} |걸리는 것이 없음`)
          )
          return step.best.ymd
        })
        if (new Set(best).size > 1) differ += 1
      }
    expect(seen).toBe(72)
    expect(differ).toBeGreaterThan(12)
    expect(told).toBeLessThan(12)
  }, 120_000)

  it('a small step also says what the Zi Wei month has against that relation, and until when', async () => {
    const PALACES = [
      ['가까운 사람에게', '부부궁'],
      ['회사나 상사에게', '관록궁|부모궁'],
      ['부모나 어른에게', '부모궁'],
    ] as const
    const told: string[] = []
    for (const person of [...PEOPLE, ...CLOSE_CALLS])
      for (const now of ['2026-12-30T03:00:00Z', '2027-04-20T03:00:00Z', '2027-09-15T03:00:00Z']) {
        const menu = await solo(person, { now: new Date(now) })
        const months = [
          ...new Set((menu.match(/^.*유월: .*$/gm) ?? []).join(' // ').split(' // ')),
        ].flatMap((row) => {
          const [, from, through] = /(\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d)/.exec(row) ?? []
          const snag = /\((화기 \S+ (\S+궁))\)/.exec(row)
          return from && snag ? [{ from, through, name: snag[1], palace: snag[2] }] : []
        })
        for (const [label, palaces] of PALACES) {
          const rows = partsOf(menu)['지금 벌어진 일이나 작은 일']
          const text = rows.find(([n]) => n.includes(label))![1]
          const { best } = stepOf(text)
          const at = months.filter((m) => m.from <= best.ymd && best.ymd <= m.through)
          expect(at.length, `${best.ymd} stands in a Zi Wei month`).toBeGreaterThan(0)
          for (const m of at.filter((x) => new RegExp(palaces).test(x.palace))) {
            told.push(label)
            const [, month, day] = m.through.split('-').map(Number)
            expect(best.hard, text).toContain(m.name)
            expect(best.hard, text).toContain(`${month}월 ${day}일까지는 `)
          }
        }
      }
    expect(new Set(told).size, told.join(', ')).toBe(PALACES.length)
  }, 120_000)

  it('of two days that are equal in the letters, the one outside such a Zi Wei month is the better one', async () => {
    const menu = await solo(CLOSE_CALLS[1], { now: new Date('2026-12-30T03:00:00Z') })
    const rows = partsOf(menu)['지금 벌어진 일이나 작은 일']
    const { best } = stepOf(rows.find(([n]) => n.includes('가까운 사람에게'))![1])
    // Small worries with a partner until January 7: not January 2, although nothing stands against its letters.
    expect(menu).toMatch(/~2027-01-07 .*화기 천동 부부궁/)
    expect(best.said).toBe('앞으로 열흘 가운데 가장 나은 날 2027-01-09(토), 걸리는 것이 없음')
  }, 60_000)

  it('the day for the two of them tells what is against either one, by name', async () => {
    const opts = { now: BASE.now, sources: BOTH, long: true, ziwei: true, lang: 'ko' as const }
    let [told, clear] = [0, 0]
    for (const [a, b] of [
      [pair.a, pair.b],
      [CLOSE_CALLS[0], CLOSE_CALLS[1]],
      [PEOPLE[0], PEOPLE[1]],
    ]) {
      const people = await Promise.all([
        loadTellPerson(a, { ...opts, name: '{A}' }),
        loadTellPerson(b, { ...opts, name: '{B}' }),
      ])
      for (let i = 0; i < 90; i += 3) {
        const today = new Date(Date.parse('2027-01-01') + i * 86_400_000).toISOString().slice(0, 10)
        const rows = smallStep(
          people.map((p) => ({ ...p, view: { ...p.view, today } })),
          'ko'
        )
        expect(rows).toHaveLength(1)
        const { best } = stepOf(rows[0][1])
        for (const [name, p] of [
          ['{A}', a],
          ['{B}', b],
        ] as const)
          if (isAgainst(best.ymd, pillarsOf(p).day!)) {
            told += 1
            expect(best.hard, rows[0][1]).toContain(name)
          } else clear += 1
      }
    }
    expect(told).toBeGreaterThan(0)
    expect(told).toBeLessThan(clear / 20)
  }, 120_000)

  it('a day to pick for work says what the letters have against work, and for everything against elders too', async () => {
    let [picked, told] = [0, 0]
    for (const person of [...PEOPLE, ...CLOSE_CALLS]) {
      const parts = partsOf(await solo(person))
      const pillars = pillarsOf(person)
      for (const [part, keys] of [
        ['일과 사업', ['month']],
        ['인생 전체', ['month', 'year']],
        ['지금 벌어진 일이나 작은 일', ['month', 'year']],
      ] as const)
        for (const [name, text] of parts[part]) {
          const spans = /쓸 수 있는 동안: ([^/|]+)/.exec(text)?.[1]
          const days = /고를 날: ([^/|]+)/.exec(text)?.[1]
          if (!spans || !days || /서명/.test(text.split('고를 날: ')[0].split(' / ').at(-1)!))
            continue
          const years = [...spans.matchAll(/(\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d)/g)]
          const hard = /고른 날의 힘든 점: ([^/|]+)/.exec(text)?.[1] ?? ''
          let month = ''
          for (const m of days.matchAll(/(?:(\d+)월 )?(\d+)일\(.\)/g)) {
            month = m[1] ?? month
            const tail = `-${month.padStart(2, '0')}-${m[2].padStart(2, '0')}`
            const ymd = years
              .flatMap(([, a, b]) =>
                [a.slice(0, 4) + tail, b.slice(0, 4) + tail].filter((d) => d >= a && d <= b)
              )
              .at(0)!
            picked += 1
            if (!keys.some((k) => isAgainst(ymd, pillars[k]!))) continue
            told += 1
            expect(hard, `${part} ${name} ${ymd}`).toContain(`${Number(month)}월 ${m[2]}일`)
          }
        }
    }
    expect(picked).toBeGreaterThan(20)
    // Days with letters against work are the last choice, not every second day.
    expect(told).toBeLessThan(picked / 3)
  }, 120_000)

  it('a month told inside a season ends when the month ends, not with the season', async () => {
    const menus = await everyone()
    // A Zi Wei month can end on the last day of a calendar month: its own rows name every month in full.
    const own = menus.flatMap((menu) => menu.match(/^.*유월: .*$/gm) ?? []).join()
    const ends = new Set([...own.matchAll(/~(\d{4}-\d\d-\d\d)/g)].map((m) => m[1]))
    let seen = 0
    for (const menu of menus)
      for (const [, from, through, says] of menu.matchAll(
        /(\d{4}-\d\d-\d\d)~(\d{4}-\d\d-\d\d) ([가-힣][^,|/·]*\()/g
      )) {
        seen += 1
        if (!ends.has(through))
          expect(through, `${from}~${through} ${says}`).not.toMatch(
            /-(?:02-2[89]|05-31|08-31|11-30)$/
          )
      }
    expect(seen).toBeGreaterThan(100)
  }, 120_000)

  it('the months just ahead say where it stands whether they are good, and that place is there', async () => {
    for (const menu of await everyone()) {
      const [[name, text]] = partsOf(menu)['지금 벌어진 일이나 작은 일']
      expect([name, text]).toEqual([
        '이 몇 달이 좋은 때인지 조심할 때인지',
        "위에서 묻는 일이 든 부분의 '철마다' 줄에 적힌 대로",
      ])
      for (const { part, every } of timedParts(menu)) expect(every, part).toContain('지금부터')
    }
  }, 120_000)

  it('a slow planet told as a reason of a season has the month of its exact day', async () => {
    let seen = 0
    for (const menu of await everyone())
      for (const { rows } of timedParts(menu))
        for (const [name, text] of rows)
          for (const [, inside] of text.matchAll(/\(트랜짓 ([^()]*)\)/g)) {
            seen += 1
            expect(inside, `${name}: ${inside}`).toMatch(/, 20\d\d년 \d+월/)
          }
    expect(seen).toBeGreaterThan(40)
  }, 120_000)
})
