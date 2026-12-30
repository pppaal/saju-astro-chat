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
const pair = { a: born('1992-06-14', '08:40', 'female'), b: born('1989-11-03', '21:15', 'male') }
const child = born('2011-03-08', '09:30', 'female')
const BOTH = { saju: true, astro: true }
const BASE = { now: new Date('2026-12-25T10:00:00Z'), sources: BOTH, ziwei: true }
type Over = Partial<Parameters<typeof buildSoloMenu>[1]>
const solo = (person: SheetPerson, over: Over = {}) =>
  buildSoloMenu(person, { ...BASE, lang: 'ko', ...over })
const two = (relation: string, over: Over = {}, input = pair) =>
  buildCoupleMenu({ ...input, relation }, { ...BASE, lang: 'ko', ...over })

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
    let seen = 0
    for (const menu of [...(await Promise.all(PEOPLE.map((p) => solo(p)))), await two('lover')]) {
      const parts = partsOf(menu)
      for (const [part, rows] of Object.entries(parts)) {
        if (!rows.some(([name]) => name === '철마다')) continue
        const sides = sidesOf(textOf(rows, '철마다'))
        // Three years and the season they are in.
        expect(Object.keys(sides).length, part).toBeGreaterThanOrEqual(12)
        for (const [name] of rows) {
          const wanted = /^(?:또 다른 )?좋은 때/.test(name) ? /조심|힘든 때/ : null
          const careful = /^조심할 때/.test(name) ? /^좋은 때$/ : null
          if (!wanted && !careful) continue
          const [[, year, season] = []] = [...textOf(rows, name).matchAll(SEASON)]
          if (!year) continue
          const side = sides[`${year} ${season}`]
          expect(side, `${part}: ${name}, ${year} ${season}`).toBeTruthy()
          expect(side, `${part}: ${name}, ${year} ${season}`).not.toMatch((wanted ?? careful)!)
          seen += 1
        }
      }
    }
    expect(seen).toBeGreaterThan(40)
  }, 120_000)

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
          expect(own.split(' / ')[0], `${part} ${season}`).toBe(sides[season])
          if (/그때 (?:도움 되는|힘든) 점: /.test(own)) reasons += 1
        }
      }
      // The months of those seasons stand once, in one block.
      expect(menu.split('2027-03-').length).toBeGreaterThan(2)
      expect(menu.indexOf('[고르라고 적은 달과 날]')).toBeLessThan(menu.indexOf('[부분마다'))
    }
    expect(reasons).toBeGreaterThan(20)
  }, 120_000)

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
    expect(menu).not.toMatch(/연애|결혼|배우자|부부궁/)
    expect(await two('lover', {}, { a: pair.a, b: child })).toBe('')
  }, 60_000)

  it('two people: a wedding only where the two are a couple who can have one', async () => {
    const couple = names(await two('lover'))
    const friends = await two('friend')
    expect(couple).toContain('결혼')
    expect(names(friends)).toEqual(couple.filter((x) => x !== '결혼'))
    expect(friends).not.toMatch(/연애|결혼|배우자/)
  }, 60_000)
})
