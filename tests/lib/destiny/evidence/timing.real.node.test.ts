/**
 * The period index (src/lib/destiny/evidence/timing.ts): the facts of the raw tables again, in the order in
 * which they begin. Each one is found once and with its own days, nothing is judged, and what is left out
 * is named in the heading. The expected facts come from timingRef.ts, a second calculation.
 *
 * @vitest-environment node
 */
import { beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../helpers/realEphemeris')
const { describeCase } = await import('../../../accuracy/lib/sheetPeople')
const { manyCases } = await import('../../../accuracy/lib/edgePeople')
const { coupleInput } = await import('../../../accuracy/lib/couplePeople')
const { timingTable } = await import('@/lib/destiny/evidence/timing')
const { loadRawPerson } = await import('@/lib/destiny/rawTables/load')
const { writeRawPerson } = await import('@/lib/destiny/rawTables/person')
const { personNeeds } = await import('@/lib/destiny/rawTables/manifest')
const { gapsIn } = await import('@/lib/destiny/rawTables/check')
const { loadCoupleRaw, writeCoupleRaw } = await import('@/lib/compatibility/coupleRawTables')
const ref = await import('./timingRef')
type RawPerson = import('@/lib/destiny/rawTables/load').RawPerson
type RawTable = import('@/lib/destiny/rawTables/person').RawTable
type SheetPerson = import('@/lib/destiny/sheetRows').SheetPerson
type SheetCase = import('../../../accuracy/lib/sheetPeople').SheetCase

const SEOUL = { timeZone: 'Asia/Seoul', latitude: 37.5665, longitude: 126.978 }
const NEW_YORK = { timeZone: 'America/New_York', latitude: 40.7128, longitude: -74.006 }
const born = (
  birthDate: string,
  birthTime: string | null,
  sex: SheetPerson['sex'],
  place = SEOUL
): SheetPerson => ({
  birthDate,
  birthTime: birthTime ?? '12:00',
  birthTimeUnknown: !birthTime,
  birthCityUnknown: false,
  sex,
  ...place,
})
const BOTH = { saju: true, astro: true }
const load = (
  person: SheetPerson,
  now: string,
  opts: { sources?: typeof BOTH; ziwei?: boolean; evidence?: 0 | 1 | 2 } = {}
) =>
  loadRawPerson(person, {
    now: new Date(now),
    viewerTimeZone: person.timeZone,
    sources: BOTH,
    ziwei: true,
    evidence: 2,
    ...opts,
  })
/** The last month with a row of its own: twelve months on, or where the month tables end. */
const lastMonth = (raw: RawPerson) => {
  const { today } = raw.view
  const ahead = `${Number(today.slice(0, 4)) + 1}${today.slice(4, 7)}`
  const end = raw.monthsEnd.slice(0, 7)
  return ahead < end ? ahead : end
}
/** Six months back, but not before the day of birth. */
const sinceOf = (raw: RawPerson) => [raw.monthsFrom, raw.view.person.birthDate].sort()[1]
/** Ten years on, but no further than the raw tables of the systems go (a life table ends at 90 or five years on). */
const lastYear = ({ raw, tables }: Pick<Made, 'raw' | 'tables'>) =>
  Math.min(
    Number(raw.view.today.slice(0, 4)) + 10,
    ...(raw.ziwei ? [ref.rawZiweiYears(tables).at(-1)!.year] : []),
    ...(raw.view.saju ? [raw.view.map!.years.at(-1)!.year] : [])
  )
const next = (ymd: string, days = 1) =>
  new Date(Date.parse(`${ymd}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const linesOf = (raw: RawPerson, lang: 'ko' | 'en' = 'ko') => timingTable(raw, lang)
const page = (lines: readonly string[], name: string) =>
  lines.find((l) => l.startsWith(`${name} | `))

/** Days on which one of the calendars turns or a birthday is not in the year. */
const TURNS = [
  '2026-12-31T15:30:00Z',
  '2027-01-01T03:00:00Z',
  '2027-02-03T12:00:00Z',
  '2027-02-04T03:00:00Z',
  '2027-02-06T03:00:00Z',
  '2027-02-07T03:00:00Z',
  '2027-02-28T18:00:00Z',
  '2028-02-29T10:00:00Z',
]
interface Made {
  c: SheetCase
  raw: RawPerson
  tables: RawTable[]
  text: { birth: string; today: string }
  ko: string[]
  en: string[]
}
const made: Made[] = []

/** Words that weigh a time instead of naming a fact. */
const JUDGING = {
  ko: /좋은|좋다|나쁜|나쁘|길한|흉한|길일|흉일|행운|불운|조심|주의|유리|불리|피할|피해야|추천|권하|기회|위험|힘든|순조|최고|최악|점수|합계|총점|등급|상위|기운|흐름|에너지|강하|약하/,
  en: /\b(good|bad|best|worst|better|lucky|unlucky|luck|favou?rable|unfavou?rable|careful|caution|beware|avoid|recommend\w*|opportunit\w*|danger\w*|risk\w*|difficult|smooth|score|total|rating|rank|energy|flow|strong|weak)\b/i,
}

describeRealEphemeris('the period index', () => {
  beforeAll(async () => {
    for (const [i, c0] of manyCases(200, 60221).entries()) {
      const c = i % 3 === 0 ? c0 : { ...c0, now: new Date(TURNS[i % TURNS.length]) }
      if (c.person.birthDate > c.now.toISOString().slice(0, 10)) continue
      const sources =
        i % 10 === 7
          ? { saju: true, astro: false }
          : i % 10 === 8
            ? { saju: false, astro: true }
            : BOTH
      const raw = await loadRawPerson(c.person, {
        ...c,
        sources,
        // Read as a friend, not as a partner: the palace has another name then.
        love: i % 7 !== 3,
        ziwei: true,
        evidence: 2,
      })
      const { tables, birth, today } = writeRawPerson(raw, 'ko')
      const [ko, en] = [linesOf(raw), linesOf(raw, 'en')]
      made.push({ c, raw, tables, text: { birth, today }, ko, en })
    }
  }, 600_000)

  it('is written by hand the same way: 27 April 1991, 6:20, a woman in Seoul', async () => {
    // 辛未 壬辰 丁卯 癸卯. June 2027 is 丙午: 丙辛 and 丙壬 meet, 午未 join, 午卯 break; in the year 丁未 again 午未.
    const lines = linesOf(await load(born('1991-04-27', '06:20', 'female'), '2026-12-31T03:00:00Z'))
    expect(page(lines, '2027-06')).toBe(
      '2027-06 | 06-06~07-06 병오 겁재/비견: 연간 합, 연지 육합, 월간 충, 일·시지 파; 세운 정미: 지지 육합 | 06-05~07-03 형제궁, 록 명(타고난 록·유년 기), 권 관록, 과 천이, 기 자녀 | -'
    )
    // The year pair turns on 4 February, the Zi Wei year on Lunar New Year (7 February), the house on the birthday.
    expect(page(lines, '2027')).toBe(
      '2027 | 02-04~2028-02-03 세운 정미 비견/식신: 월간 합, 일·시지 반합, 시간 충 | 02-07~2028-01-26 유년 천이궁, 록 부부, 권 명, 과 관록, 기 명(타고난 록) | 04-27~2028-04-26 프로펙션 1하우스, 주인 금성'
    )
    // January still belongs to 丙午 (the year of 2026): 丙辛 combine, 午丑 harm. The row of 2027 above it names 丁未.
    expect(page(lines, '2027-01')).toContain(
      '신축 편재/식신: 연지 충, 월지 파; 세운 병오: 천간 합, 지지 해 |'
    )
    // What began earlier keeps its own first day.
    expect(page(lines, '2026-06 전에 시작한 것')).toContain(
      '| 2024-05-12~2034-05-11 대운 병신 겁재/정재:'
    )
    expect(page(lines, '2026-06 전에 시작한 것')).toContain('| 2026-02-04~2027-02-03 세운 병오')
  })

  it('is written by hand the same way: 29 February 1984, 14:40, a man in New York', async () => {
    // 甲子 丙寅 癸巳 己未. May 2027 is 乙巳: 巳 punishes and harms 寅, 乙 meets no stem (乙己 is no clash of the four).
    const raw = await load(born('1984-02-29', '14:40', 'male', NEW_YORK), '2027-02-28T18:00:00Z')
    expect(ref.natalOf(raw)).toEqual({ year: '甲子', month: '丙寅', day: '癸巳', time: '己未' })
    const lines = linesOf(raw)
    // Counted in New York, where the solar month turns on the 5th, in Seoul on the 6th.
    expect(page(lines, '2027-05')).toMatch(
      /^2027-05 \| 05-05~06-04 을사 식신\/정재: 월지 형·해 \| /
    )
    // A yearly house of the 29 February turns on 1 March in 2027 and on 29 February in 2028.
    expect(page(lines, '2027')).toMatch(/\| 03-01~2028-02-28 프로펙션 8하우스/)
    expect(page(lines, '2028')).toMatch(/\| 02-29~2029-02-28 프로펙션 9하우스/)
  })

  it('is written by hand the same way: 19 January 1998, time not known, a woman in Busan', async () => {
    // 丁丑 癸丑 丙寅 and no hour. August 2027 is 戊申: 戊癸 combine, 申寅 clash. September 己酉: 酉丑 half a trine, 酉寅 resent.
    const raw = await load(born('1998-01-19', null, 'female'), '2027-02-05T03:00:00Z')
    expect(ref.natalOf(raw)).toEqual({ year: '丁丑', month: '癸丑', day: '丙寅' })
    const lines = linesOf(raw)
    expect(page(lines, '2027-08')).toBe(
      '2027-08 | 08-08~09-07 무신 식신/편재: 월간 합, 일지 충 | -'
    )
    expect(page(lines, '2027-09')).toMatch(
      /\| 09-08~10-07 기유 상관\/정재: 연·월지 반합, 일지 원진 \|/
    )
    // Nothing that needs the time of birth: hour, Zi Wei, houses, angles, the Moon.
    expect(lines.join('\n')).not.toMatch(
      /[연월일]·시|시[간지] |유월|유년|대한|프로펙션|\*|상승점|중천점|-달 /
    )
    expect(lines.slice(0, 4).join('\n')).toContain('태어난 시간을 몰라')
  })

  it('holds every pair of the covered months, years and cycles once, with what the letters meet', () => {
    let pairs = 0
    for (const { c, raw, tables, ko } of made) {
      if (!raw.view.saju) continue
      const about = describeCase(c)
      const facts = ref.readIndex(ko)
      const natal = ref.natalOf(raw)
      const [birth, end] = [c.person.birthDate, lastMonth(raw)]
      const months = ref
        .rawMonths(tables)
        .filter((m) => m.from.slice(0, 7) <= end && m.through >= birth)
      const written = facts.filter((f) => /^\S\S \S+\/\S+: /.test(f.text))
      expect(
        written.map((f) => [f.from, f.through]),
        about
      ).toEqual(months.map((m) => [m.from, m.through]))
      const years = facts.filter((f) => f.text.startsWith('세운 '))
      const cycles = facts.filter((f) => f.text.startsWith('대운 '))
      const rawCycles = ref.rawCycles(tables)
      const read = (f: { text: string }) => ref.readPair(f.text.replace(/^(세운|대운) /, ''))
      months.forEach((m, i) => {
        const got = read(written[i])
        expect([got.pair, got.gods], about).toEqual([ref.readingOf(m.pair), m.gods])
        expect(got.meets, `${about} ${m.from}`).toEqual(m.meets)
        expect(got.meets, `${about} ${m.from}`).toEqual(ref.natalMeets(m.pair, natal))
        // The year that holds the month: from 입춘, not from January.
        const year = years.find((y) => y.from <= m.from && m.from <= y.through)!
        const pair = ref.yearPair(Number(year.from.slice(0, 4)))
        const meets = ref.pairMeets(m.pair, pair)
        expect(got.others, `${about} ${m.from}`).toEqual(
          meets.length ? { [`세운 ${ref.readingOf(pair)}`]: meets } : {}
        )
        pairs += 1
      })
      for (const y of years) {
        const year = Number(y.from.slice(0, 4))
        const [got, pair] = [read(y), ref.yearPair(year)]
        const row = ref.rawYears(tables).find((r) => r.year === year)
        expect(got.pair, about).toBe(ref.readingOf(pair))
        if (row) expect([got.gods, got.meets], about).toEqual([row.gods, row.meets])
        expect(got.meets, `${about} ${year}`).toEqual(ref.natalMeets(pair, natal))
        const with_ = Object.fromEntries(
          rawCycles
            .filter((x) => x.from <= y.through && x.through >= y.from)
            // A cycle that ended before the first page, or begins after the last, is not in the index at all.
            .filter(
              (x) => x.through >= sinceOf(raw) && x.from <= `${lastYear({ raw, tables })}-12-31`
            )
            .map((x) => [`대운 ${ref.readingOf(x.pair)}`, ref.pairMeets(pair, x.pair)] as const)
            .filter(([, meets]) => meets.length)
        )
        expect(got.others, `${about} ${year}`).toEqual(with_)
        // From the day the first solar month (寅) begins.
        const first = ref.rawMonths(tables).find((m) => m.from.startsWith(`${year}-02`))
        if (first) expect(y.from, about).toBe(first.from)
      }
      expect(Number(years.at(-1)!.from.slice(0, 4)), about).toBe(lastYear({ raw, tables }))
      for (const x of cycles) {
        const row = rawCycles.find((r) => r.from === x.from && r.through === x.through)!
        const got = read(x)
        expect([got.pair, got.gods, got.meets], about).toEqual([
          ref.readingOf(row.pair),
          row.gods,
          row.meets,
        ])
      }
      const shown = `${lastYear({ raw, tables })}-12-31`
      expect(
        cycles.map((x) => x.from),
        about
      ).toEqual(
        rawCycles.filter((x) => x.through >= sinceOf(raw) && x.from <= shown).map((x) => x.from)
      )
    }
    expect(pairs).toBeGreaterThan(2500)
  })

  it('holds the Zi Wei periods, years and months once, each change in the palace of its star', () => {
    let layers = 0
    for (const { c, raw, tables, ko } of made) {
      if (!raw.ziwei) continue
      const about = describeCase(c)
      const facts = ref.readIndex(ko)
      const { love } = raw.view.who
      const four = (stem: string) => ref.changesOf(stem, raw, love)
      const birth = ['타고난', four(ref.lunarStem(raw.ziwei.birth.lunar.year))] as const
      const decades = ref.rawDecades(tables)
      const decade = (year: number) =>
        decades
          .filter((d) => d.first <= year && year <= d.last)
          .map((d) => ['대한', four(d.stem)] as const)
      /** '록 복덕(타고난 록), 권 …' from the palaces alone. */
      const text = (
        l: { palace: string; stem: string; palaces: string[] },
        under: ReadonlyArray<readonly [string, readonly string[]]>
      ) => {
        const own = four(l.stem)
        expect(l.palaces, about).toEqual(own)
        const shared = (at: string) =>
          under
            .flatMap(([name, [lu, , , ji]]) => [
              ...(lu === at ? [`${name} 록`] : []),
              ...(ji === at ? [`${name} 기`] : []),
            ])
            .join('·')
        const cell = (sign: string, at: string, meets: boolean) =>
          `${sign} ${at}${meets && shared(at) ? `(${shared(at)})` : ''}`
        const [lu, quan, ke, ji] = own
        return `${l.palace}, ${[cell('록', lu, true), cell('권', quan, false), cell('과', ke, false), cell('기', ji, true)].join(', ')}`
      }
      const end = lastMonth(raw)
      const months = ref
        .rawZiweiMonths(tables)
        .filter((m) => m.from.slice(0, 7) <= end && m.through >= c.person.birthDate)
      // The first month of a lunar year begins on Lunar New Year, the day the raw year row begins.
      const newYears = ref.rawZiweiYears(tables).filter((y) => y.year <= lastYear({ raw, tables }))
      const lunar = (from: string) =>
        newYears.filter((y) => y.from <= from).at(-1)?.year ?? newYears[0].year - 1
      const want = [
        ...months.map((m) => ({
          ...m,
          text: text(m, [
            birth,
            ...decade(lunar(m.from)),
            ['유년', four(ref.lunarStem(lunar(m.from)))],
          ]),
        })),
        ...newYears.map((y) => ({ ...y, text: `유년 ${text(y, [birth, ...decade(y.year)])}` })),
      ].map(({ from, through, text: t }) => `${from}~${through} ${t}`)
      const got = facts
        .filter((f) => /^(유년 )?[^ ]+(?: 관계)?궁, 록 /.test(f.text) && !f.text.startsWith('대한'))
        .map((f) => `${f.from}~${f.through} ${f.text}`)
      expect([...got].sort(), about).toEqual([...want].sort())
      for (const d of facts.filter((f) => f.text.startsWith('대한 '))) {
        const row = decades.find((x) => `${x.first}` === d.from.slice(0, 4))!
        expect(d.text, about).toBe(`대한 ${text(row, [birth])}`)
        layers += 1
      }
      layers += want.length
    }
    expect(layers).toBeGreaterThan(2500)
  })

  it('holds each exact day once, says when a contact comes back, and marks the ruler of that year', () => {
    let hits = 0
    for (const { c, raw, tables, ko } of made) {
      if (!raw.view.sky) continue
      const about = describeCase(c)
      const facts = ref.readIndex(ko)
      const houses = ref.rawHouses(tables)
      const { birthDate } = c.person
      const want = ref
        .rawTransits(tables)
        .filter((h) => h.ymd >= birthDate)
        .sort((a, b) => a.ymd.localeCompare(b.ymd))
        .map((h, i, all) => {
          const ruler = houses.find((x) => x.age === ref.ageOnDay(birthDate, h.ymd))?.ruler
          const star = (b: string) => (b === ruler ? `${b}*` : b)
          const again = all
            .slice(0, i)
            .some((x) => x.body === h.body && x.target === h.target && x.aspect === h.aspect)
          return `${h.ymd} ${star(h.body)}-${star(h.target)} ${h.aspect}${again ? ' 다시' : ''}`
        })
      const got = facts
        .filter((f) => /^[^ ]+-[^ ]+ (합|육분|사각|삼각|대립)( 다시)?$/.test(f.text))
        .map((f) => `${f.from} ${f.text}`)
      expect([...got].sort(), about).toEqual([...want].sort())
      hits += got.length
      const first = facts.filter((f) => f.text.startsWith('프로펙션 '))
      for (const f of first) {
        const age = ref.ageOnDay(birthDate, f.from)
        const x = houses.find((h) => h.age === age)!
        expect(f.text, about).toBe(`프로펙션 ${x.house}, 주인 ${x.ruler}`)
        expect(ref.ageOnDay(birthDate, f.through), about).toBe(age)
        expect(ref.ageOnDay(birthDate, next(f.through)), about).toBe(age + 1)
        if (age) expect(ref.ageOnDay(birthDate, next(f.from, -1)), about).toBe(age - 1)
      }
      const milestones = ref
        .milestonesOf(raw)
        .filter((m) => m.last >= sinceOf(raw) && m.from <= `${lastYear({ raw, tables })}-12-31`)
        .map((m) => `${m.from} ${m.name}${m.last === m.from ? '' : `(마지막 ${m.last})`}`)
      expect(
        facts
          .filter(
            (f) =>
              (/회귀|왕성 (사각|대립)(\(마지막 [\d-]+\))?$/.test(f.text) &&
                !f.text.includes('-')) ||
              /\(마지막 /.test(f.text)
          )
          .map((f) => `${f.from} ${f.text}`)
          .sort(),
        about
      ).toEqual(milestones.sort())
    }
    expect(hits).toBeGreaterThan(5000)
  })

  it('puts every fact on the page where it begins, in the order of the days', () => {
    for (const { c, ko, en } of made)
      for (const lang of ['ko', 'en'] as const) {
        const facts = ref.readIndex(lang === 'ko' ? ko : en)
        const about = `${lang} ${describeCase(c)}`
        for (const f of facts) {
          if (f.page !== 'running')
            expect(f.from.startsWith(f.page), `${about} ${f.text}`).toBe(true)
          expect(f.through >= f.from, about).toBe(true)
        }
        const texts = facts.map((f) => `${f.from} ${f.text}`)
        expect(new Set(texts).size, about).toBe(texts.length)
        // The same facts in both languages.
        if (lang === 'en')
          expect(
            facts.map((f) => [f.page, f.from, f.through]),
            about
          ).toEqual(ref.readIndex(ko).map((f) => [f.page, f.from, f.through]))
      }
  })

  it('judges nothing, counts nothing and keeps to one language', () => {
    for (const one of made) {
      const { c } = one
      const [ko, en] = [one.ko.join('\n'), one.en.join('\n')]
      const about = describeCase(c)
      expect(ko.match(JUDGING.ko)?.[0], about).toBeUndefined()
      expect(en.match(JUDGING.en)?.[0], about).toBeUndefined()
      expect(ko, about).not.toMatch(/undefined|null|NaN|[a-zA-Z]{2,}/)
      expect(en, about).not.toMatch(/undefined|null|NaN|[가-힣]/)
      expect(ko.startsWith('[시기 색인, '), about).toBe(true)
      expect(en.startsWith('[PERIOD INDEX, '), about).toBe(true)
    }
  })

  it('has only what can be calculated for this person', () => {
    const seen = { noTime: 0, noSex: 0, saju: 0, astro: 0, friend: 0 }
    for (const { c, raw, ko } of made) {
      const text = ko.slice(3).join('\n')
      const about = describeCase(c)
      const { person } = c
      if (person.birthTimeUnknown) {
        seen.noTime += 1
        expect(text, about).not.toMatch(/프로펙션|유년|대한|\*|상승점|중천점|시지|-달/)
      }
      if (!person.sex) {
        seen.noSex += 1
        expect(text, about).not.toMatch(/대운|대한/)
      }
      if (!raw.view.sky) {
        seen.saju += 1
        expect(text, about).not.toMatch(/성|하우스|궁/)
      }
      if (!raw.view.saju) {
        seen.astro += 1
        expect(text, about).not.toMatch(/세운|대운|궁|[간지] /)
      }
      if (!raw.view.who.love) {
        seen.friend += 1
        expect(text, about).not.toMatch(/부부/)
      }
    }
    for (const [kind, count] of Object.entries(seen)) expect(count, kind).toBeGreaterThan(5)
  })

  it('calls nothing running that is over, and says that a cell shows only what begins', async () => {
    // On 5 February 2027 the year 丙午 ended the day before, and her house of the birthday in August.
    const raw = await load(born('1993-08-17', '23:40', 'female'), '2027-02-05T03:00:00Z')
    for (const [lang, label, cell] of [
      ['ko', '2026-07 전에 시작한 것', "'-'뿐인 칸은 그달에 시작하는 것이 없음"],
      ['en', 'begun before 2026-07', "a cell with only '-': nothing begins in that month"],
    ] as const) {
      const lines = linesOf(raw, lang)
      expect(page(lines, label)).toContain('2026-02-04~2027-02-03 ')
      expect(lines.join('\n')).not.toMatch(/이어지는 것 \||running \|/)
      expect(lines[0]).toContain(cell)
    }
  })

  it('names in the heading what it leaves out, and until when the transits are counted', async () => {
    const lines = linesOf(await load(born('1991-04-27', '06:20', 'female'), '2026-12-31T03:00:00Z'))
    const head = lines.slice(0, 3).join('\n')
    expect(head).toContain('2027-12 뒤에 시작하는 월운과 유월')
    expect(head).toContain('2026-06~2036년')
    expect(head).toContain('트랜짓은 2026-06-28~2029-12-31만 셈')
    expect(head).toContain('합화')
    expect(lines.filter((l) => /^2028-\d\d \|/.test(l))).toEqual([])
    // The table of the couple ends in December of the next year: in December nothing is left out.
    const pair = await loadRawPerson(born('1991-04-27', '06:20', 'female'), {
      now: new Date('2026-12-31T03:00:00Z'),
      sources: BOTH,
      ziwei: true,
      evidence: 2,
      monthsThrough: 1,
    })
    expect(linesOf(pair).slice(0, 3).join('\n')).not.toContain('뒤에 시작하는 월운')
  })

  it('sends nobody to a table that this person does not have, and forgets none', () => {
    const NAMED: ReadonlyArray<readonly [string, (t: RawTable) => boolean]> = [
      ['월운', (t) => t.name === 'months'],
      ['유월', (t) => t.name === 'ziwei months'],
      ['일진', (t) => t.name === 'days'],
      ['십이운성', (t) => t.name === 'months'],
      ['사화가 붙는 별', (t) => t.name === 'ziwei years'],
      ['소한', (t) => t.name === 'ziwei years' && !t.text.endsWith(' | -')],
      ['목성과 토성이 지나는 하우스', (t) => t.name === 'years' && t.text.includes('목성')],
      ['솔라 리턴', (t) => t.name === 'solar return'],
      ['프로그레션', (t) => t.name.startsWith('progressions')],
    ]
    for (const { c, tables, ko } of made) {
      const left = ko[2].split('표에만 있음: ')[1] ?? ''
      for (const [name, there] of NAMED)
        expect(left.includes(name), `${describeCase(c)} ${name}`).toBe(tables.some(there))
    }
  })

  it('says nothing of a part that could not be calculated this time', async () => {
    const raw = await load(born('1991-04-27', '06:20', 'female'), '2026-12-31T03:00:00Z')
    const lines = linesOf({ ...raw, contacts: null, ziwei: null })
    expect(lines.join('\n')).not.toMatch(/트랜짓|유월|유년|대한|\*/)
    // The returns of a lifetime are calculated apart: they stay, in the row of their year.
    expect(page(lines, '2026') ?? page(lines, '2026-06 전에 시작한 것')).toContain('목성 회귀')
    expect(page(lines, '2027-06')).toMatch(/^2027-06 \| 06-06~07-06 병오 [^|]+$/)
  })

  it('is only in the version that asks for it, and the check of the tables finds it', async () => {
    const person = born('1991-04-27', '06:20', 'female')
    for (const evidence of [undefined, 0, 1, 2] as const) {
      const now = '2026-12-31T03:00:00Z'
      const raw = await load(person, now, { evidence })
      for (const lang of ['ko', 'en'] as const) {
        const { tables } = writeRawPerson(raw, lang)
        const own = tables.filter((t) => t.name === 'timing')
        expect(own).toHaveLength(evidence === 2 ? 1 : 0)
        expect(tables.some((t) => /PERIOD INDEX|시기 색인/.test(t.text))).toBe(evidence === 2)
      }
    }
    for (const { c, raw, text } of made) {
      const sources = { saju: !!raw.view.saju, astro: !!raw.view.sky }
      const needs = personNeeds(c.person, { ...c, sources, ziwei: true, evidence: 2, lang: 'ko' })
      const own = needs.filter((n) => n.table === 'timing')
      expect(own).toHaveLength(1)
      expect(gapsIn(own, text), describeCase(c)).toEqual([])
    }
  })

  it('keeps two people apart: each index is that person alone', async () => {
    const [a, b] = [
      born('1991-04-27', '06:20', 'female'),
      born('1984-02-29', '14:40', 'male', NEW_YORK),
    ]
    const now = new Date('2026-12-31T03:00:00Z')
    const input = coupleInput({
      a: { person: a, now, viewerTimeZone: a.timeZone },
      b: { person: b, now, viewerTimeZone: a.timeZone },
      relation: 'lover',
      now,
      viewerTimeZone: a.timeZone,
    })
    const raw = await loadCoupleRaw(input, {
      now,
      viewerTimeZone: a.timeZone,
      sources: BOTH,
      ziwei: true,
      evidence: 2,
    })
    // The writer marks the second person itself.
    const shown = { a: raw.a, b: { ...raw.b, second: true as const } }
    for (const lang of ['ko', 'en'] as const) {
      const { tables } = writeCoupleRaw(raw, lang)
      for (const who of ['a', 'b'] as const) {
        const own = tables.filter((t) => t.name === `${who.toUpperCase()} timing`)
        expect(own).toHaveLength(1)
        expect(own[0].text).toBe(
          timingTable(shown[who], lang).join('\n').replace(/^\[/, `[{${who.toUpperCase()}}: `)
        )
      }
    }
    // How to read it is said once; what each cell holds and what is left out is each person's own.
    const [first, second] = [timingTable(shown.a, 'ko'), timingTable(shown.b, 'ko')]
    expect(first[0]).toContain('여러 체계가 같은 때에 있다고 더 확실한 것이 아님')
    expect(second[0]).toBe(
      '[시기 색인, 2026-06~2036년] 읽는 법은 앞사람의 색인과 같음. 월운과 세운끼리 만나는 것은 달력의 일이라 두 사람에게 같음: 거기에만 적음'
    )
    expect(second[1]).toBe(first[1].replace('; 세운과 만나는 것', ''))
    // What a month and its year share is the calendar's: once for the two, not once under each name.
    const shared = (lines: string[]) =>
      lines.filter((l) => /^\d{4}-\d\d \|/.test(l) && l.includes('; 세운 ')).length
    expect(shared(first)).toBeGreaterThan(5)
    expect(shared(second)).toBe(0)
    expect(first[2]).toContain('. 합은 만남만 적음(합화 조건은 확인하지 않음). ')
    expect(second[2]).toBe(first[2].replace('합은 만남만 적음(합화 조건은 확인하지 않음). ', ''))
    expect(timingTable(shown.b, 'en')[0]).toBe(
      "[PERIOD INDEX, 2026-06~2036] Read it like the first person's. What month and year pairs meet in each other is the calendar's, the same for both: it stands only there"
    )
    // One clock for both: the solar months of the two begin on the same days.
    const days = (who: 'a' | 'b') =>
      ref
        .readIndex(timingTable(shown[who], 'ko'))
        .filter((f) => /^\S\S \S+\/\S+: |^세운/.test(f.text))
        .map((f) => f.from)
    expect(days('a')).toEqual(days('b'))
  })
})
