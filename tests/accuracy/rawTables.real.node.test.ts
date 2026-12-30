/**
 * The raw tables of one person (src/lib/destiny/rawTables) are right and say the same in both languages.
 * Every row of a year, a month, a day and a ten-year cycle is compared with pillars, solar terms, ten gods,
 * stages and relations worked out without the engine (lib/sheetRef.ts, lib/rawText.ts), the sky with planet
 * places read straight from the tables (lib/sky.ts); the Korean rows are put into English word for word and
 * must be the English rows.
 *
 * @vitest-environment node
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const sky = await import('./lib/sky')
const scan = await import('./lib/scan')
const ref = await import('./lib/sajuRef')
const { pairKinds, TRINES } = await import('./lib/relationRef')
const { birthMsOf, pillarsRef } = await import('./lib/sheetRef')
const { sheetCases, describeCase } = await import('./lib/sheetPeople')
const { degreesOf, factsOf, mainStemOf, periodCells, relationsOf, rowInEnglish, tenGod } =
  await import('./lib/rawText')
const { buildRawTables, rawBirthStamp, writeRawPerson } =
  await import('@/lib/destiny/rawTables/person')
const { loadRawPerson } = await import('@/lib/destiny/rawTables/load')
const { buildRawExtras, extraTables, loadForExtras, wantedFor } =
  await import('@/lib/destiny/rawTables/extras')
const { logger } = await import('@/lib/logger')
type SheetCase = import('./lib/sheetPeople').SheetCase
type RawTables = import('@/lib/destiny/rawTables/person').RawTables

const MODES = {
  both: { saju: true, astro: true },
  saju: { saju: true, astro: false },
  astro: { saju: false, astro: true },
} as const
type Mode = keyof typeof MODES
/** Characters of birth and today together, a little over the longest seen. */
const MOST: Record<Mode, Record<'ko' | 'en', number>> = {
  both: { ko: 19000, en: 36000 },
  saju: { ko: 14500, en: 29000 },
  astro: { ko: 8000, en: 11000 },
}

interface Made {
  c: SheetCase
  mode: Mode
  ko: RawTables
  en: RawTables
  /** The day of the question, where the visitor is. */
  today: string
  young: boolean
  housed: boolean
}
const made: Made[] = []
const about = ({ mode, c }: Made) => `${mode} ${describeCase(c)}`
const table = (t: RawTables, name: string): string[] =>
  t.tables.find((x) => x.name === name)?.text.split('\n') ?? []
const rows = (t: RawTables, name: string) => table(t, name).slice(1)
const textOf = (t: RawTables) => `${t.birth}\n\n${t.today}`
/** The moment of the question and others of the same day, where the visitor is. */
const sameDay = (c: SheetCase): Date[] => {
  const day = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(d)
  return [0, 1 / 60, 3, 9, -5]
    .map((h) => new Date(c.now.getTime() + h * 3_600_000))
    .filter((d) => day(d) === day(c.now))
}
/** The birth letters, worked out without the engine. */
const natalOf = (c: SheetCase): Record<string, string> => {
  const { hour, ...rest } = pillarsRef(c)
  return c.person.birthTimeUnknown ? rest : { ...rest, hour }
}

