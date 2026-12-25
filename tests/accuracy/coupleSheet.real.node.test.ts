/**
 * The couple sheet (src/lib/compatibility/coupleSheet.ts) is right: made-up pairs are written in both
 * languages, read back by an independent reader (lib/parseCoupleSheet.ts) and compared with pillars,
 * relations and planet places worked out without the engine (lib/sheetRef.ts, lib/sky.ts, lib/scan.ts).
 *
 * The picked times have one judge, the engine: pickCoupleTimes, the same count the couple report uses.
 * What does not need it is checked from the tables: a month that hits a partner's place is never
 * recommended and always named, and no month is on both sides.
 *
 * @vitest-environment node
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

// Every test counts the months or planet days of all pairs a second time: slow on a busy machine.
vi.setConfig({ testTimeout: 240_000, hookTimeout: 600_000 })

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const sky = await import('./lib/sky')
const scan = await import('./lib/scan')
const ref = await import('./lib/sajuRef')
const { BRANCH_CLASH, pairKinds, TRINES } = await import('./lib/relationRef')
const { birthMsOf, KIND, known, meetsRef, pillarsRef } = await import('./lib/sheetRef')
const read = await import('./lib/parseSheet')
const duo = await import('./lib/parseCoupleSheet')
const { coupleCases, coupleInput, describeCouple } = await import('./lib/couplePeople')
const { coupleExtraRows, loadCoupleView, writeCoupleSheet } =
  await import('@/lib/compatibility/coupleSheet')
const { formatCouplePickedTimes, pickCoupleTimes } =
  await import('@/lib/compatibility/couplePickedTimes')
const { buildCoupleYears } = await import('@/lib/compatibility/coupleTimeline')
type CoupleCase = import('./lib/couplePeople').CoupleCase
type CoupleView = import('@/lib/compatibility/coupleSheet').CoupleView
type Lang = import('./lib/parseSheet').Lang
type Place = import('./lib/parseSheet').Place
type SheetRow = import('./lib/parseSheet').SheetRow

const LANGS: Lang[] = ['en', 'ko']
const BOTH = { saju: true, astro: true }
const SAJU = { saju: true, astro: false }
const DAY = sky.DAY_MS
const wrap = (n: number, m: number) => ((n % m) + m) % m

const cases = coupleCases(26, 5150)
const views = new Map<CoupleCase, Promise<CoupleView>>()
const viewOf = (c: CoupleCase) => {
  const hit = views.get(c) ?? loadCoupleView(coupleInput(c), { ...c, sources: BOTH })
  views.set(c, hit)
  return hit
}
async function sheetOf(c: CoupleCase, lang: Lang) {
  const view = await viewOf(c)
  const { birth, today, unavailable } = writeCoupleSheet(view, lang)
  expect(unavailable).toEqual([])
  return { view, b: duo.coupleBlocks(`${birth}\n\n${today}`, lang) }
}
const personOf = (c: CoupleCase, who: 'A' | 'B') => (who === 'A' ? c.a : c.b)
const natalOf = (c: CoupleCase, who: 'A' | 'B') => {
  const one = personOf(c, who)
  const all = pillarsRef(one)
  return Object.fromEntries(known(one).map((p) => [p, all[p]])) as Partial<Record<Place, string>>
}
const clashes = (x: string, y: string) =>
  BRANCH_CLASH.some((pair) => pair === x + y || pair === y + x)

describeRealEphemeris('couple sheet: saju', () => {
  beforeAll(async () => {
    for (const c of cases) await viewOf(c)
  })

  it('has the birth letters and elements of each of the two', async () => {
    for (const c of cases)
      for (const lang of LANGS) {
        const { b } = await sheetOf(c, lang)
        const halves = duo.halvesOf(b.saju)
        for (const who of duo.WHO) {
          const about = `${lang} ${who} ${describeCouple(c)}`
          const want = natalOf(c, who)
          const got = read.pillarsOf(halves[who], lang)
          for (const p of ['year', 'month', 'day', 'hour'] as const) {
            const line = got[p]
            expect(line && line.stem + line.branch, `${p} ${about}`).toBe(want[p] ?? null)
            if (!line) continue
            if (p !== 'day')
              expect(read.roleFits(line.stemRole, want.day![0], line.stem, lang)).toBe(true)
            expect(read.roleFits(line.branchRole, want.day![0], line.branch, lang)).toBe(true)
          }
          const letters = Object.values(want).flatMap((gz) => [gz[0], read.mainOf(gz[1])])
          const rows = read.elementsOf(halves[who], lang)
          expect(rows.map((r) => r.group)).toEqual([0, 1, 2, 3, 4])
          for (const r of rows)
            expect(r.count, about).toBe(
              letters.filter((l) => Math.floor(ref.STEMS.indexOf(l) / 2) === r.element).length
            )
        }
      }
  })

  it('says what each letter is for the other, and how much the other has of what helps', async () => {
    for (const c of cases)
      for (const lang of LANGS) {
        const { b } = await sheetOf(c, lang)
        const halves = duo.halvesOf(b.saju)
        const selves = duo.selvesOf(b.letters, lang)
        const helps = duo.helpsOf(b.letters, lang)
        expect(helps.map((h) => h.who)).toEqual(['A', 'B'])
        for (const who of duo.WHO) {
          const about = `${lang} ${who} ${describeCouple(c)}`
          const [mine, theirs] = [natalOf(c, who), natalOf(c, who === 'A' ? 'B' : 'A')]
          expect(selves[who].self, about).toBe(mine.day![0])
          expect(
            read.roleFits(selves[who].other, mine.day![0], theirs.day![0], lang),
            `${selves[who].other} ${about}`
          ).toBe(true)
          const own = read.lineOf(
            halves[who],
            'Helps this person most: ',
            '이 사람에게 가장 도움이 되는 것: '
          )
          const h = helps.find((x) => x.who === who)!
          expect(h.element, about).toBe(read.elementNames(own.split(/\. /)[0], lang)[0])
          const letters = Object.values(theirs).flatMap((gz) => [gz[0], read.mainOf(gz[1])])
          expect(h.count, about).toBe(
            letters.filter((l) => Math.floor(ref.STEMS.indexOf(l) / 2) === h.element).length
          )
        }
      }
  })

  it('names the letters of the two that meet, the nearest to the selves first', async () => {
    const BETWEEN: Record<string, string> = { ...KIND, resentment: 'dislike' }
    const NEAR: Record<string, number> = { day: 0, month: 2, year: 3, hour: 4 }
    let whole = 0
    for (const c of cases) {
      const [a, z] = [natalOf(c, 'A'), natalOf(c, 'B')]
      const branches = (n: typeof a) => Object.values(n).map((gz) => gz[1])
      const trios = TRINES.filter(({ group }) => {
        const [x, y] = [a, z].map((n) => [...group].filter((l) => branches(n).includes(l)))
        return x.length && y.length && new Set([...x, ...y]).size === 3
      })
      // kind + letters → the places on either side, and how near to the two selves.
      const want = new Map<string, { near: number; said: string; weak?: boolean }>()
      const at = (n: typeof a, layer: 0 | 1, ch: string) =>
        (Object.entries(n) as Array<[Place, string]>).flatMap(([p, gz]) =>
          gz[layer] === ch ? [p] : []
        )
      for (const layer of [0, 1] as const)
        for (const x of new Set(Object.values(a).map((gz) => gz[layer])))
          for (const y of new Set(Object.values(z).map((gz) => gz[layer]))) {
            const kinds = pairKinds(y, x, layer ? 'branch' : 'stem').flatMap(
              (k) => BETWEEN[k] ?? []
            )
            const trio = layer ? TRINES.find(({ group }) => group.includes(x))! : null
            if (
              trio &&
              x !== y &&
              trio.group.includes(y) &&
              [x, y].includes(trio.group[1]) &&
              !trios.includes(trio)
            )
              kinds.push('half')
            if (layer && a.day![1] === x && z.day![1] === x && x === y) kinds.push('same')
            const [pa, pz] = [at(a, layer, x), at(z, layer, y)]
            // The weakest kind is said only where the day of one of the two is part of it.
            const weak = kinds.join() === 'dislike' && ![...pa, ...pz].includes('day')
            const near = Math.min(...pa.map((p) => NEAR[p])) + Math.min(...pz.map((p) => NEAR[p]))
            for (const k of kinds)
              want.set(`${k} ${x}${y}`, {
                near,
                weak,
                // The same letter is said of the two days only.
                said: `${k} ${x}${y} ${k === 'same' && kinds.length === 1 ? 'day | day' : `${pa.join(',')} | ${pz.join(',')}`}`,
              })
          }
      if ([...want.values()].some((w) => !w.weak))
        for (const [k, w] of [...want]) if (w.weak) want.delete(k)
      for (const lang of LANGS) {
        const { b } = await sheetOf(c, lang)
        const about = `${lang} ${describeCouple(c)}\n${b.letters.join('\n')}`
        const got = duo.meetingsOf(b.letters, lang)
        const keyOf = (m: string) => m.split(' ').slice(0, 2).join(' ')
        const pairOf = (m: string) => m.split(' ')[1]
        for (const m of got) expect(want.get(keyOf(m))?.said, `${m} ${about}`).toBe(m)
        const said = new Set(got.map(pairOf))
        const near = (pair: string) =>
          Math.min(...[...want].flatMap(([k, w]) => (pairOf(k) === pair ? [w.near] : [])))
        const order = [...said].map(near)
        expect(order, about).toEqual([...order].sort((p, q) => p - q))
        // Every kind of a named pair is there, and what is left out is not nearer than what is said.
        for (const [k, w] of want) {
          if (said.has(pairOf(k))) expect(got.map(keyOf), about).toContain(k)
          else {
            expect(said.size, about).toBe(8)
            expect(w.near, about).toBeGreaterThanOrEqual(Math.max(...order))
          }
        }
        if (!want.size) expect(b.letters.join('\n')).toMatch(/No letter of one|만나는 글자가 없/)

        const full = duo.triosOf(b.letters, lang)
        expect(full.map((t) => t.element).sort(), about).toEqual(
          trios
            .map(({ element }) => ['Wood', 'Fire', 'Earth', 'Metal', 'Water'].indexOf(element))
            .sort()
        )
        for (const t of full) {
          whole++
          const { group } = trios.find((x) => x.group.includes(t.A[0][1]))!
          const places = (n: typeof a) =>
            [...group].flatMap((l) => at(n, 1, l).map((p) => `${p} ${l}`)).sort()
          expect(t.A.map(([p, l]) => `${p} ${l}`).sort(), about).toEqual(places(a))
          expect(t.B.map(([p, l]) => `${p} ${l}`).sort(), about).toEqual(places(z))
          const own = [a, z].some((n) => [...group].every((l) => branches(n).includes(l)))
          expect(t.only, about).toBe(!own)
        }
      }
    }
    expect(whole).toBeGreaterThan(4)
  })

  it('has the right years and months with both halves', async () => {
    for (const c of cases)
      for (const lang of LANGS) {
        const { view, b } = await sheetOf(c, lang)
        const tz = c.viewerTimeZone
        const halves = duo.halvesOf(b.saju)
        const marks = Object.fromEntries(
          duo.WHO.map((who) => {
            const [helps, heavy = ''] = read
              .lineOf(halves[who], 'Helps this person most: ', '이 사람에게 가장 도움이 되는 것: ')
              .split(/Weighs: |부담이 되는 것: /)
            return [
              who,
              {
                helps: read.elementNames(helps.trim(), lang),
                heavy: read.elementNames(heavy, lang),
              },
            ]
          })
        )
        const check = (rows: Record<'A' | 'B', SheetRow>, long: boolean) => {
          for (const who of duo.WHO) {
            const about = `${rows[who].label} ${who} ${lang} ${describeCouple(c)}`
            const natal = natalOf(c, who)
            const row = rows[who]
            expect(row.meets, about).toEqual(meetsRef(row.pillar, natal, long))
            row.themes.forEach((t, i) => {
              const letter = i ? read.mainOf(row.pillar[1]) : row.pillar[0]
              expect(t.group, about).toBe(read.groupFromSelf(natal.day![0], letter))
              const e = Math.floor(ref.STEMS.indexOf(letter) / 2)
              const { helps, heavy } = marks[who]
              expect(t.mark, about).toBe(
                e === helps[0]
                  ? 'most'
                  : helps.includes(e)
                    ? 'helps'
                    : heavy.includes(e)
                      ? 'weighs'
                      : ''
              )
            })
          }
        }
        expect(view.today).toBe(sky.ymdIn(c.now.getTime(), tz))
        const years = b.years.map((l) => duo.coupleRow(l, lang))
        expect(years).toHaveLength(3)
        years.forEach((row, i) => {
          const year = Number(/^\d{4}/.exec(row.A.label)![0])
          expect(row.A.pillar).toBe(ref.yearPillar(year))
          expect(row.A.dates).toEqual([ref.termDate(year, 315, tz)])
          expect(row.A.dates[0] <= view.today).toBe(i === 0)
          check(row, true)
        })
        const months = b.months.map((l) => duo.coupleRow(l, lang))
        expect(months).toHaveLength(13)
        months.forEach((row, i) => {
          const [from, to] = row.A.dates
          expect(row.A.pillar).toBe(ref.monthPillarOn(from, tz))
          expect(ref.monthPillarOn(to, tz)).toBe(row.A.pillar)
          expect(ref.monthPillarOn(sky.addDaysYmd(to, 1), tz)).not.toBe(row.A.pillar)
          if (i) expect(from).toBe(sky.addDaysYmd(months[i - 1].A.dates[1], 1))
          else expect(from <= view.today && view.today <= to).toBe(true)
          check(row, false)
        })
      }
  })

  it('has two ten-year periods for each, from the running saju year on', async () => {
    for (const c of cases)
      for (const lang of LANGS) {
        const { b } = await sheetOf(c, lang)
        const from = duo.coupleRow(b.years[0], lang).A.dates[0]
        const periods = b.periods.map((l) => duo.couplePeriod(l, lang))
        for (const who of duo.WHO) {
          const about = `${lang} ${who} ${describeCouple(c)}`
          const one = personOf(c, who)
          const mine = periods.filter((p) => p.who === who)
          if (!one.person.sex) {
            expect(
              mine.map((p) => p.row),
              about
            ).toEqual([null])
            continue
          }
          const natal = pillarsRef(one)
          const yang = ref.STEMS.indexOf(natal.year[0]) % 2 === 0
          const forward = yang === (one.person.sex === 'male')
          const start = ref.daeunStartMs(birthMsOf(one), forward)
          expect(mine.length, about).toBeGreaterThan(0)
          // Three when the first one ends within the running saju year.
          expect(mine.length, about).toBeLessThan(
            mine[0].row!.dates[1] < duo.coupleRow(b.years[1], lang).A.dates[0] ? 4 : 3
          )
          expect(mine[0].row!.dates[1] >= from, about).toBe(true)
          for (const { row, about: roughly } of mine) {
            expect(roughly, about).toBe(one.person.birthTimeUnknown)
            const n = Math.round(
              (Date.parse(row!.dates[0]) - start) / DAY / ref.TROPICAL_YEAR_DAYS / 10
            )
            const step = (n + 1) * (forward ? 1 : -1)
            expect(row!.pillar, about).toBe(
              sky.pillarOfIndex(sky.sexagenaryIndex(natal.month) + step)
            )
            const opens = start + n * 10 * ref.TROPICAL_YEAR_DAYS * DAY
            expect(Math.abs(Date.parse(row!.dates[0]) - opens) / DAY, about).toBeLessThan(2.5)
            expect(row!.meets, about).toEqual(meetsRef(row!.pillar, natalOf(c, who), true))
          }
        }
      }
  })

  it('says today and the next birthday of each', async () => {
    const LONG =
      /(January|February|March|April|June|July|August|September|October|November|December)/g
    for (const c of cases)
      for (const lang of LANGS) {
        const { view, b } = await sheetOf(c, lang)
        const line = b.today[0]
        const dates = read.datesIn(
          line.replace(LONG, (w) => w.slice(0, 3)),
          lang
        )
        const today = duo.WHO.map((who) => {
          const { birthDate } = personOf(c, who).person
          return ref.civilBirthday(birthDate, ref.ageOn(birthDate, view.today)) === view.today
        })
        expect(/ today, | 오늘 만 /.test(line)).toBe(today.includes(true))
        const next = duo.WHO.flatMap((who, i) => {
          const { birthDate } = personOf(c, who).person
          const age = ref.ageOn(birthDate, view.today) + (today[i] ? 0 : 1)
          expect(line).toMatch(new RegExp(lang === 'ko' ? `만 ${age}세` : `turning ${age}`))
          return today[i] ? [] : [ref.civilBirthday(birthDate, age)]
        })
        expect(dates, line).toEqual([view.today, ...next])
      }
  })
})

// ─── our count ──────────────────────────────────────────────────────────────

const pickLine = (lines: readonly string[] | undefined, ...starts: string[]) =>
  read.lineOf(lines, ...starts)
const seatsOf = (c: CoupleCase) => [natalOf(c, 'A').day![1], natalOf(c, 'B').day![1]]

/** Lines in our own words, not rows of letters. */
const OWN_WORDS = /^- (Wedding|사주의|Good days|Days |물은 때|앞으로 두 주|그 가운데)/

