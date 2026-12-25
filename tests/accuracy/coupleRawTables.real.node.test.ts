/**
 * The raw tables of two people (src/lib/compatibility/coupleRawTables.ts): each person's tables are the
 * tables of one person, the tables between them equal the textbook and the sky, both languages say the same,
 * and nothing is only about a wedding where the two are not a couple.
 *
 * @vitest-environment node
 */
import { beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const sky = await import('./lib/sky')
const scan = await import('./lib/scan')
const { pairKinds, TRINES } = await import('./lib/relationRef')
const { pillarsRef } = await import('./lib/sheetRef')
const { coupleCases, coupleInput, describeCouple } = await import('./lib/couplePeople')
const { degreesOf, factsOf, mainStemOf, relationsOf, rowInEnglish, tenGod } =
  await import('./lib/rawText')
const {
  buildCoupleRawExtras,
  buildCoupleRawTables,
  coupleRawBirthStamp,
  loadCoupleRaw,
  writeCoupleRaw,
} = await import('@/lib/compatibility/coupleRawTables')
const { withCoupleNames } = await import('@/lib/compatibility/couplePickedTimes')
const { mayBeACouple } = await import('@/lib/compatibility/counselor/relationConfig')
const { buildRawTables } = await import('@/lib/destiny/rawTables/person')
const { logger } = await import('@/lib/logger')
type CoupleCase = import('./lib/couplePeople').CoupleCase
type SheetCase = import('./lib/sheetPeople').SheetCase
type RawTables = import('@/lib/destiny/rawTables/person').RawTables

const MODES = {
  both: { saju: true, astro: true },
  saju: { saju: true, astro: false },
  astro: { saju: false, astro: true },
} as const
type Mode = keyof typeof MODES
/** Characters of birth and today together, the names still as {A} and {B}. */
const MOST: Record<Mode, Record<'ko' | 'en', number>> = {
  both: { ko: 24500, en: 44500 },
  saju: { ko: 14500, en: 31500 },
  astro: { ko: 12000, en: 16500 },
}
const WHO = ['A', 'B'] as const

interface Made {
  c: CoupleCase
  mode: Mode
  ko: RawTables
  en: RawTables
  young: boolean
}
const made: Made[] = []
const about = ({ mode, c }: Made) => `${mode} ${describeCouple(c)}`
const table = (t: RawTables, name: string): string[] =>
  t.tables.find((x) => x.name === name)?.text.split('\n') ?? []
const textOf = (t: RawTables) => `${t.birth}\n\n${t.today}`
const natalOf = (c: SheetCase): Record<string, string> => {
  const { hour, ...rest } = pillarsRef(c)
  return c.person.birthTimeUnknown ? rest : { ...rest, hour }
}
const sideOf = (m: Made, who: 'A' | 'B') => (who === 'A' ? m.c.a : m.c.b)
const isHoused = ({ person }: SheetCase) => !person.birthTimeUnknown && !person.birthCityUnknown

describeRealEphemeris('raw tables of two people', () => {
  const errors = vi.spyOn(logger, 'error')
  const warnings = vi.spyOn(logger, 'warn')
  beforeAll(async () => {
    for (const [i, c] of coupleCases(26, 812).entries())
      for (const mode of Object.keys(MODES) as Mode[]) {
        if (mode !== 'both' && i % 4) continue
        const raw = await loadCoupleRaw(coupleInput(c), { ...c, sources: MODES[mode] })
        const [ko, en] = (['ko', 'en'] as const).map((lang) => writeCoupleRaw(raw, lang))
        made.push({ c, mode, ko, en, young: raw.young })
      }
  }, 180_000)

  it('drops no line and has the tables of both and between them', () => {
    expect(errors).not.toHaveBeenCalled()
    expect(warnings).not.toHaveBeenCalled()
    for (const m of made) {
      const names = m.ko.tables.map((t) => t.name)
      const own = WHO.flatMap((who) => [
        ...(m.mode === 'astro'
          ? []
          : ['natal', 'years', 'months', 'days'].map((x) => `${who} ${x}`)),
        ...(m.mode === 'saju'
          ? []
          : ['chart', 'progressions now', 'transits'].map((x) => `${who} ${x}`)),
        ...(m.mode !== 'saju' && isHoused(sideOf(m, who)) ? [`${who} solar return`] : []),
      ])
      for (const x of own) expect(names, `${x} ${about(m)}`).toContain(x)
      expect(names.includes('between saju')).toBe(m.mode !== 'astro')
      expect(names.includes('between sky')).toBe(m.mode !== 'saju')
      expect(names).not.toContain('A progressions')
      // Every table of one person says whose it is.
      for (const t of m.ko.tables.filter((x) => /^[AB] /.test(x.name)))
        expect(t.text.startsWith(`[{${t.name[0]}}: `), t.name).toBe(true)
    }
  })

  it('says the same in Korean and in English', () => {
    for (const m of made) {
      const names = (t: RawTables) => t.tables.map((x) => x.name).filter((x) => x !== 'legend')
      expect(names(m.en), about(m)).toEqual(names(m.ko))
      for (const name of names(m.ko)) {
        const [ko, en] = [table(m.ko, name), table(m.en, name)]
        expect(en.length, `${name} ${about(m)}`).toBe(ko.length)
        if (name === 'head' || name === 'today') continue
        ko.slice(1).forEach((line, i) => {
          // {A} and {B} stand in another order in an English sentence.
          const [x, y] = [en[i + 1], line].map((l) =>
            name.startsWith('between') ? factsOf(l).sort() : factsOf(l)
          )
          expect(x, line).toEqual(y)
        })
        if (
          / (?:years|months|days|transits|yearly house|solar return|progressions now)$/.test(name)
        )
          expect(ko.slice(1).map((l) => rowInEnglish(l))).toEqual(en.slice(1))
        if (name === 'between sky') expect(rowInEnglish(ko[1])).toBe(en[1])
      }
    }
  })

  it('how far dates can be off stands only with the one whose birth time is unknown', () => {
    let read = 0
    for (const m of made)
      for (const who of WHO)
        for (const name of ['cycles', 'transits']) {
          const [head = ''] = table(m.en, `${who} ${name}`)
          if (!head) continue
          const unknown = sideOf(m, who).person.birthTimeUnknown
          if (unknown) read++
          expect(head.includes('(birth time unknown: '), `${who} ${name} ${about(m)}`).toBe(unknown)
        }
    expect(read).toBeGreaterThan(5)
  })

  it('the tables of each person are the tables of one person', async () => {
    let read = 0
    for (const m of made.filter((x) => x.mode === 'both' && !x.young).slice(0, 8))
      for (const who of WHO) {
        const one = sideOf(m, who)
        const alone = await buildRawTables(one.person, { ...one, sources: MODES.both, lang: 'ko' })
        // More rows for the very old: the years of the two go thirty years ahead.
        const last = (name: string) => table(alone, name).at(-1)!
        for (const name of ['cycles', 'years'] as const) {
          const own = table(m.ko, `${who} ${name}`).slice(1)
          const until = own.indexOf(last(name)) + 1 || own.length
          const said = new Set(table(alone, name))
          read += until
          expect(own.slice(0, until).filter((l) => !said.has(l))).toEqual([])
        }
        for (const name of ['natal', 'chart', 'returns'] as const) {
          const said = new Set(table(alone, name))
          const couple = table(m.ko, `${who} ${name}`)
          for (const line of couple.slice(1)) {
            read++
            // Between friends the stars of love and marriage are missing.
            if (said.has(line) || (name === 'natal' && !mayBeACouple(m.c.relation))) continue
            expect.fail(`${who} ${name}: ${line} (${about(m)})`)
          }
        }
        const years = table(m.ko, `${who} years`).slice(1)
        const thisYear = Number(one.now.toISOString().slice(0, 4))
        expect(years.length).toBeLessThanOrEqual(41)
        expect(Number(years.at(-1)!.slice(0, 4))).toBeGreaterThanOrEqual(thisYear + 29)
        expect(table(m.ko, `${who} days`)).toHaveLength(15)
      }
    expect(read).toBeGreaterThan(700)
  })

  it('the letters between them equal the textbook', () => {
    for (const m of made.filter((x) => x.mode !== 'astro')) {
      const [a, b] = [natalOf(m.c.a), natalOf(m.c.b)]
      const [, godsOfB, godsOfA, met, full] = table(m.en, 'between saju')
      const gods = (day: string, other: Record<string, string>) =>
        Object.entries(other)
          .map(([k, p]) => `${k} ${p} ${tenGod(day, p[0])}/${tenGod(day, mainStemOf(p[1]))}`)
          .join(', ')
      expect(godsOfB, about(m)).toBe(
        `{B}'s pillars for {A}'s Day Master ${a.day[0]}: ${gods(a.day[0], b)}`
      )
      expect(godsOfA, about(m)).toBe(
        `{A}'s pillars for {B}'s Day Master ${b.day[0]}: ${gods(b.day[0], a)}`
      )

      // Three letters of a trine or a season, some from each of the two.
      const both = [...Object.values(a), ...Object.values(b)].map((p) => p[1]).join('')
      const own = (x: Record<string, string>) => Object.values(x).map((p) => p[1])
      const together = [
        ...TRINES.map((t) => t.group),
        '寅卯辰',
        '巳午未',
        '申酉戌',
        '亥子丑',
      ].filter(
        (g) =>
          [...g].every((x) => both.includes(x)) &&
          [a, b].every((one) => own(one).some((x) => g.includes(x)))
      )
      const shown = full?.match(/[一-鿿]{3}(?= )/g) ?? []
      expect([...shown].sort(), about(m)).toEqual([...together].sort())

      const want = Object.entries(a).flatMap(([p, x]) =>
        Object.entries(b).flatMap(([q, y]) => {
          const kinds = pairKinds(y[1], x[1], 'branch')
          const group = TRINES.find((t) => t.group.includes(x[1]))!.group
          const half = x[1] !== y[1] && group.includes(y[1]) && [x[1], y[1]].includes(group[1])
          if (half && !together.includes(group)) kinds.push('half-trine')
          return [
            ...pairKinds(y[0], x[0], 'stem').map((k) => `${p} ${x[0]} - ${q} ${y[0]} ${k}`),
            ...kinds.map((k) => `${p} ${x[1]} - ${q} ${y[1]} ${k}`),
          ]
        })
      )
      const got = met.replace(/^[^:]+: /, '')
      const pairs =
        got === '-'
          ? []
          : got.split(', ').flatMap((x) => {
              const [left, right] = x.split(' - ')
              const [at, letter] = left.split(' ')
              return at
                .split('·')
                .flatMap((p) => relationsOf(right).map((r) => `${p} ${letter} - ${r}`))
            })
      expect(pairs.sort(), about(m)).toEqual(want.sort())
    }
  })

  it('the aspects and houses between them equal the two charts', () => {
    for (const m of made.filter((x) => x.mode !== 'saju')) {
      const chart = (who: 'A' | 'B') => {
        const lines = table(m.en, `${who} chart`)
        const at = new Map<string, number>()
        for (const l of lines) {
          const hit = /^([A-Z][A-Za-z ]+): ([A-Z][a-z]+ \d+°\d\d′)(?! ~)/.exec(l)
          if (hit) at.set(hit[1], degreesOf(hit[2]))
          if (l.includes('Midheaven: ')) at.set('Midheaven', degreesOf(l.split('Midheaven: ')[1]))
        }
        const cusps = [
          ...(lines.find((l) => l.startsWith('House cusps')) ?? '').matchAll(/\d+ (\S+ \S+)/g),
        ].map((x) => degreesOf(x[1]))
        return { at, cusps }
      }
      const [a, b] = [chart('A'), chart('B')]
      const [, aspects, ...houses] = table(m.en, 'between sky')
      const orbs = aspects.split(', ').map((x) => {
        const [, pair, kind, orb] = /^(.+) (\w+) ([\d.]+)$/.exec(x)!
        const [p, q] = pair.split('-')
        const [from, to] = [a.at.get(p), b.at.get(q)]
        // A Moon that is only a range, or an angle nobody knows, is not in the table.
        if (from === undefined || to === undefined) expect.fail(`${x} ${about(m)}`)
        const off = Math.abs(Math.abs(sky.signedArc(from, to)) - scan.ASPECT_ANGLE[kind])
        expect(Math.abs(off - Number(orb)), `${x} ${about(m)}`).toBeLessThan(0.1)
        return Number(orb)
      })
      expect(orbs).toEqual([...orbs].sort((x, y) => x - y))
      expect(orbs.length).toBeGreaterThan(8)
      // Every one of them within a degree is there.
      for (const [p, from] of a.at)
        for (const [q, to] of b.at)
          for (const [kind, angle] of Object.entries(scan.ASPECT_ANGLE))
            if (Math.abs(Math.abs(sky.signedArc(from, to)) - angle) < 0.9)
              expect(aspects, about(m)).toContain(`${p}-${q} ${kind} `)

      expect(houses.map((l) => l.slice(0, 3))).toEqual([
        ...(isHoused(m.c.b) ? ['{A}'] : []),
        ...(isHoused(m.c.a) ? ['{B}'] : []),
      ])
      for (const line of houses) {
        const [guest, { cusps }] = line.startsWith('{A}') ? [a, b] : [b, a]
        for (const x of line.replace(/^[^:]+: /, '').split(', ')) {
          const [, body, house] = /^(.+) (\d+)$/.exec(x)!
          const [from, to] = [cusps[Number(house) - 1], cusps[Number(house) % 12]]
          const into = (guest.at.get(body)! - from + 360) % 360
          const ok = into <= ((to - from + 360) % 360) + 0.02 || into > 359.98
          expect(ok, `${x} ${about(m)}`).toBe(true)
        }
      }
    }
  })

  it('friends and family: nothing about marriage; under 18: no charm star for either', () => {
    const WEDDING = {
      ko: /홍염|고신|과숙|결혼|배우자|연인|사랑/,
      en: /Red Charm|Lone|Widow|marriage|spouse|love/i,
    }
    const CHARM = { ko: /도화|년살/, en: /Peach|Year Star/ }
    const some = (pick: (m: Made) => boolean) => {
      const xs = made.filter((m) => m.mode !== 'astro' && pick(m))
      expect(xs.length).toBeGreaterThan(3)
      return xs
    }
    for (const m of some((x) => x.young || !mayBeACouple(x.c.relation)))
      for (const lang of ['ko', 'en'] as const)
        expect(textOf(m[lang]), about(m)).not.toMatch(WEDDING[lang])
    for (const m of some((x) => x.young))
      for (const lang of ['ko', 'en'] as const)
        expect(textOf(m[lang]), about(m)).not.toMatch(CHARM[lang])
    const couples = some((x) => !x.young && mayBeACouple(x.c.relation))
    expect(couples.some((m) => WEDDING.en.test(textOf(m.en)))).toBe(true)
  })

  it('has clean text, no place, the length as measured, and takes the two names', () => {
    for (const m of made)
      for (const lang of ['ko', 'en'] as const) {
        const text = textOf(m[lang])
        expect(text, about(m)).not.toMatch(/undefined|\bnull\b|NaN|\[object|Infinity/)
        expect(text, about(m)).not.toMatch(/ {2}|\n{3}|: ?$|\| ?$|\(\)|, ,/m)
        for (const { person } of [m.c.a, m.c.b]) {
          expect(text).not.toContain(person.timeZone)
          expect(text).not.toContain(String(Math.abs(person.longitude)))
        }
        if (lang === 'en') expect(text).not.toMatch(/[가-힣]/)
        else expect(text.replace(/\{[AB]\}/g, ''), about(m)).not.toMatch(/[A-Za-z]/)
        expect(text.length, about(m)).toBeLessThan(MOST[m.mode][lang])
        const said = withCoupleNames(text, ['Mina', 'Jun'], lang)
        expect(said).not.toMatch(/[{}]/)
        expect(said).toMatch(lang === 'ko' ? /^\[Jun 님: /m : /^\[Jun: /m)
      }
  })

  it('the same day gives the same bytes, and the birth part stays while its stamp stays', async () => {
    let moved = 0
    for (const c of coupleCases(6, 5)) {
      const opts = { ...c, sources: MODES.both, lang: 'en' as const }
      const one = await buildCoupleRawTables(coupleInput(c), opts)
      const day = (d: Date) =>
        new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(d)
      for (const h of [0, 2, 9, -5]) {
        const now = new Date(c.now.getTime() + h * 3_600_000)
        if (day(now) === day(c.now))
          expect(await buildCoupleRawTables(coupleInput(c), { ...opts, now })).toEqual(one)
      }
      const later = { ...opts, now: new Date(c.now.getTime() + 20 * sky.DAY_MS) }
      const stamp = (o: typeof opts) => coupleRawBirthStamp(coupleInput(c), o)
      if (stamp(later) !== stamp(opts)) continue
      moved++
      expect((await buildCoupleRawTables(coupleInput(c), later)).birth).toBe(one.birth)
    }
    expect(moved).toBeGreaterThan(3)
  })

  it('has another stamp for another relation, age, year or time zone', () => {
    const [c] = coupleCases(1, 3)
    const adult = { ...c.a.person, birthDate: '1990-05-05', timeZone: 'America/New_York' }
    const child = { ...adult, birthDate: '2010-05-05' }
    const pair = { a: adult, b: adult, relation: 'lover' as string | null }
    const at = (o: object, input = pair) =>
      coupleRawBirthStamp(input, {
        now: new Date('2026-12-26T14:00:00Z'),
        viewerTimeZone: 'America/New_York',
        ...o,
      })
    const stamps = [
      at({}),
      at({}, { ...pair, relation: 'friend' }),
      at({}, { ...pair, b: child }),
      at({}, { ...pair, a: child }),
      at({ now: new Date('2027-02-10T14:00:00Z') }),
    ]
    expect(new Set(stamps).size).toBe(stamps.length)
    // Not saying the relation reads like a couple, as the form does.
    expect(at({}, { ...pair, relation: null })).toBe(stamps[0])
  })

  it('says who asks, who is under 18 and that a birthday is today', async () => {
    const SEOUL = { timeZone: 'Asia/Seoul', latitude: 37.5665, longitude: 126.978 }
    const born = (birthDate: string, sex: 'male' | 'female') => ({
      ...{ birthDate, birthTime: '10:20', birthTimeUnknown: false, birthCityUnknown: false, sex },
      ...SEOUL,
    })
    const tables = (a: object, b: object, lang: 'ko' | 'en') =>
      buildCoupleRawTables({ a, b, relation: 'friend' } as ReturnType<typeof coupleInput>, {
        now: new Date('2026-12-26T03:00:00Z'),
        viewerTimeZone: SEOUL.timeZone,
        sources: MODES.both,
        lang,
      })
    const [teen, grown] = [born('2010-03-06', 'female'), born('1984-12-26', 'male')]
    const en = await tables(teen, grown, 'en')
    expect(en.birth).toMatch(/^\{A\} \(the one who asks\): Female, born [^\n]*\n\{B\}: Male, born /)
    expect(en.today).toContain('{A} (under 18) Saturday, March 6, 2027, turning 17')
    expect(en.today).toContain('{B} today, turning 42')
    const ko = await tables(grown, teen, 'ko')
    expect(ko.birth).toMatch(/^\{A\}\(묻는 사람\): 남자, [^\n]*\n\{B\}: 여자, /)
    expect(ko.today).toContain('{B}(만 18세 미만) 2027년 3월 6일 토요일에 만 17세')
    expect(ko.today).toContain('{A} 오늘 만 42세')
  })

  it('a far year or month brings the rows of both, a near one nothing', async () => {
    const c = made.find(
      (m) => m.mode === 'both' && isHoused(m.c.a) && isHoused(m.c.b) && !m.young
    )!.c
    const thisYear = Number(c.now.toISOString().slice(0, 4))
    const ask = async (question: string, lang: 'ko' | 'en' = 'en') => {
      const opts = { ...c, texts: [question], lang, sources: MODES.both }
      const { text, missing } = await buildCoupleRawExtras(coupleInput(c), opts)
      expect(missing, question).toEqual([])
      return text
    }
    const [en, ko] = [
      await ask(`${thisYear + 4}년은 어때요?`),
      await ask(`${thisYear + 4}년은 어때요?`, 'ko'),
    ]
    for (const who of WHO)
      for (const head of ['MONTHS', 'TRANSITS', 'SOLAR RETURN'])
        expect(en).toContain(`[{${who}}: ${head}`)
    const rows = (t: string) => t.split('\n').filter((l) => /^\d{4}/.test(l))
    expect(rows(ko).map((l) => rowInEnglish(l))).toEqual(rows(en))
    expect(rows(en).length).toBeGreaterThan(24)
    const month = await ask(`What about March ${thisYear + 2}?`)
    expect(rows(month).filter((l) => /^\d{4}-03-\d\d [A-Z]/.test(l))).toHaveLength(62)
    expect(await ask('Do we fit?')).toBe('')
  })
})