describeRealEphemeris('raw tables of one person', () => {
  const errors = vi.spyOn(logger, 'error')
  const warnings = vi.spyOn(logger, 'warn')
  beforeAll(async () => {
    const cases = sheetCases(32, 20281)
    for (const [i, c] of cases.entries())
      for (const mode of Object.keys(MODES) as Mode[]) {
        if (mode !== 'both' && i % 3) continue
        const raw = await loadRawPerson(c.person, { ...c, sources: MODES[mode] })
        const { today, who } = raw.view
        const housed = mode !== 'saju' && !c.person.birthTimeUnknown && !c.person.birthCityUnknown
        const [ko, en] = (['ko', 'en'] as const).map((lang) => writeRawPerson(raw, lang))
        made.push({ c, mode, ko, en, today, young: who.young, housed })
      }
  }, 180_000)

  it('drops no line, and only the tables of the systems that were asked for are there', () => {
    expect(errors).not.toHaveBeenCalled()
    expect(warnings).not.toHaveBeenCalled()
    const SAJU = ['natal', 'cycles', 'months', 'days']
    const SKY = ['chart', 'returns', 'progressions', 'progressions now', 'transits']
    const HOUSED = ['yearly house', 'solar return']
    for (const m of made) {
      const names = m.ko.tables.map((t) => t.name)
      const has = (xs: string[]) => xs.filter((x) => names.includes(x))
      const saju = m.c.person.sex ? SAJU : SAJU.filter((x) => x !== 'cycles')
      expect(has(SAJU), about(m)).toEqual(m.mode === 'astro' ? [] : saju)
      expect(has(SKY), about(m)).toEqual(m.mode === 'saju' ? [] : SKY)
      expect(has(HOUSED), about(m)).toEqual(m.housed ? HOUSED : [])
      expect(names.includes('years'), about(m)).toBe(m.mode !== 'astro' || m.housed)
    }
  })

  it('says the same in Korean and in English, row by row', () => {
    const LETTERED = new Set(['cycles'])
    const WORD_BY_WORD = [
      ...['cycles', 'years', 'months', 'days', 'progressions', 'progressions now'],
      ...['yearly house', 'solar return', 'transits'],
    ]
    let read = 0
    for (const m of made) {
      const names = (t: RawTables) => t.tables.map((x) => x.name).filter((x) => x !== 'legend')
      expect(names(m.en), about(m)).toEqual(names(m.ko))
      for (const name of names(m.ko)) {
        const [ko, en] = [table(m.ko, name), table(m.en, name)]
        expect(en.length, `${about(m)} ${name}`).toBe(ko.length)
        if (name === 'head' || name === 'today') continue
        ko.forEach((line, i) => {
          expect(en[i].split(' | ').length, line).toBe(line.split(' | ').length)
          if (i) expect(factsOf(en[i]), line).toEqual(factsOf(line))
        })
        if (WORD_BY_WORD.includes(name))
          ko.slice(1).forEach((line, i) => {
            read++
            expect(rowInEnglish(line, LETTERED.has(name))).toBe(en[i + 1])
          })
        if (name === 'natal')
          ko.filter((l) => /^[연월일시]주: /.test(l)).forEach((line, i) =>
            expect(rowInEnglish(line, true)).toBe(en[i + 1])
          )
        if (name === 'chart') {
          const cut = (l: string) => l.replace(/^(?:하우스 시작|House cusps)\(?.*?\)?: /, '')
          ko.slice(1).forEach((line, i) => {
            const own = (l: string) => cut(l).replace(/^(?:각도|Aspects)[^:]*: /, '')
            expect(rowInEnglish(own(line))).toBe(own(en[i + 1]))
          })
        }
      }
      // What is not known, in the same order of facts.
      const [ko, en] = [rows(m.ko, 'head'), rows(m.en, 'head')]
      ko.forEach((line, i) => expect(factsOf(en[i]).sort()).toEqual(factsOf(line).sort()))
    }
    expect(read).toBeGreaterThan(5000)
  })

  it('every year, month, day and cycle is there once and equals the textbook', () => {
    for (const m of made.filter((x) => x.mode !== 'astro')) {
      const { person } = m.c
      const natal = natalOf(m.c)
      const same = (pair: string, cells: string[], where: string) => {
        const want = periodCells(pair, natal, { young: m.young })
        const [gods, stage, spirit, relations] = cells
        expect(
          { gods, stage, spirit, relations: relationsOf(relations) },
          `${where} ${about(m)}`
        ).toEqual(want)
      }
      const born = Number(person.birthDate.slice(0, 4))
      const thisYear = Number(m.today.slice(0, 4))

      const years = rows(m.en, 'years').map((l) => l.split(' | '))
      const last = Math.max(born + 90, thisYear + 5)
      expect(years.map(([y]) => y)).toEqual(
        Array.from({ length: last - born + 1 }, (_, i) => `${born + i} age ${i}`)
      )
      years.forEach(([head, pair, ...cells], i) => {
        expect(pair, head).toBe(ref.yearPillar(born + i))
        same(pair, cells, head)
      })

      const months = rows(m.en, 'months').map((l) => l.split(' | '))
      expect(months[0][0].slice(0, 10) <= m.today).toBe(true)
      expect(months[0][0].slice(11) >= m.today).toBe(true)
      expect(months.at(-1)![0].slice(11) >= `${thisYear + 2}-12-31`).toBe(true)
      expect(months.at(-1)![0].slice(0, 10) <= `${thisYear + 2}-12-31`).toBe(true)
      months.forEach(([dates, pair, ...cells], i) => {
        const [from, through] = dates.split('~')
        if (i) expect(from).toBe(sky.addDaysYmd(months[i - 1][0].slice(11), 1))
        for (const day of [from, through])
          expect(ref.monthPillarOn(day, person.timeZone), `${day} ${about(m)}`).toBe(pair)
        same(pair, cells, dates)
      })

      const days = rows(m.en, 'days').map((l) => l.split(' | '))
      expect(days).toHaveLength(40)
      days.forEach(([date, pair, ...cells], i) => {
        const ymd = sky.addDaysYmd(m.today, i)
        expect(date).toBe(`${ymd} ${ref.weekdayOf(ymd)}`)
        expect(pair, date).toBe(sky.dayPillarByAnchor(ymd))
        same(pair, cells, date)
      })

      const cycles = rows(m.en, 'cycles').map((l) => l.split(' | '))
      expect(cycles.length > 0).toBe(!!person.sex)
      cycles.forEach(([ages, dates, pair, ...cells], i) => {
        const [from, through] = dates.split('~')
        expect(ages).toBe([from, through].map((d) => ref.ageOn(person.birthDate, d)).join('~'))
        if (i) expect(from).toBe(sky.addDaysYmd(cycles[i - 1][1].slice(11), 1))
        // Forward for a man born in a yang year or a woman in a yin year.
        const yang = ref.STEMS.indexOf(natal.year[0]) % 2 === 0
        const step = yang === (person.sex === 'male') ? 1 : -1
        const luck = sky.pillarOfIndex(sky.sexagenaryIndex(natal.month) + step * (i + 1))
        expect(pair.slice(0, 2), ages).toBe(luck)
        same(luck, cells, ages)
      })
      if (person.sex) expect(Number(cycles.at(-1)![1].slice(11, 15))).toBeGreaterThan(born + 90)
    }
  })

  it('the birth pillars, their ten gods and stages equal the textbook', () => {
    for (const m of made.filter((x) => x.mode !== 'astro')) {
      const natal = natalOf(m.c)
      const day = natal.day[0]
      const pillars = rows(m.en, 'natal').filter((l) => /^(?:year|month|day|hour): /.test(l))
      expect(pillars.map((l) => l.split(':')[0])).toEqual(Object.keys(natal))
      for (const line of pillars) {
        const [head, gods, hidden, stage, spirit] = line.split(' | ')
        const [place, rest] = head.split(': ')
        const pair = natal[place]
        expect(rest.slice(0, 2), about(m)).toBe(pair)
        const want = periodCells(pair, natal, { young: m.young })
        const up = place === 'day' ? 'Day Master' : tenGod(day, pair[0])
        expect(gods).toBe(`${up} / ${tenGod(day, mainStemOf(pair[1]))}`)
        expect([stage, spirit]).toEqual([want.stage, want.spirit])
        for (const x of hidden.split(', ')) expect(x.slice(2)).toBe(tenGod(day, x[0]))
        expect(hidden).toContain(mainStemOf(pair[1]))
      }
    }
  })

  it('names every pair of birth letters that meets, and no other', () => {
    const SEASONS = ['寅卯辰', '巳午未', '申酉戌', '亥子丑']
    for (const m of made.filter((x) => x.mode !== 'astro')) {
      const natal = Object.entries(natalOf(m.c))
      const branches = natal.map(([, p]) => p[1])
      const three = [...TRINES.map((t) => t.group), ...SEASONS].filter((g) =>
        [...g].every((x) => branches.includes(x))
      )
      const want = natal.flatMap(([p, x], i) =>
        natal.slice(i + 1).flatMap(([q, y]) => {
          const group = TRINES.find((t) => t.group.includes(x[1]))!.group
          const half = x[1] !== y[1] && group.includes(y[1]) && [x[1], y[1]].includes(group[1])
          return [
            ...pairKinds(x[0], y[0], 'stem').map((k) => `${p} ${q} ${x[0]}${y[0]} ${k}`),
            ...[
              ...pairKinds(x[1], y[1], 'branch'),
              ...(half && !three.includes(group) ? ['half-trine'] : []),
            ].map((k) => `${p} ${q} ${x[1]}${y[1]} ${k}`),
          ]
        })
      )
      const line = rows(m.en, 'natal').at(-1)!
      const said = line.replace('Relations inside the chart: ', '')
      const all = said === '-' ? [] : said.split(', ').map((x) => x.replace(/ \([A-Z]\w+\)$/, ''))
      const isThree = (x: string) => / (?:season )?trine$/.test(x)
      expect(
        all.filter(isThree).map((x) => /[一-鿿]{3}/.exec(x)![0]),
        `${line} ${about(m)}`
      ).toHaveLength(three.length)
      const pairs = all.filter((x) => !isThree(x)).map((x) => x.replace('·', ' '))
      expect(pairs.sort(), `${line} ${about(m)}`).toEqual(want.sort())
    }
  })

  it('puts the best-known stars in the right place, and no other', async () => {
    // From the letter of the self: benefactor (two places), study, blade (yang letters only).
    const BY_SELF: Record<string, Record<string, string>> = {
      천을귀인: { 甲戊庚: '丑未', 乙己: '子申', 丙丁: '亥酉', 壬癸: '卯巳', 辛: '寅午' },
      문창: {
        ...{ 甲: '巳', 乙: '午', 丙戊: '申', 丁己: '酉' },
        ...{ 庚: '亥', 辛: '子', 壬: '寅', 癸: '卯' },
      },
      양인살: { 甲: '卯', 丙戊: '午', 庚: '酉', 壬: '子' },
    }
    const BY_DAY: Record<string, string> = {
      괴강살: '庚辰 庚戌 壬辰 壬戌 戊戌',
      백호살: '戊辰 丁丑 丙戌 乙未 甲辰 癸丑 壬戌',
    }
    let seen = 0
    for (const c of sheetCases(60, 88)) {
      const natal = natalOf(c)
      const t = await buildRawTables(c.person, { ...c, lang: 'ko', sources: MODES.saju })
      const lines = rows(t, 'natal').filter((l) => /^[연월일시]주: /.test(l))
      Object.entries(natal).forEach(([place, pair], i) => {
        const stars = lines[i].split(' | ')[5].split(', ')
        for (const [star, table] of Object.entries(BY_SELF)) {
          const at = Object.entries(table).find(([k]) => k.includes(natal.day[0]))?.[1] ?? ''
          const has = at.includes(pair[1])
          if (has) seen++
          expect(stars.includes(star), `${star} ${place} ${describeCase(c)}`).toBe(has)
        }
        if (place === 'day')
          for (const [star, days] of Object.entries(BY_DAY))
            expect(stars.includes(star), `${star} ${describeCase(c)}`).toBe(days.includes(pair))
      })
    }
    expect(seen).toBeGreaterThan(40)
  }, 60_000)

  it('the birth chart and its aspects are where the planets were', () => {
    for (const m of made.filter((x) => x.mode !== 'saju')) {
      const { birthTimeUnknown, birthDate } = m.c.person
      const at = birthMsOf(m.c)
      const chart = rows(m.en, 'chart')
      const place = new Map<string, number>()
      for (const line of chart.filter((l) => /^[A-Z][A-Za-z ]+: [A-Z][a-z]+ \d+°/.test(l))) {
        const [head, house] = line.split(' | ')
        const [name, where] = head.split(': ')
        const body = name === 'North Node' ? 'True Node' : name
        if (name === 'Ascendant') {
          place.set(name, degreesOf(where))
          place.set('Midheaven', degreesOf(house))
          continue
        }
        if (name === 'Moon' && birthTimeUnknown) {
          const ends = where.split(' ~ ').map(degreesOf)
          ;['00:00', '23:59'].forEach((hm, i) => {
            const lon = sky.lonAt('Moon', sky.wallToMs(birthDate, hm, m.c.person.timeZone))
            expect(Math.abs(sky.signedArc(ends[i], lon)), about(m)).toBeLessThan(0.03)
          })
          continue
        }
        place.set(name, degreesOf(where))
        const off = sky.signedArc(place.get(name)!, sky.lonAt(body, at))
        expect(Math.abs(off), `${name} ${about(m)}`).toBeLessThan(0.03)
      }
      expect(place.size).toBe(11 + (m.housed ? 2 : 0) - (birthTimeUnknown ? 1 : 0))
      const aspects = chart.find((l) => l.startsWith('Aspects'))!.replace(/^[^:]+: /, '')
      for (const x of aspects.split(', ')) {
        const [, pair, kind, orb] = /^(.+) (\w+) ([\d.]+)$/.exec(x)!
        const [a, b] = pair.split('-').map((n) => place.get(n)!)
        const off = Math.abs(Math.abs(sky.signedArc(a, b)) - scan.ASPECT_ANGLE[kind])
        expect(Math.abs(off - Number(orb)), `${x} ${about(m)}`).toBeLessThan(0.1)
      }
      if (!m.housed) continue
      const cusps = [...chart.find((l) => l.startsWith('House cusps'))!.matchAll(/\d+ (\S+ \S+)/g)]
        .map((x) => degreesOf(x[1]))
        .slice(0, 12)
      expect(cusps).toHaveLength(12)
      for (const line of chart.filter((l) => / \| house \d+ \| /.test(l))) {
        const house = Number(/house (\d+)/.exec(line)![1])
        const [from, to] = [cusps[house - 1], cusps[house % 12]]
        const into = (degreesOf(line) - from + 360) % 360
        expect(into <= ((to - from + 360) % 360) + 0.02 || into > 359.98, line).toBe(true)
      }
    }
  })

  it('progressions, the yearly house and the exact days equal the sky', () => {
    const FASTEST: Record<string, number> = {
      ...{ Jupiter: 0.25, Saturn: 0.14, Uranus: 0.07, Neptune: 0.05, Pluto: 0.05 },
    }
    for (const m of made.filter((x) => x.mode !== 'saju')) {
      const { person } = m.c
      const at = birthMsOf(m.c)
      for (const line of [...rows(m.en, 'progressions'), ...rows(m.en, 'progressions now')]) {
        const [age, moon, sun] = line.split(' | ')
        const target = Date.parse(`${ref.civilBirthday(person.birthDate, Number(age))}T12:00:00Z`)
        const off = (body: string, cell: string) =>
          Math.abs(sky.signedArc(degreesOf(cell), scan.progressedLon(body, at, target)))
        expect(off('Sun', sun), `${line} ${about(m)}`).toBeLessThan(0.03)
        if (!person.birthTimeUnknown)
          expect(off('Moon', moon), `${line} ${about(m)}`).toBeLessThan(0.1)
      }
      expect(rows(m.en, 'progressions').map((l) => Number(l.split(' ')[0]))).toEqual(
        Array.from({ length: 19 }, (_, i) => i * 5)
      )

      const chart = rows(m.en, 'chart')
      const natal = (name: string) => {
        const line = chart.find((l) => l.includes(`${name}: `))!
        return degreesOf(line.slice(line.indexOf(`${name}: `)))
      }
      const lords = rows(m.en, 'yearly house')
      expect(lords).toHaveLength(m.housed ? 16 : 0)
      for (const line of lords) {
        const [age, house, sign] = line.split(' | ')
        expect(house).toBe(`house ${(Number(age) % 12) + 1}`)
        expect(sign).toBe(sky.signOf(natal('Ascendant') + 30 * (Number(age) % 12)))
      }

      const [first, through] = [m.today, `${Number(m.today.slice(0, 4)) + 3}${m.today.slice(4)}`]
      let days = 0
      for (const line of rows(m.en, 'transits')) {
        const [body, all] = line.split(/: (.*)/)
        // A planet that reaches nothing has its row too.
        for (const x of all === '-' ? [] : all.split(' / ')) {
          const [, target, kind, dates] = /^(.+) (\w+) (\d{4}.*)$/.exec(x)!
          for (const ymd of dates.split(', ')) {
            days++
            expect(ymd >= first && ymd <= through, `${x} ${about(m)}`).toBe(true)
            const noon = sky.wallToMs(ymd, '12:00', person.timeZone)
            const near = scan
              .aspectPoints(natal(target), scan.ASPECT_ANGLE[kind])
              .map((p) => Math.abs(sky.signedArc(sky.lonAt(body, noon), p)))
            // Half a day of its fastest motion, and the minute the table rounds to.
            expect(Math.min(...near), `${body} ${x} ${about(m)}`).toBeLessThan(
              FASTEST[body] / 2 + 0.02
            )
          }
        }
      }
      expect(days, about(m)).toBeGreaterThan(5)
    }
  })

  it('no exact day of Jupiter or Saturn to the birth Sun is missing', () => {
    for (const m of made.filter((x) => x.mode === 'both').slice(0, 12)) {
      const { person } = m.c
      const [from] = scan.civilDay(m.today, person.timeZone)
      const sun = sky.lonAt('Sun', birthMsOf(m.c))
      for (const body of ['Jupiter', 'Saturn']) {
        const line = rows(m.en, 'transits').find((l) => l.startsWith(`${body}: `)) ?? ''
        const shown = [...line.matchAll(/Sun \w+ ([\d, -]+)/g)].flatMap((x) =>
          x[1].trim().split(', ')
        )
        const want = Object.values(scan.ASPECT_ANGLE).flatMap((angle) =>
          scan.exactInstants(
            body,
            sun,
            angle,
            from + sky.DAY_MS,
            from + 1094 * sky.DAY_MS,
            sky.DAY_MS
          )
        )
        for (const ms of want) {
          const ok = scan.acceptableDays(ms, person.timeZone)
          expect(
            ok.some((d) => shown.includes(d)),
            `${body} ${ok[0]} ${about(m)}`
          ).toBe(true)
        }
      }
    }
  })

  it('has clean text: values only, no place, the length as measured', () => {
    for (const m of made) {
      const [ko, en] = [textOf(m.ko), textOf(m.en)]
      for (const text of [ko, en]) {
        expect(text, about(m)).not.toMatch(/undefined|\bnull\b|NaN|\[object|Infinity|\{|\}/)
        expect(text, about(m)).not.toMatch(/ {2}|\n{3}|: ?$|\| ?$|\(\)|, ,/m)
        expect(text, about(m)).not.toMatch(/latitude|longitude|위도|경도|time ?zone|시간대/i)
        expect(text).not.toContain(m.c.person.timeZone)
        expect(text).not.toContain(m.c.person.timeZone.split('/')[1].replace('_', ' '))
        expect(text).not.toContain(String(Math.abs(m.c.person.longitude)))
      }
      expect(en, about(m)).not.toMatch(/[가-힣]/)
      expect(ko.replace(/~/g, ''), about(m)).not.toMatch(/[A-Za-z]/)
      // Nothing of our own: no advice and no verdict.
      expect(en).not.toMatch(
        /\b(?:good|bad|hard|easy|better|best|worst|lucky|unlucky|careful|avoid|should|try|great)\b/i
      )
      expect(ko).not.toMatch(/좋|나쁘|나쁜|힘든|힘들|조심|주의|하세요|세요|추천|행운/)
      expect(ko.length, about(m)).toBeLessThan(MOST[m.mode].ko)
      expect(en.length, about(m)).toBeLessThan(MOST[m.mode].en)
    }
  })

  it('unknown birth time: nothing that needs it, and one line says what may change', () => {
    const some = made.filter((m) => m.c.person.birthTimeUnknown)
    expect(some.length).toBeGreaterThan(5)
    for (const m of some) {
      const [head, ...tables] = textOf(m.en).split('\n\n')
      const lines = head.split('\n')
      expect(lines[1], about(m)).toMatch(/^Birth time unknown: no /)
      if (m.mode !== 'astro') {
        expect(lines[1]).toContain('hour pillar')
        expect(lines[1]).toMatch(/Strength(?: and|, ) ?structure .*may change with the hour/)
      }
      expect(tables.join('\n')).not.toMatch(
        /\bhour\b|\bhouse|Ascendant|Midheaven|SOLAR|PROFECTION/i
      )
      if (m.mode !== 'saju') expect(table(m.en, 'chart').join('\n')).toMatch(/^Moon: .+ ~ .+/m)
    }
  })

  it('unknown birth time: each table of dates says how far its own dates can be off', () => {
    const MARGINS = {
      ko: { cycles: '두 달까지 다를 수 있음', transits: '며칠에서 몇 주까지 다를 수 있음' },
      en: { cycles: 'up to two months earlier', transits: 'can differ by days or a few weeks' },
    }
    for (const m of made)
      for (const lang of ['ko', 'en'] as const)
        for (const [name, margin] of Object.entries(MARGINS[lang])) {
          const at = m[lang].tables.filter((t) => t.text.includes(margin)).map((t) => t.name)
          const has = m.c.person.birthTimeUnknown && table(m[lang], name).length > 0
          expect(at, `${name} ${about(m)}`).toEqual(has ? [name] : [])
          if (has) expect(table(m[lang], name)[0]).toContain(margin)
        }
  })

  it('the elements are the letters counted, with what is a lot and what is little beside them', () => {
    let read = 0
    for (const m of made.filter((x) => x.mode !== 'astro')) {
      const letters = Object.entries(natalOf(m.c))
        .filter(([place]) => place !== 'time' || !m.c.person.birthTimeUnknown)
        .flatMap(([, pair]) => [ref.ELEMENT_OF_STEM[pair[0]], ref.ELEMENT_OF_BRANCH[pair[1]]])
      const count = (name: string) => letters.filter((x) => x === name).length
      const line = rows(m.en, 'natal').find((l) => l.startsWith('Elements counted'))!
      expect(line).toMatch(/^Elements counted \(3 or more is a lot, 1 is little\): Wood \d/)
      for (const [, name, n] of line.matchAll(/(Wood|Fire|Earth|Metal|Water) (\d)/g))
        expect(Number(n), `${name} ${about(m)}`).toBe(count(name))
      expect(rows(m.ko, 'natal').join('\n')).toMatch(/\n오행\(3 이상이면 많고 1이면 적음\): 목 \d/)
      read++
    }
    expect(read).toBeGreaterThan(20)
  })

  it('unknown birth time: the pillars and helpful elements of every other hour are in that line', async () => {
    const unknown = sheetCases(200, 77).filter((c) => c.person.birthTimeUnknown)
    let changed = 0
    for (const c of unknown.slice(0, 40)) {
      const tables = await buildRawTables(c.person, { ...c, lang: 'en', sources: MODES.saju })
      const line = table(tables, 'head')[1]
      const changes = [
        ...line.matchAll(/he (\w+) pillar is (\S\S) if born (before|at) (\d\d:\d\d)/g),
      ].map(([, place, pair, when, at]) => ({ place, pair, before: when === 'before', at }))
      if (changes.length) changed++
      const noon = pillarsRef(c, '12:00')
      const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3))
      for (let i = 0; i < 96; i++) {
        const hm = `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`
        if (changes.some((x) => Math.abs(minutes(x.at) - minutes(hm)) <= 2)) continue
        const there = pillarsRef(c, hm)
        for (const p of ['year', 'month', 'day'] as const) {
          const hit = changes.find((x) => x.place === p && (x.before ? hm < x.at : hm >= x.at))
          expect(hit?.pair ?? noon[p], `${p} at ${hm}, ${describeCase(c)}`).toBe(there[p])
        }
      }
      const natal = table(tables, 'natal').find((l) => l.startsWith('Helpful element'))!
      const one = /^Helpful element: (\w+) \(/.exec(natal)?.[1]
      const listed = /that come up: ([^)]+)\)/.exec(line)?.[1].split(', ')
      const helpful = listed ?? [one!]
      // Any of the five: then the table does not name the one of noon.
      expect(!one, natal).toBe(helpful.length === 5)
      for (const hour of ['00', '06', '10', '14', '18', '22']) {
        const person = { ...c.person, birthTime: `${hour}:30`, birthTimeUnknown: false }
        const there = await buildRawTables(person, { ...c, lang: 'en', sources: MODES.saju })
        const other = /^Helpful element: (\w+)/m.exec(there.birth)![1]
        expect(helpful, `${hour}:30 ${describeCase(c)}`).toContain(other)
      }
    }
    expect(changed).toBeGreaterThan(8)
  }, 90_000)

  it('under 18: no star that is only about love and marriage', () => {
    const LOVE = { ko: /도화|년살|홍염|고신|과숙/, en: /Peach|Year Star|Red Charm|Widow|Lone/i }
    const saju = made.filter((m) => m.mode !== 'astro')
    const [young, grown] = [saju.filter((m) => m.young), saju.filter((m) => !m.young)]
    expect(young.length).toBeGreaterThan(3)
    for (const m of young) {
      expect(textOf(m.ko), about(m)).not.toMatch(LOVE.ko)
      expect(textOf(m.en), about(m)).not.toMatch(LOVE.en)
    }
    expect(grown.some((m) => LOVE.en.test(textOf(m.en)))).toBe(true)
  })

  it('the same day gives the same bytes, and the birth part stays while its stamp stays', async () => {
    let moved = 0
    for (const c of sheetCases(8, 77)) {
      const opts = { ...c, sources: MODES.both, lang: 'ko' as const }
      const one = await buildRawTables(c.person, opts)
      // The provider keeps the text of the first question for the later ones of the day: every byte counts.
      for (const now of sameDay(c))
        expect(await buildRawTables(c.person, { ...opts, now })).toEqual(one)
      const later = { ...opts, now: new Date(c.now.getTime() + 40 * sky.DAY_MS) }
      if (rawBirthStamp(c.person, later) !== rawBirthStamp(c.person, opts)) continue
      moved++
      const next = await buildRawTables(c.person, later)
      expect(next.birth, describeCase(c)).toBe(one.birth)
      expect(next.today).not.toBe(one.today)
    }
    expect(moved).toBeGreaterThan(4)
  })
})

