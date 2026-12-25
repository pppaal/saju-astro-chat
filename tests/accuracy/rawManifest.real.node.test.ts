/**
 * The last check of the calculated tables (src/lib/destiny/rawTables/manifest.ts, check.ts and the couple's
 * part): the real tables of all kinds of made-up people hold everything the list asks for, and a table or
 * a row that is taken out is noticed, in every situation and in both languages.
 *
 * @vitest-environment node
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const { describeCase, seeded } = await import('./lib/sheetPeople')
const { edgeCases, manyCases } = await import('./lib/edgePeople')
const { coupleInput, describeCouple, RELATIONS } = await import('./lib/couplePeople')
const { loadRawPerson } = await import('@/lib/destiny/rawTables/load')
const { sheetOf, writeRawPerson, rawBirthStamp } = await import('@/lib/destiny/rawTables/person')
const { extraNeeds, personNeeds } = await import('@/lib/destiny/rawTables/manifest')
const { buildRawExtras, extraTables, loadForExtras, wantedFor } =
  await import('@/lib/destiny/rawTables/extras')
const { gapsIn } = await import('@/lib/destiny/rawTables/check')
const { buildCoupleRawExtras, loadCoupleRaw, writeCoupleRaw } =
  await import('@/lib/compatibility/coupleRawTables')
const { coupleNeeds } = await import('@/lib/compatibility/coupleManifest')
type SheetCase = import('./lib/sheetPeople').SheetCase
type CoupleCase = import('./lib/couplePeople').CoupleCase
type RawTable = import('@/lib/destiny/rawTables/person').RawTable
type TableNeed = import('@/lib/destiny/rawTables/manifest').TableNeed

const MODES = {
  both: { saju: true, astro: true },
  saju: { saju: true, astro: false },
  astro: { saju: false, astro: true },
} as const
type Mode = keyof typeof MODES
const LANGS = ['en', 'ko'] as const

interface Made {
  about: string
  needs: TableNeed[]
  tables: RawTable[]
}
const made: Made[] = []
const pairs: Made[] = []

/** Tables without which a system is not answered from. */
const BASE = new Set(['head', 'today', 'natal', 'cycles', 'chart'])
const plain = (name: string) => name.replace(/^[AB] /, '')
/** The name in the list: with astrology alone the years are not the saju years. */
const listed = (name: string, needs: readonly TableNeed[]) =>
  plain(name) === 'years' && !needs.some((n) => n.table === 'years')
    ? 'calendar years'
    : plain(name)
const without = (tables: readonly RawTable[], i: number, text?: string) =>
  sheetOf(tables.flatMap((t, k) => (k === i ? (text === undefined ? [] : [{ ...t, text }]) : [t])))

/** A fifth of them — one, two and four stand together, so every language and system is among these. */
const someOf = (all: readonly Made[]) => all.filter((_, i) => i % 5 === 0)