describe('couple sheet: our count', () => {
  const adults = coupleCases(420, 909)
  it('says the times of pickCoupleTimes, and no month on both sides', async () => {
    let [couples, weddings, avoided, faint] = [0, 0, 0, 0]
    for (const c of adults) {
      const v = await loadCoupleView(coupleInput(c), { ...c, sources: SAJU })
      const about = describeCouple(c)
      for (const lang of LANGS) {
        const { birth, today } = writeCoupleSheet(v, lang)
        const b = duo.coupleBlocks(`${birth}\n\n${today}`, lang)
        if (!v.love) {
          expect(b.picks, about).toBeUndefined()
          continue
        }
        couples++
        const picks = pickCoupleTimes(v.years!, v.today, v.timeZone, {
          sexUnknown: { A: !c.a.person.sex, B: !c.b.person.sex },
          married: !v.wedding,
        })
        const wed = b.picks.filter((l) => /^- (Wedding|사주의)/.test(l))
        expect(wed.length, about).toBe(picks.weddings.length)
        const lines = [
          pickLine(b.picks, '- The two together, next 12 months: ', '- 둘 사이, 앞으로 열두 달: '),
          ...wed.map((l) => l.slice(l.indexOf(': ') + 2)),
        ].map((l) => duo.spansOf(l, lang))
        const good = new Set(lines.flatMap((x) => x.good.map((s) => s[0])))
        const spans = (ms: ReadonlyArray<{ from: string; through: string }>) =>
          ms.map((m) => [m.from, m.through])
        ;[picks.months, ...picks.weddings].forEach((x, i) => {
          expect(lines[i].good, about).toEqual(spans(x.best))
          // Not when only a weak friction meets a partner's place and that same place is joined.
          const hard = x.hard.filter(
            (m) =>
              [m.a, m.b].some((h) => h.seat === 'clash') ||
              [m.a, m.b].every((h) => !h.love.includes('tie'))
          )
          expect(lines[i].hard, about).toEqual(spans(hard.filter((m) => !good.has(m.from))))
          avoided += lines[i].hard.length
          for (const [from] of lines[i].hard) expect(good.has(from), about).toBe(false)
        })
        // From the tables alone: the month that clashes with a partner's place is named, never recommended.
        const seats = seatsOf(c)
        const hits = (from: string) =>
          seats.some((s) => clashes(s, ref.monthPillarOn(from, v.timeZone)[1]))
        for (const from of good) expect(hits(from), `${from} ${about}`).toBe(false)
        // What the count warns of stands in the row of that month: a clash, or a friction for both.
        const rows = b.months.map((l) => duo.coupleRow(l, lang))
        for (const [from] of lines[0].hard) {
          const row = rows.find((r) => r.A.dates[0] === from)!
          const day = (who: 'A' | 'B') => row[who].meets.filter((x) => / day [^ ]+$/.test(x))
          if (hits(from)) continue
          faint++
          for (const who of duo.WHO) {
            expect(row[who].faint || day(who).some((x) => /^friction/.test(x)), about).toBe(true)
            expect(day(who).join(), `${from} ${about}`).not.toMatch(
              /^(?:join|half|trio) day [子丑寅卯辰巳午未申酉戌亥]/
            )
          }
        }
        const ahead = rows.map((r) => r.A.dates[0]).filter((d) => d > v.today)
        expect(ahead.length).toBe(12)
        for (const from of ahead.filter(hits))
          expect(
            lines[0].hard.map((s) => s[0]),
            `${from} ${about}`
          ).toContain(from)

        const years = pickLine(b.picks, '- Marriage, ', '- 결혼, ')
        expect(!!years, about).toBe(v.wedding)
        if (!years) continue
        weddings++
        const named = [...years.slice(years.indexOf('): ')).matchAll(/\b(\d{4})(?!\d)/g)].map((m) =>
          Number(m[1])
        )
        expect(named, `${years} ${about}`).toEqual([
          ...(picks.sooner ? [picks.sooner.row.year] : []),
          ...picks.strongest.map((y) => y.row.year),
          ...(picks.instead ? [picks.instead.row.year] : []),
        ])
        expect(wed.map((l) => Number(/\d{4}/.exec(l)![0]))).toEqual(
          picks.weddings.map((w) => w.year)
        )
      }
    }
    expect(couples).toBeGreaterThan(200)
    expect(weddings).toBeGreaterThan(100)
    expect(avoided).toBeGreaterThan(200)
    expect(faint).toBeGreaterThan(10)
  })

  it('counts from the same table as the couple report', async () => {
    const some = [
      ...adults.slice(0, 40).map((c) => [c, SAJU] as const),
      ...cases.map((c) => [c, BOTH] as const),
    ]
    let counted = 0
    for (const [c, sources] of some) {
      const v =
        sources === BOTH ? await viewOf(c) : await loadCoupleView(coupleInput(c), { ...c, sources })
      if (!v.love) continue
      counted++
      const personOfReport = ({ sex, ...p }: (typeof c)['a']['person']) => ({
        ...p,
        gender: sex ?? ('male' as const),
      })
      const table = await buildCoupleYears({
        a: personOfReport(c.a.person),
        b: personOfReport(c.b.person),
        now: c.now,
        sources,
      })
      const opts = { sexUnknown: { A: !c.a.person.sex, B: !c.b.person.sex } }
      const said = (t: typeof table) => formatCouplePickedTimes(t, v.today, v.timeZone, 'en', opts)
      expect(said(v.years!), describeCouple(c)).toBe(said(table))
    }
    expect(counted).toBeGreaterThan(25)
  })

  // The case that went wrong in a contest: the answer recommended a month our own list says to avoid.
  const korea = { birthTimeUnknown: false, birthCityUnknown: false, timeZone: 'Asia/Seoul' }
  const pair = {
    a: {
      ...korea,
      birthDate: '1996-07-31',
      birthTime: '12:15',
      sex: 'female' as const,
      latitude: 35.23,
      longitude: 128.68,
    },
    b: {
      ...korea,
      birthDate: '1993-05-24',
      birthTime: '06:20',
      sex: 'male' as const,
      latitude: 35.98,
      longitude: 126.71,
    },
    relation: 'engaged',
  }
  const now = new Date('2026-12-26T14:00:00Z')

  it('agrees with the couple report on the months to avoid, and answers "October or March?"', async () => {
    const v = await loadCoupleView(pair, { now, sources: SAJU })
    for (const lang of LANGS) {
      const { birth, today } = writeCoupleSheet(v, lang)
      const b = duo.coupleBlocks(`${birth}\n\n${today}`, lang)
      const lines = b.picks
        .filter((l) => !/^- (Marriage|결혼)/.test(l))
        .map((l) => duo.spansOf(l.slice(l.indexOf(': ') + 2), lang))
      const good = lines.flatMap((x) => x.good.map((s) => s[0]))
      const hard = lines.flatMap((x) => x.hard.map((s) => s[0]))
      expect(hard).toContain('2027-10-08')
      expect(good).not.toContain('2027-10-08')
      expect(good.some((d) => hard.includes(d))).toBe(false)
      // Every date is one of the report's own list.
      const report = formatCouplePickedTimes(v.years!, v.today, v.timeZone, lang, {})
      for (const d of [...good, ...hard]) expect(report, d).toContain(d)

      const extra = coupleExtraRows(
        v,
        {
          months: [
            { year: 2027, month: 10 },
            { year: 2028, month: 3 },
          ],
        },
        lang
      )
      const rows = extra.filter((l) => / \/ \{B\}: /.test(l) && !OWN_WORDS.test(l))
      const all = [...b.months, ...rows].map((l) => duo.coupleRow(l, lang).A)
      for (const day of ['2027-10-01', '2027-10-31', '2028-03-01', '2028-03-31']) {
        const row = all.filter((r) => r.dates[0] <= day && day <= r.dates[1])
        expect(row, day).toHaveLength(1)
        expect(row[0].pillar).toBe(ref.monthPillarOn(day, 'Asia/Seoul'))
      }
      // The wedding line of both years is there, in the sheet or with the question.
      for (const year of [2027, 2028])
        expect(
          [...b.picks, ...extra].filter((l) =>
            l.startsWith(lang === 'ko' ? `- 사주의 ${year}년에` : `- Wedding in saju year ${year}`)
          )
        ).toHaveLength(1)
    }
  })

  it('picks days out of a long stretch: none that clashes with either day letter, and names those', async () => {
    const v = await loadCoupleView(pair, { now, sources: SAJU })
    // Every Saturday from September 2027 to May 2028.
    const dates = Array.from({ length: 39 }, (_, i) => sky.addDaysYmd('2027-09-04', i * 7))
    const branches = '子丑寅卯辰巳午未申酉戌亥'
    const clash = (a: string, b: string) =>
      Math.abs(branches.indexOf(a) - branches.indexOf(b)) === 6
    const seats = [v.a, v.b].map((p) => p.saju!.natal.dayBranch)
    const bad = dates.filter((d) => seats.some((s) => clash(sky.dayPillarByAnchor(d)[1], s)))
    for (const lang of LANGS) {
      const extra = coupleExtraRows(v, { dates }, lang)
      const line = (start: RegExp) => extra.find((l) => start.test(l))!
      const best = read.datesIn(line(/^- (Good days|물은 때 가운데)/), lang)
      expect(best).toHaveLength(5)
      expect(best.filter((d) => bad.includes(d) || !dates.includes(d))).toEqual([])
      expect(read.datesIn(line(/^- (Days to leave out|그 가운데 뺄)/), lang)).toEqual(bad)
      // Only the picked days have a row of their own, in the order of the calendar.
      const rows = extra.filter((l) => !OWN_WORDS.test(l)).map((l) => duo.coupleRow(l, lang).A)
      expect(rows.map((r) => r.dates[0])).toEqual([...best].sort())
      for (const r of rows) expect(r.pillar).toBe(sky.dayPillarByAnchor(r.dates[0]))
    }
  })

  it('a day for a talk is not picked by the letters of love', async () => {
    const v = await loadCoupleView(pair, { now, sources: SAJU })
    const soon = Array.from({ length: 14 }, (_, i) => sky.addDaysYmd('2026-12-26', i))
    const march = { months: [{ year: 2027, month: 3 }] }
    const LOVE = /partner|love|romance|배우자|연인|애인|연애/i
    for (const lang of LANGS) {
      const fits = (extra: string[]) =>
        extra.filter((l) => /^- (Good days|(?:물은 때|앞으로 두 주) 가운데)/.test(l))
      const [line, ...rest] = fits(coupleExtraRows(v, { soon, forLove: false }, lang))
      expect(rest).toEqual([])
      expect(line).toContain(lang === 'ko' ? '앞으로 두 주' : 'the next two weeks')
      expect(line).not.toMatch(LOVE)
      const days = read.datesIn(line, lang)
      expect(days.length).toBeGreaterThan(0)
      expect(days.length).toBeLessThanOrEqual(3)
      for (const d of days) expect(soon).toContain(d)
      // A month in which something is planned has its days, by love when it is about love.
      expect(fits(coupleExtraRows(v, march, lang)).join()).toMatch(LOVE)
      expect(fits(coupleExtraRows(v, { ...march, forLove: false }, lang)).join()).not.toMatch(LOVE)
      // 'She stays till March': nothing is planned in March.
      expect(fits(coupleExtraRows(v, { ...march, plan: false }, lang))).toEqual([])
    }
  })

  /** What a day does to the day letters of one person, from the textbook tables. */
  const talkOf = (ymd: string, natal: Partial<Record<Place, string>>) => {
    const gz = sky.dayPillarByAnchor(ymd)
    const met = meetsRef(gz, natal, false).filter((m) => m.split(' ')[1] === 'day')
    const rubs = pairKinds(gz[1], natal.day![1], 'branch').some((k) =>
      /harm|rese|brea|puni/.test(k)
    )
    return {
      joins: met.filter((m) => /^(join|trio|half) /.test(m)).length,
      clash: clashes(gz[1], natal.day![1]),
      friction: rubs || pairKinds(gz[0], natal.day![0], 'stem').includes('clash'),
    }
  }

  it('says for whom each good day is, what is equal, and what rubs; a day that counts nothing is none', async () => {
    const seen = { both: 0, one: 0, but: 0, equal: 0, then: 0, more: 0 }
    for (const c of cases) {
      const v = await viewOf(c)
      const soon = Array.from({ length: 14 }, (_, i) => sky.addDaysYmd(v.today, i))
      const natal = { A: natalOf(c, 'A'), B: natalOf(c, 'B') }
      const all = soon.map((ymd) => {
        const [A, B] = [talkOf(ymd, natal.A), talkOf(ymd, natal.B)]
        const count = A.joins + B.joins - Number(A.friction) - Number(B.friction)
        return { ymd, A, B, count: A.clash || B.clash ? 0 : count }
      })
      const good = all.filter((d) => d.count > 0)
      for (const lang of LANGS) {
        const about = `${lang} ${describeCouple(c)}`
        const ko = lang === 'ko'
        const line = coupleExtraRows(v, { soon, forLove: false }, lang).find((l) =>
          l.startsWith(ko ? '- 앞으로 두 주 가운데 좋은 날' : '- Good days in the next two weeks')
        )!
        const [, label, tail] = /^(.*?): (.*)$/.exec(line)!
        const parts = tail.split(/; (?![^()]*\))/)
        const days = parts.filter((p) => read.datesIn(p, lang).length)
        const best = days.map((p) => good.find((d) => d.ymd === read.datesIn(p, lang)[0])!)
        expect(best.every(Boolean), `${line} ${about}`).toBe(true)
        expect(best).toHaveLength(Math.min(3, good.length))
        const counts = best.map((d) => d.count)
        const others = good.filter((d) => !best.includes(d))
        expect(counts, about).toEqual([...counts].sort((x, y) => y - x))
        expect(
          others.every((d) => d.count <= counts.at(-1)!),
          about
        ).toBe(true)
        // Between equal days, the one on which less rubs comes first.
        const rubs = (d: (typeof good)[number]) => Number(d.A.friction) + Number(d.B.friction)
        for (const [i, d] of best.entries())
          for (const x of [...best.slice(i + 1), ...others])
            if (x.count === d.count)
              expect(rubs(x), `${line} ${about}`).toBeGreaterThanOrEqual(rubs(d))
        best.forEach((d, i) => {
          const both = d.A.joins && d.B.joins
          const only = d.A.joins ? '{A}' : '{B}'
          const whom = both
            ? ko
              ? '두 사람 모두에게'
              : 'for both'
            : ko
              ? `${only}에게만`
              : `only for ${only}`
          expect(days[i], about).toContain(`(${whom}`)
          const said = days[i].split(ko ? '다만 ' : 'but ')[1] ?? ''
          for (const w of ['A', 'B'] as const)
            expect(said.includes(`{${w}}`) || /both|모두/.test(said), `${days[i]} ${about}`).toBe(
              d[w].friction
            )
          seen[both ? 'both' : 'one']++
          if (rubs(d)) seen.but++
        })
        // A tie is called one, in the line and with the days it has no room for.
        const more = others.filter((d) => d.count === counts.at(-1)).length
        const same = (n: number) =>
          counts.filter((x) => x === n).length + (n === counts.at(-1) ? more : 0)
        const ties = [...new Set(counts)].filter((n) => same(n) > 1).length
        expect(line.split(ko ? '똑같이 좋음' : 'equally good').length - 1, line).toBe(ties)
        // Not '1일', which reads like the first of the month.
        const rest = ko ? /그 밖에 (\d+)개 더$/ : /and (\d+) more$/
        expect(rest.exec(parts.at(-1)!)?.[1] ?? '0', line).toBe(String(more))
        expect(/best first|좋은 것부터/.test(label), line).toBe(new Set(counts).size > 1)
        if (ties) seen.equal++
        if (more) seen.more++
        if (new Set(counts).size > 1) seen.then++
      }
    }
    for (const [what, n] of Object.entries(seen)) expect(n, what).toBeGreaterThan(0)
  })

  it('takes the good days from the first day the caller names', async () => {
    let today = 0
    for (const c of cases) {
      const v = await viewOf(c)
      const soon = Array.from({ length: 14 }, (_, i) => sky.addDaysYmd(v.today, i))
      const good = (from?: string) =>
        coupleExtraRows(v, { soon, from, forLove: false }, 'en')
          .filter((l) => l.startsWith('- Good days'))
          .flatMap((l) => read.datesIn(l, 'en'))
      if (good().includes(v.today)) today++
      expect(good(soon[1]), describeCouple(c)).not.toContain(v.today)
    }
    expect(today).toBeGreaterThan(0)
  })

  it('brings the rows of any other time that is asked for, once', async () => {
    const tenDays = Array.from({ length: 10 }, (_, i) => sky.addDaysYmd('2027-01-05', i))
    const v = await loadCoupleView(pair, { now, sources: SAJU })
    for (const lang of LANGS) {
      const sheet = writeCoupleSheet(v, lang).today
      const rows = coupleExtraRows(
        v,
        { years: [2027, 2031], yearMonths: [2031], dates: tenDays },
        lang
      )
      expect(new Set(rows).size).toBe(rows.length)
      for (const l of rows) expect(sheet).not.toContain(l)
      const own = rows.filter((l) => !OWN_WORDS.test(l)).map((l) => duo.coupleRow(l, lang).A)
      const year = own.filter((r) => /^\d{4}(년\(| \()/.test(r.label))
      expect(year.map((r) => r.pillar)).toEqual([ref.yearPillar(2031)])
      const months = own.filter((r) => r.dates.length === 2)
      expect(months).toHaveLength(13)
      for (const r of months) expect(r.pillar).toBe(ref.monthPillarOn(r.dates[0], 'Asia/Seoul'))
      const days = own.filter((r) => r.dates.length === 1 && !year.includes(r))
      expect(days.map((r) => r.dates[0])).toEqual(tenDays)
      for (const r of days) expect(r.pillar).toBe(sky.dayPillarByAnchor(r.dates[0]))
      expect(rows.filter((l) => /^- (Wedding|사주의)/.test(l))).toHaveLength(1)
    }
  })
})

// ─── planets ────────────────────────────────────────────────────────────────

describeRealEphemeris('couple sheet: planets', () => {
  const FAST = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Ascendant']
  const SLOW = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']
  /** Longitudes from the ephemeris; the rising point is the engine's (checked for one person). */
  function pointsOf(c: CoupleCase, who: 'A' | 'B', view: CoupleView): Map<string, number> {
    const one = personOf(c, who)
    const ms = birthMsOf(one)
    const { birthTimeUnknown: noTime, birthCityUnknown: noCity } = one.person
    const names = [...FAST, ...SLOW].filter((n) => n !== 'Ascendant' && !(n === 'Moon' && noTime))
    const out = new Map(names.map((n) => [n, sky.lonAt(n, ms)]))
    const chart = (who === 'A' ? view.a : view.b).sky!._chart
    if (!noTime && !noCity) out.set('Ascendant', chart.ascendant.longitude)
    return out
  }

  it('has the signs of each, the closest angles between the two and the houses', async () => {
    for (const c of cases) {
      const view = await viewOf(c)
      const [a, z] = [pointsOf(c, 'A', view), pointsOf(c, 'B', view)]
      const rough = c.a.person.birthTimeUnknown || c.b.person.birthTimeUnknown
      const want = [...a].flatMap(([x, lx]) =>
        [...z].flatMap(([y, ly]) => {
          const [fx, fy] = [FAST.includes(x), FAST.includes(y)]
          if (!fx && !fy) return []
          return [0, 60, 90, 120, 180].map((angle) => {
            const orb = Math.abs(Math.abs(sky.signedArc(lx, ly)) - angle)
            const both = fx && fy
            return { a: x, b: y, angle, orb, both, weight: orb + (both ? 0 : 1.5) }
          })
        })
      )
      for (const lang of LANGS) {
        const { b } = await sheetOf(c, lang)
        const about = `${lang} ${describeCouple(c)}`
        const halves = duo.halvesOf(b.sky)
        for (const who of duo.WHO) {
          const list = read.planetsOf(halves[who].find((l) => / · /.test(l))!, lang)
          expect(list).toHaveLength(10)
          const one = personOf(c, who)
          for (const p of list)
            expect(p.sign, `${p.body} ${about}`).toBe(
              sky.signOf(
                sky.lonAt(p.body, birthMsOf(one, one.person.birthTimeUnknown ? '12:00' : undefined))
              )
            )
        }
        const got = duo.anglesOf(b.angles ?? [], lang)
        const key = (x: { a: string; b: string; angle: number }) => `${x.a} ${x.angle} ${x.b}`
        expect(new Set(got.map(key)).size).toBe(got.length)
        const weights = got.map((g) => {
          const w = want.find((x) => key(x) === key(g))!
          expect(Math.abs(w.orb - g.orb), `${key(g)} ${about}`).toBeLessThan(rough ? 0.55 : 0.1)
          expect(w.orb, `${key(g)} ${about}`).toBeLessThan(w.both ? 4.05 : 2.05)
          return w.weight
        })
        expect(got.length).toBeLessThan(9)
        const orbs = got.map((g) => g.orb)
        expect(orbs).toEqual([...orbs].sort((p, q) => p - q))
        // Nothing nearer was left out.
        const said = new Set(got.map(key))
        const limit = got.length === 8 ? Math.max(...weights) : Infinity
        for (const w of want.filter((x) => !said.has(key(x)) && x.orb < (x.both ? 3.95 : 1.95)))
          expect(w.weight, `${key(w)} ${about}`).toBeGreaterThan(limit - 0.05)

        for (const from of duo.WHO) {
          const home = from === 'A' ? 'B' : 'A'
          const houses = duo.housesOf(b.angles ?? [], from, lang)
          const { birthTimeUnknown, birthCityUnknown } = personOf(c, home).person
          const own = from === 'A' ? a : z
          const bodies = ['Sun', 'Moon', 'Venus', 'Mars', 'Saturn'].filter((n) => own.has(n))
          expect(
            houses.map((h) => h.body),
            about
          ).toEqual(birthTimeUnknown || birthCityUnknown ? [] : bodies)
          const cusps = (home === 'A' ? view.a : view.b).sky!._chart.houses.map(
            (h: { cusp: number }) => h.cusp
          )
          for (const h of houses) {
            const [open, close] = [cusps[h.house - 1], cusps[h.house % 12]]
            const into = wrap(own.get(h.body)! - open + 0.05, 360)
            expect(into, `${h.body} ${about}`).toBeLessThan(wrap(close - open, 360) + 0.1)
          }
        }
      }
    }
  })

  it('has every exact day of a slow planet on Sun, Moon, Venus, Mars and rising point', async () => {
    const TARGETS = ['Sun', 'Moon', 'Venus', 'Mars', 'Ascendant']
    for (const c of cases.slice(0, 10)) {
      const { view } = await sheetOf(c, 'en')
      const tz = c.viewerTimeZone
      const end = sky.addDaysYmd(view.today, 730)
      const series = SLOW.map((body) => {
        const from = sky.addDaysYmd(view.today, body === 'Jupiter' ? -30 : -180)
        return [
          body,
          scan.lonSeries(body, scan.civilDay(from, tz)[0], scan.civilDay(end, tz)[1], DAY / 2),
        ] as const
      })
      for (const who of duo.WHO) {
        const points = pointsOf(c, who, view)
        const want = new Map<string, string[][]>()
        for (const [body, days] of series)
          for (const target of TARGETS.filter((t) => points.has(t)))
            for (const angle of [0, 90, 120, 180]) {
              const hits = scan
                .aspectPoints(points.get(target)!, angle)
                .flatMap((p) => scan.crossingsInSeries(days, p))
                .sort((x, y) => x - y)
                .map((ms) => scan.acceptableDays(ms, tz))
              if (hits.length) want.set(`${body} ${angle} ${target}`, hits)
            }
        for (const lang of LANGS) {
          const { b } = await sheetOf(c, lang)
          const about = `${lang} ${who} ${describeCouple(c)}`
          const got = read.slowOf(duo.halvesOf(b.slow)[who], lang)
          const key = (g: (typeof got)[number]) => `${g.body} ${g.angle} ${g.target}`
          expect(got.map(key).sort(), about).toEqual([...want.keys()].sort())
          for (const g of got) {
            const days = want.get(key(g))!
            expect(g.days, about).toHaveLength(days.length)
            expect(g.about, about).toBe(personOf(c, who).person.birthTimeUnknown)
            g.days.forEach((d, i) => expect(days[i], `${key(g)} ${about}`).toContain(d))
          }
        }
      }
    }
  })
})