describeRealEphemeris('rows a question adds to the raw tables', () => {
  const person: SheetCase['person'] = {
    birthDate: '1996-07-31',
    birthTime: '12:15',
    birthTimeUnknown: false,
    birthCityUnknown: false,
    sex: 'female',
    timeZone: 'Asia/Seoul',
    latitude: 35.23,
    longitude: 128.68,
  }
  const c: SheetCase = {
    person,
    now: new Date('2026-12-26T03:00:00Z'),
    viewerTimeZone: 'Asia/Seoul',
  }
  const ask = async (texts: string[], over: Partial<Parameters<typeof buildRawExtras>[1]> = {}) => {
    const { text, missing } = await buildRawExtras(over.sources ? person : c.person, {
      ...c,
      texts,
      lang: 'en',
      sources: MODES.both,
      ...over,
    })
    expect(missing, texts.join()).toEqual([])
    return text
  }
  afterEach(() => vi.restoreAllMocks())
  const block = (text: string, head: string) =>
    text
      .split('\n\n')
      .map((b) => b.replace(/^More of the data[^\n]*\n/, '').split('\n'))
      .find((b) => b[0].startsWith(`[${head}`))
      ?.slice(1) ?? []
  const luck = (line: string) => line.split(' | ')

  it('a year brings its month rows, a month its day rows, a day its row', async () => {
    const natal = natalOf(c)
    const check = (cells: string[]) => {
      const [pair, gods, stage, spirit, relations] = cells
      expect({ gods, stage, spirit, relations: relationsOf(relations) }).toEqual(
        periodCells(pair, natal)
      )
    }
    const year = await ask(['How will my 2033 look?'])
    const months = block(year, 'MONTHS').map(luck)
    expect(months[0][0] <= '2033-01-01~' && months.at(-1)![0].slice(11) >= '2033-12-31').toBe(true)
    months.forEach(([dates, ...cells], i) => {
      if (i) expect(dates.slice(0, 10)).toBe(sky.addDaysYmd(months[i - 1][0].slice(11), 1))
      expect(cells[0]).toBe(ref.monthPillarOn(dates.slice(0, 10), 'Asia/Seoul'))
      check(cells)
    })
    expect(block(year, 'DAYS')).toEqual([])
    expect(block(year, 'YEARS')).toEqual([])
    expect(block(year, 'SOLAR RETURN')[0]).toMatch(/^2033 \| /)
    for (const x of block(year, 'TRANSITS')
      .join('\n')
      .match(/\d{4}-\d\d-\d\d/g)!)
      expect(x.slice(0, 4)).toBe('2033')

    const days = block(await ask(['What about May 2027?']), 'DAYS').map(luck)
    expect(days.map(([d]) => d.slice(0, 10))).toEqual(
      Array.from({ length: 31 }, (_, i) => sky.addDaysYmd('2027-05-01', i))
    )
    for (const [date, ...cells] of days) {
      expect(cells[0]).toBe(sky.dayPillarByAnchor(date.slice(0, 10)))
      check(cells)
    }

    // A named day comes with the few days around it.
    const day = block(await ask(['Is May 15, 2027 a day to move?']), 'DAYS').map(luck)
    expect(day.map(([d]) => d)).toContain('2027-05-15 Sat')
    expect(day.length).toBeLessThan(20)
  })

  it('days come for two months at most, also in two years; a wished weekday brings only that one', async () => {
    const days = (text: string) => block(text, 'DAYS').map((l) => l.slice(0, 14))
    const wedding = days(await ask(['식은 내년 10월이랑 내후년 3월 중에 언제가 나아요?']))
    expect(wedding).toHaveLength(62)
    expect([wedding[0], wedding[61]]).toEqual(['2027-10-01 Fri', '2028-03-31 Fri'])
    expect(days(await ask(['April, May or June 2028 for the move?']))).toEqual([])
    const saturdays = days(await ask(['Which Saturday in October 2027 is best?']))
    expect(saturdays).toHaveLength(5)
    expect(saturdays.every((d) => d.endsWith('Sat'))).toBe(true)
  })

  it('a question about eclipses brings them, one about Saturn does not', async () => {
    expect(await ask(['Do the eclipses touch my chart?'])).toMatch(/^\[ECLIPSES/m)
    expect(await ask(['Do the eclipses touch my chart?'], { sources: MODES.saju })).toBe('')
    expect(await ask(['What does Saturn mean for me?'])).toBe('')
  })

  it('one table that fails leaves the others', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {})
    const shown = {
      today: '2026-12-26',
      timeZone: 'Asia/Seoul',
      years: { from: 1996, through: 2086 },
      months: { from: '2026-12-26', through: '2028-12-31' },
      days: { from: '2026-12-26', through: '2027-02-03' },
    }
    const opts = { ...c, sources: MODES.both }
    const wanted = wantedFor(['How will my 2033 look?'], shown, { birthYear: 1996, ...opts })!
    const raw = await loadForExtras(person, opts, wanted, shown.today)
    const saju = Object.defineProperty({ ...raw.view.saju! }, 'natal', {
      get() {
        throw new Error('away')
      },
    })
    const view = { ...raw.view, saju }
    const tables = (await extraTables({ ...raw, view }, wanted, 'en')).join('\n')
    expect(tables).not.toMatch(/^\[MONTHS/m)
    expect(tables).toMatch(/^\[TRANSITS/m)
    expect(tables).toMatch(/^\[SOLAR RETURN/m)
    expect(warn).toHaveBeenCalled()
  })

  it('never repeats what the tables hold, and costs nothing then', async () => {
    const tables = await buildRawTables(c.person, { ...c, sources: MODES.both, lang: 'en' })
    const said = new Set(
      textOf(tables)
        .split('\n')
        .filter((l) => !l.startsWith('[') && !l.endsWith(': -'))
    )
    for (const q of [
      'How will my 2033 look?',
      'What about 2027?',
      'What about May 2027?',
      'How was 2019?',
      'Next week?',
    ])
      for (const line of (await ask([q])).split('\n')) expect(said.has(line) && line, q).toBeFalsy()
    for (const q of ['Tell me about my personality', 'What about tomorrow?', 'How is this month?'])
      expect(await ask([q]), q).toBe('')
  })

  it('both languages, and only what is known and asked for', async () => {
    const q = ['2033년 5월은 어때요?', '2033년은요?']
    const [ko, en] = [await ask(q, { lang: 'ko' }), await ask(q)]
    const body = (t: string) => t.split('\n').filter((l) => /^\d{4}/.test(l))
    expect(body(ko).length).toBeGreaterThan(30)
    expect(body(ko).map((l) => rowInEnglish(l))).toEqual(body(en))
    const saju = await ask(q, { sources: MODES.saju })
    expect(saju).not.toMatch(/TRANSITS|SOLAR|house/)
    const astro = await ask(q, { sources: MODES.astro })
    expect(astro).not.toMatch(/[一-鿿]/)
    expect(astro).toMatch(/\[TRANSITS OF THE FAST PLANETS/)
    const { text: noHour, missing } = await buildRawExtras(
      { ...person, birthTime: '12:00', birthTimeUnknown: true },
      { ...c, texts: q, lang: 'en', sources: MODES.both }
    )
    expect(missing).toEqual([])
    expect(noHour).toMatch(/^2033-05-31 Tue \| /m)
    expect(noHour).toMatch(/^\[TRANSITS, .*can differ by days or a few weeks\)$/m)
    expect(await ask(q)).not.toContain('can differ by')
    expect(noHour).not.toMatch(/\bhour\b|house|SOLAR|Ascendant/)
  })
})