describeRealEphemeris('the list of the tables and the check against it', () => {
  beforeAll(async () => {
    for (const [i, c] of manyCases(60, 31415).entries())
      for (const mode of ['both', ...(i < 30 ? [i % 2 ? 'saju' : 'astro'] : [])] as Mode[]) {
        // Two of three with Zi Wei, as the long form asks for it; the others as the short form does.
        const opts = { ...c, sources: MODES[mode], ziwei: i % 3 !== 0 }
        const raw = await loadRawPerson(c.person, opts)
        for (const lang of LANGS)
          made.push({
            about: `${mode} ${lang} ${describeCase(c)}`,
            needs: personNeeds(c.person, { ...opts, lang }),
            tables: writeRawPerson(raw, lang).tables,
          })
      }
    const people = manyCases(30, 27182)
    const pick = seeded(16180)
    for (const [i, a] of people.entries()) {
      const other = people[(i + 1 + Math.floor(pick() * 28)) % 30]
      const { now, viewerTimeZone } = a
      const relation = RELATIONS[i % RELATIONS.length]
      const c: CoupleCase = {
        a,
        b: { ...other, now, viewerTimeZone },
        relation,
        now,
        viewerTimeZone,
      }
      const mode = (['both', 'both', 'saju', 'both', 'astro'] as const)[i % 5]
      const opts = { now, viewerTimeZone, sources: MODES[mode], ziwei: i % 3 !== 0 }
      const raw = await loadCoupleRaw(coupleInput(c), opts)
      for (const lang of LANGS)
        pairs.push({
          about: `${mode} ${lang} ${describeCouple(c)}`,
          needs: coupleNeeds(coupleInput(c), { ...opts, lang }),
          tables: writeCoupleRaw(raw, lang).tables,
        })
    }
  }, 300_000)

  it('the real tables of 60 people and 30 pairs of all kinds hold everything', () => {
    expect([made.length, pairs.length]).toEqual([180, 60])
    for (const { about, needs, tables } of [...made, ...pairs])
      expect(gapsIn(needs, sheetOf(tables)), about).toEqual([])
    // Zi Wei is among them: with every table, without the ten-year periods, and without a chart.
    const whole = [...made, ...pairs].map((x) => sheetOf(x.tables).birth)
    for (const opens of ['ZI WEI BIRTH CHART', '자미두수 대한', 'No Zi Wei Dou Shu chart'])
      expect(whole.filter((t) => t.includes(opens)).length, opens).toBeGreaterThan(5)
  })

  it('lists exactly the tables that are written: a new table has to be listed too', () => {
    const listOf = (x: Made) =>
      x.needs.map((n) => `${n.part} ${n.who ? `${n.who} ` : ''}${n.table}`)
    for (const x of [...made, ...pairs])
      expect(listOf(x).sort(), x.about).toEqual(
        x.tables
          .map((t) => `${t.part} ${t.name.replace(plain(t.name), listed(t.name, x.needs))}`)
          .sort()
      )
    // The situations differ: no hour, no sex, one system, two people.
    expect(new Set([...made, ...pairs].map((x) => listOf(x).join())).size).toBeGreaterThan(12)
  })

  it('every table that is taken out is noticed, in every situation', () => {
    for (const { about, needs, tables } of [...made, ...pairs])
      for (const [i, t] of tables.entries()) {
        const gaps = gapsIn(needs, without(tables, i))
        const table = listed(t.name, needs)
        const who = t.name === plain(t.name) ? {} : { who: t.name[0] }
        expect(gaps, `${about}: ${t.name}`).toContainEqual(
          expect.objectContaining({ table, ...who, base: BASE.has(table) })
        )
        // The birth line is the first block, whatever stands there.
        if (table !== 'head')
          expect(gaps.find((g) => g.table === table)?.rows, `${about}: ${t.name}`).toBeUndefined()
        // Nothing else is blamed: the first cycle is counted from the birth chart, so it stays quiet too.
        expect(gaps, `${about}: ${t.name}`).toHaveLength(1)
      }
  })

  it('every row that is taken out is noticed, at the start, in the middle and at the end', () => {
    let taken = 0
    for (const { about, needs, tables } of someOf([...made, ...pairs]))
      for (const [i, t] of tables.entries()) {
        const rows = t.text.split('\n')
        // A pair of people may complete three letters together, and a Zi Wei chart may have a note on the
        // birth moment; the line is there only then.
        const optional = /^(?:Three letters the two complete|둘이 함께 채우는|Note: |참고: )/
        rows.forEach((row, k) => {
          if (!k || optional.test(row)) return
          const left = rows.filter((_, j) => j !== k).join('\n')
          const gaps = gapsIn(needs, without(tables, i, left))
          expect(gaps.length && gaps[0].table, `${about}: ${t.name} without "${row}"`).toBe(
            listed(t.name, needs)
          )
          taken += 1
        })
      }
    expect(taken).toBeGreaterThan(5_000)
  }, 60_000)

  it('a row cut short is noticed, and one return of a lifetime less', () => {
    for (const { about, needs, tables } of someOf([...made, ...pairs])) {
      const ZIWEI = ['ziwei birth', 'ziwei periods', 'ziwei years', 'ziwei months']
      for (const name of [
        ...['years', 'months', 'days', 'cycles', 'yearly house', 'chart'],
        ...ZIWEI,
      ]) {
        const i = tables.findIndex((t) => plain(t.name) === name)
        if (i < 0) continue
        const rows = tables[i].text.split('\n')
        const at = Math.min(5, rows.length - 1)
        rows[at] = rows[at].split(' | ').slice(0, -1).join(' | ')
        expect(
          gapsIn(needs, without(tables, i, rows.join('\n'))),
          `${about}: ${name}`
        ).toHaveLength(1)
      }
      const i = tables.findIndex((t) => plain(t.name) === 'returns')
      if (i < 0) continue
      const [head, ...hits] = tables[i].text.split(/(?<=\d), |(?<=\]) /)
      const less = `${head} ${hits.slice(0, -1).join(', ')}`
      expect(gapsIn(needs, without(tables, i, less))[0], about).toMatchObject({ table: 'returns' })
    }
  })

  it('a missing pillar, planet or cycle table is a missing system, a missing year is not', () => {
    const one = made.find(
      (x) => x.about.startsWith('both en') && x.tables.some((t) => t.name === 'cycles')
    )!
    const cut = (name: string, row: RegExp) => {
      const i = one.tables.findIndex((t) => t.name === name)
      const text = one.tables[i].text
        .split('\n')
        .filter((r) => !row.test(r))
        .join('\n')
      return gapsIn(one.needs, without(one.tables, i, text))
    }
    expect(cut('natal', /^day: /)).toMatchObject([{ system: 'saju', base: true, rows: ['day'] }])
    expect(cut('natal', /^Void/)).toMatchObject([{ base: false, rows: ['Void letters'] }])
    expect(cut('chart', /^Venus: /)).toMatchObject([{ system: 'astro', base: true }])
    expect(cut('years', /^2031 /)).toMatchObject([{ table: 'years', base: false, rows: ['2031'] }])
    // Head without rows: the table is not there.
    const [gone] = cut('years', /^\d/)
    expect(gone).toEqual({ table: 'years', system: 'saju', base: false })
  })

  describe('a table with the right number of rows', () => {
    /** Only what its own rows can tell: transits, eclipses and returns name no birth place of their own. */
    const TELLS = ['natal', 'cycles', 'years', 'months', 'days', 'chart', 'progressions']
    const MORE = ['progressions now', 'yearly house', 'solar return']

    it('of another person of the same age is noticed, table by table', async () => {
      const [a, c] = [edgeCases()[2], edgeCases()[3]]
      expect(a.person.birthDate).toBe(c.person.birthDate)
      const same = { now: a.now, viewerTimeZone: a.viewerTimeZone, sources: MODES.both }
      const me = { ...a.person, birthTime: '09:10' }
      const others = ['1978-01-20', '1978-06-19', '1978-09-02', '1978-11-30'].map((birthDate) => ({
        ...me,
        birthDate,
        birthTime: '18:40',
      }))
      const mine = await loadRawPerson(me, same)
      let swapped = 0
      for (const other of others) {
        const theirs = await loadRawPerson(other, same)
        for (const lang of LANGS) {
          const needs = personNeeds(me, { ...same, lang })
          const [own, wrong] = [mine, theirs].map((raw) => writeRawPerson(raw, lang).tables)
          for (const [i, t] of own.entries()) {
            const table = wrong.find((x) => x.name === t.name)
            if (![...TELLS, ...MORE].includes(t.name) || !table) continue
            // Nothing to notice: the same rising sign gives the same yearly houses.
            if (table.text === t.text) continue
            // The sign of a solar return says the month, not the day.
            if (t.name === 'solar return' && other.birthDate === '1978-06-19') continue
            const gaps = gapsIn(needs, without(own, i, table.text))
            expect(
              gaps.map((g) => g.table),
              `${lang} ${other.birthDate}: ${t.name}`
            ).toContain(t.name)
            swapped += 1
          }
          // The whole part of the day, as a mixed-up store would give it.
          const mixed = { birth: sheetOf(own).birth, today: sheetOf(wrong).today }
          expect(gapsIn(needs, mixed).length, other.birthDate).toBeGreaterThan(3)
        }
      }
      expect(swapped).toBeGreaterThan(70)
    })

    it('of the other one of two people is noticed, also between the two', () => {
      const wide = pairs.filter((x) => x.about.startsWith('both') || x.about.startsWith('saju'))
      for (const { about, needs, tables } of wide) {
        const turned = (name: string) =>
          tables.map((t) =>
            plain(t.name) === name
              ? { ...t, text: t.text.replace(/\{([AB])\}/g, (_, x) => (x === 'A' ? '{B}' : '{A}')) }
              : t
          )
        for (const name of ['natal', 'years', 'months', 'days', 'between saju']) {
          const strange = gapsIn(needs, sheetOf(turned(name))).filter((g) => g.strange)
          expect(
            strange.map((g) => g.table),
            `${about}: ${name}`
          ).toContain(name)
        }
      }
    })

    it('of yesterday, of empty cells and of no text at all is noticed', async () => {
      const [c] = edgeCases()
      const opts = { sources: MODES.both, lang: 'en' as const }
      const before = { ...c, now: new Date(c.now.getTime() - 86_400_000) }
      const [now, then] = await Promise.all(
        [c, before].map(async (x) =>
          writeRawPerson(await loadRawPerson(x.person, { ...x, ...opts }), 'en')
        )
      )
      const needs = personNeeds(c.person, { ...c, ...opts })
      const tablesOf = (text: { birth: string; today: string }) =>
        gapsIn(needs, text).map((g) => `${g.table}${g.base ? ' (base)' : ''}`)
      expect(tablesOf(now)).toEqual([])
      expect(tablesOf({ birth: now.birth, today: then.today })).toEqual(
        expect.arrayContaining(['today (base)', 'days', 'transits'])
      )
      expect(tablesOf({ birth: '', today: '' })).toHaveLength(needs.length)
      expect(tablesOf({ birth: ' \n\n ', today: ' ' })).toHaveLength(needs.length)
      for (const name of ['years', 'months', 'days', 'cycles', 'yearly house', 'chart'])
        for (const cell of ['', 'undefined', 'NaN']) {
          const i = now.tables.findIndex((t) => t.name === name)
          const text = now.tables[i].text.replace(/ \| [^|\n]+$/gm, ` | ${cell}`)
          expect(tablesOf(without(now.tables, i, text)), `${name} "${cell}"`).toHaveLength(1)
        }
    })
  })

  it('a birth part stored up to 30 days ago still holds everything', async () => {
    for (const c of edgeCases()) {
      const later = { ...c, now: new Date(c.now.getTime() + 29 * 86_400_000) }
      if (rawBirthStamp(c.person, c) !== rawBirthStamp(c.person, later)) continue
      const opts = { sources: MODES.both, lang: 'en' as const }
      const [then, next] = await Promise.all(
        [c, later].map((x) => loadRawPerson(x.person, { ...x, ...opts }))
      )
      const text = {
        birth: writeRawPerson(then, 'en').birth,
        today: writeRawPerson(next, 'en').today,
      }
      expect(gapsIn(personNeeds(c.person, { ...later, ...opts }), text), describeCase(c)).toEqual(
        []
      )
    }
  }, 60_000)

  describe('the rows a question adds', () => {
    const QUESTIONS = [
      'How will my 2033 look?',
      'What about May 2031?',
      'Is October 15, 2029 a day to move?',
      'Which Saturday in October 2028 is best?',
      'Do the eclipses touch my chart?',
      'How was 1999 for me?',
      'What about when I was 12?',
      'And my fifties?',
      'October 2029 or March 2030?',
      'What happens in 2060?',
    ]

    it('hold every time that was asked about, for all kinds of people and pairs', async () => {
      let added = 0
      for (const [i, c] of manyCases(30, 14142).entries())
        for (const q of [QUESTIONS[i % 10], QUESTIONS[(i + 3) % 10]]) {
          const sources = MODES[(['both', 'both', 'saju', 'astro'] as const)[i % 4]]
          const opts = { ...c, sources, texts: [q], lang: LANGS[i % 2] }
          const { text, missing } = await buildRawExtras(c.person, opts)
          expect(missing, `${q} ${describeCase(c)}`).toEqual([])
          added += text ? 1 : 0
        }
      expect(added).toBeGreaterThan(40)
      const people = manyCases(24, 17320)
      for (const [i, a] of people.slice(0, 12).entries()) {
        const { now, viewerTimeZone } = a
        const b = { ...people[23 - i], now, viewerTimeZone }
        const c: CoupleCase = { a, b, relation: RELATIONS[0], now, viewerTimeZone }
        const opts = { now, viewerTimeZone, sources: MODES.both }
        const turn = { ...opts, texts: [QUESTIONS[i % 10]], lang: LANGS[i % 2] }
        const { missing } = await buildCoupleRawExtras(coupleInput(c), turn)
        expect(missing, `${turn.texts} ${describeCouple(c)}`).toEqual([])
      }
    }, 120_000)

    it('every one of them that is not there is noticed', async () => {
      const c = edgeCases().find((x) => !x.person.birthTimeUnknown && !x.person.birthCityUnknown)!
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: c.viewerTimeZone }).format(c.now)
      const opts = { ...c, sources: MODES.both, lang: 'en' as const }
      const none = { from: today, through: today }
      const birthYear = Number(c.person.birthDate.slice(0, 4))
      const shown = { today, timeZone: c.viewerTimeZone, months: none, days: none }
      const thisYear = Number(today.slice(0, 4))
      const wanted = wantedFor(
        ['October 2041 or March 2042, and do the eclipses matter?'],
        { ...shown, years: { from: thisYear, through: thisYear } },
        { ...opts, birthYear }
      )!
      const raw = await loadForExtras(c.person, opts, wanted, today)
      const tables = await extraTables(raw, wanted, 'en')
      const needs = extraNeeds(c.person, wanted, { ...opts, today })
      const gapsOf = (texts: readonly string[]) =>
        gapsIn(needs, { birth: '', today: texts.join('\n\n') })
      expect(gapsOf(tables)).toEqual([])
      expect(tables.length).toBeGreaterThan(5)
      for (const [i, text] of tables.entries()) {
        expect(gapsOf(tables.filter((_, k) => k !== i)), text.split('\n')[0]).toHaveLength(1)
        const cut = text.split('\n').slice(0, -1).join('\n')
        if (text.startsWith('[ECLIPSES')) continue
        expect(gapsOf(tables.map((t, k) => (k === i ? cut : t))), text).toHaveLength(1)
      }
    })
  })

  it('costs less than 5 ms', () => {
    const c: SheetCase = manyCases(60, 31415)[30]
    const sources = MODES.both
    // 가장 빠른 한 번을 잰다 — 평균은 기계가 바쁠 때 코드와 상관없이 늘어난다.
    const time = (work: () => unknown) => {
      let best = Infinity
      for (let i = 0; i < 50; i++) {
        const start = performance.now()
        work()
        best = Math.min(best, performance.now() - start)
      }
      return best
    }
    const one = sheetOf(made.find((x) => x.about === `both en ${describeCase(c)}`)!.tables)
    expect(
      time(() => gapsIn(personNeeds(c.person, { ...c, sources, lang: 'en' }), one))
    ).toBeLessThan(5)
    const [two] = pairs
    const text = sheetOf(two.tables)
    expect(time(() => gapsIn(two.needs, text))).toBeLessThan(5)
  })
})
