/**
 * The counselor sheet (src/lib/destiny/counselorSheet.ts) is right: made-up births are written in
 * both languages, read back by an independent reader (lib/parseSheet.ts) and compared with
 * pillars, solar terms, relations and planet places worked out without the engine
 * (lib/sajuRef.ts, lib/relationRef.ts, lib/sky.ts, lib/scan.ts).
 *
 * Not independent, because there is only one judge: which element helps and the picked times. Those
 * are compared with the engine's own answer, and the marks in the rows with the line that names them.
 *
 * @vitest-environment node
 */
import { describe, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../helpers/realEphemeris')
const sky = await import('./lib/sky')
const scan = await import('./lib/scan')
const ref = await import('./lib/sajuRef')
const { pairKinds, TRINES } = await import('./lib/relationRef')
const { birthMsOf, KIND, known, meetsRef, pillarsRef } = await import('./lib/sheetRef')
const read = await import('./lib/parseSheet')
const { sheetCases, describeCase } = await import('./lib/sheetPeople')
const { loadSheetView, sheetYears } = await import('@/lib/destiny/sheetRows')
const { writeCounselorSheet } = await import('@/lib/destiny/counselorSheet')
const { pickTimes, withoutSexFacts } = await import('@/lib/destiny/pickedTimes')
type SheetCase = import('./lib/sheetPeople').SheetCase
type SheetView = import('@/lib/destiny/sheetRows').SheetView
type Place = import('./lib/parseSheet').Place
type Lang = import('./lib/parseSheet').Lang

const LANGS: Lang[] = ['en', 'ko']
const PLACES: Place[] = ['year', 'month', 'day', 'hour']
const BOTH = { saju: true, astro: true }
const DAY = sky.DAY_MS
const wrap = (n: number, m: number) => ((n % m) + m) % m

const cases = sheetCases(24, 20270)
const views = new Map<SheetCase, Promise<SheetView>>()
const viewOf = (c: SheetCase) => {
  const hit = views.get(c) ?? loadSheetView(c.person, { ...c, sources: BOTH })
  views.set(c, hit)
  return hit
}
async function sheetOf(c: SheetCase, lang: Lang) {
  const view = await viewOf(c)
  const { birth, today, unavailable } = writeCounselorSheet(view, lang)
  expect(unavailable).toEqual([])
  return { view, b: read.blocksOf(`${birth}\n\n${today}`, lang) }
}

describeRealEphemeris('counselor sheet: saju', () => {
  it('writes the right letters, elements and roles of the birth', async () => {
    for (const c of cases)
      for (const lang of LANGS) {
        const { b } = await sheetOf(c, lang)
        const about = `${lang} ${describeCase(c)}`
        const want = pillarsRef(c)
        const got = read.pillarsOf(b.saju, lang)
        for (const p of PLACES) {
          const line = got[p]
          if (!known(c).includes(p)) {
            expect(line, about).toBeNull()
            continue
          }
          expect(`${line!.stem}${line!.branch}`, `${p}, ${about}`).toBe(want[p])
          const self = want.day[0]
          if (p !== 'day') expect(read.roleFits(line!.stemRole, self, want[p][0], lang)).toBe(true)
          expect(read.roleFits(line!.branchRole, self, want[p][1], lang), about).toBe(true)
        }
        const letters = known(c).flatMap((p) => [want[p][0], read.mainOf(want[p][1])])
        const rows = read.elementsOf(b.saju, lang)
        expect(rows.map((r) => r.group)).toEqual([0, 1, 2, 3, 4])
        for (const r of rows) {
          const mine = letters.filter((l) => Math.floor(ref.STEMS.indexOf(l) / 2) === r.element)
          expect(r.count, `element ${r.element}, ${about}`).toBe(mine.length)
          expect(read.groupFromSelf(want.day[0], ref.STEMS[r.element * 2])).toBe(r.group)
        }
        const none = read.lineOf(
          b.saju,
          'Has none: ',
          'Has none, the hour aside: ',
          '하나도 없는 것: ',
          '시를 빼고 하나도 없는 것: '
        )
        expect(read.elementNames(read.outsideBrackets(none), lang)).toEqual(
          rows.filter((r) => !r.count).map((r) => r.element)
        )
        const voids = read.lineOf(
          b.saju,
          'Count for less when they come (empty): ',
          '와도 힘이 덜한 글자(공망): '
        )
        expect(voids.split(', ').map((w) => read.letterAt(w, lang))).toEqual(ref.voidPair(want.day))
      }
  })

  it('names every pair of birth letters that meets, and no other', async () => {
    const NATAL: Record<string, string> = { ...KIND, resentment: 'dislike' }
    for (const c of cases) {
      const natal = pillarsRef(c)
      const at = known(c)
      const branches = at.map((p) => natal[p][1])
      const want = new Set<string>()
      for (const layer of [0, 1] as const) {
        // One entry per pair of letters, with every pillar that holds them.
        const chars = [...new Set(at.map((p) => natal[p][layer]))]
        const where = (ch: string) =>
          at.filter((p) => natal[p][layer] === ch).map((p) => `${p} ${ch}`)
        for (const [i, x] of chars.entries())
          for (const y of chars.slice(i)) {
            if (x === y && where(x).length < 2) continue
            const kinds = pairKinds(x, y, layer ? 'branch' : 'stem').flatMap((k) => NATAL[k] ?? [])
            const group = layer ? TRINES.find((t) => t.group.includes(x))!.group : ''
            if (
              x !== y &&
              group.includes(y) &&
              [x, y].includes(group[1]) &&
              ![...group].every((l) => branches.includes(l))
            )
              kinds.push('half')
            const placed = [...new Set([...where(x), ...where(y)])].sort().join(' + ')
            for (const k of kinds) want.add(`${k} ${placed}`)
          }
      }
      for (const lang of LANGS) {
        const { b } = await sheetOf(c, lang)
        const line = read.lineOf(b.saju, 'Inside the chart: ', '차트 안에서: ')
        const got = line ? read.insideOf(line, lang) : []
        // Three letters together are checked by eye of the tables: all three must be there.
        for (const t of got.filter((g) => /^(trio|season) /.test(g)))
          expect(new Set(t.match(/[子-龥]/g)).size, t).toBe(3)
        const pairs = got.filter((g) => !/^(trio|season) /.test(g)).sort()
        const trioLetters = TRINES.find((t) => [...t.group].every((l) => branches.includes(l)))
        expect(!!trioLetters, line).toBe(got.some((g) => g.startsWith('trio ')))
        expect(pairs, `${lang} ${line}\n${describeCase(c)}`).toEqual([...want].sort())
      }
    }
  })

  it('puts every named star in the right place, and no other', async () => {
    // From the letter of the self: helper (two places), study, blade (yang letters only).
    const HELPER: Record<string, string> = {
      甲戊庚: '丑未',
      乙己: '子申',
      丙丁: '亥酉',
      壬癸: '卯巳',
      辛: '寅午',
    }
    const STUDY: Record<string, string> = {
      甲: '巳',
      乙: '午',
      丙戊: '申',
      丁己: '酉',
      庚: '亥',
      辛: '子',
      壬: '寅',
      癸: '卯',
    }
    const BLADE: Record<string, string> = { 甲: '卯', 丙戊: '午', 庚: '酉', 壬: '子' }
    const from = (table: Record<string, string>, stem: string) =>
      Object.entries(table).find(([k]) => k.includes(stem))?.[1] ?? ''
    for (const c of sheetCases(60, 88)) {
      const want = pillarsRef(c)
      const [self, own] = want.day
      // From the trio of the day animal: one after its first, opposite its first, its last.
      const { group } = TRINES.find((t) => t.group.includes(own))!
      const after = (n: number) => ref.BRANCHES[(ref.BRANCHES.indexOf(group[0]) + n) % 12]
      const places = [
        after(1),
        after(6),
        group[2],
        from(HELPER, self),
        from(STUDY, self),
        from(BLADE, self),
      ]
      const stars = known(c).flatMap((p) =>
        places.flatMap((x, n) => (x.includes(want[p][1]) ? [`${n} ${p}`] : []))
      )
      if ('庚辰 庚戌 壬辰 壬戌 戊戌'.includes(want.day)) stars.push('6 day')
      if ('戊辰 丁丑 丙戌 乙未 甲辰 癸丑 壬戌'.includes(want.day)) stars.push('7 day')
      const view = await loadSheetView(c.person, { ...c, sources: { saju: true, astro: false } })
      for (const lang of LANGS) {
        const b = read.blocksOf(writeCounselorSheet(view, lang).birth, lang)
        const line = read.lineOf(b.saju, 'Named stars: ', '이름 붙은 글자: ')
        // Peach blossom is not for somebody under 18.
        const mine = stars.filter((x) => !view.who.young || !x.startsWith('0 '))
        expect(line ? read.starsIn(line, lang).sort() : [], `${line}\n${describeCase(c)}`).toEqual(
          mine.sort()
        )
      }
    }
  })

  it('writes the right years and months: letters, first and last day, what meets, daily words', async () => {
    for (const c of cases)
      for (const lang of LANGS) {
        const { view, b } = await sheetOf(c, lang)
        const about = `${lang} ${describeCase(c)}`
        const tz = c.person.timeZone
        const natal = pillarsRef(c)
        const here = Object.fromEntries(known(c).map((p) => [p, natal[p]]))
        const helps = read.elementNames(
          read
            .lineOf(b.saju, 'Helps this person most: ', '이 사람에게 가장 도움이 되는 것: ')
            .split(/\. /)[0],
          lang
        )
        const heavy = read.elementNames(
          read
            .lineOf(b.saju, 'Helps this person most: ', '이 사람에게 가장 도움이 되는 것: ')
            .split(/Weighs: |부담이 되는 것: /)[1] ?? '',
          lang
        )
        const check = (row: ReturnType<typeof read.readRow>, long: boolean) => {
          expect(row.meets, `${row.label} ${about}`).toEqual(meetsRef(row.pillar, here, long))
          row.themes.forEach((t, i) => {
            const letter = i ? read.mainOf(row.pillar[1]) : row.pillar[0]
            expect(t.group, `${row.label} ${about}`).toBe(read.groupFromSelf(natal.day[0], letter))
            const e = Math.floor(ref.STEMS.indexOf(letter) / 2)
            const mark =
              e === helps[0]
                ? 'most'
                : helps.includes(e)
                  ? 'helps'
                  : heavy.includes(e)
                    ? 'weighs'
                    : ''
            expect(t.mark, `${row.label} ${about}`).toBe(mark)
            if (long) expect(read.roleFits(t.role, natal.day[0], letter, lang), t.role).toBe(true)
          })
        }

        const years = b.years.map((l) => read.readRow(l, lang))
        expect(years).toHaveLength(3)
        years.forEach((row, i) => {
          const year = Number(/^\d{4}/.exec(row.label)![0])
          expect(row.pillar).toBe(ref.yearPillar(year))
          expect(row.dates).toEqual([ref.termDate(year, 315, tz)])
          if (i === 0) expect(row.dates[0] <= view.today, about).toBe(true)
          else expect(row.dates[0] > view.today, about).toBe(true)
          check(row, true)
        })

        const months = b.months.map((l) => read.readRow(l, lang))
        expect(months).toHaveLength(13)
        months.forEach((row, i) => {
          const [from, to] = row.dates
          expect(row.pillar, about).toBe(ref.monthPillarOn(from, tz))
          expect(ref.monthPillarOn(to, tz), about).toBe(row.pillar)
          expect(ref.monthPillarOn(sky.addDaysYmd(to, 1), tz), about).not.toBe(row.pillar)
          if (i) expect(from).toBe(sky.addDaysYmd(months[i - 1].dates[1], 1))
          else expect(from <= view.today && view.today <= to, about).toBe(true)
          check(row, false)
        })
        // Twelve full months from today are inside.
        expect(months[12].dates[1] >= sky.addDaysYmd(view.today, 360)).toBe(true)
      }
  })

  it('writes the right ten-year periods', async () => {
    for (const c of cases)
      for (const lang of LANGS) {
        const { view, b } = await sheetOf(c, lang)
        const about = `${lang} ${describeCase(c)}`
        if (!c.person.sex) {
          expect(b.periods).toHaveLength(1)
          expect(b.periods[0]).toMatch(/^Not counted|^계산하지 않음/)
          continue
        }
        const natal = pillarsRef(c)
        const yang = ref.STEMS.indexOf(natal.year[0]) % 2 === 0
        const forward = yang === (c.person.sex === 'male')
        const start = ref.daeunStartMs(birthMsOf(c), forward)
        const rows = b.periods.map((l) => read.readRow(l, lang))
        expect(rows.length, about).toBeGreaterThan(0)
        // From the running saju year on: the stored text does not depend on the day.
        expect(rows[0].dates[1] >= sheetYears(view.today, c.person.timeZone)[0].startDate).toBe(
          true
        )
        expect(rows[rows.length - 1].dates[1] > view.today, about).toBe(true)
        for (const row of rows) {
          const [age, last] = /(\d+)(?: to |~)(\d+)(?:세쯤)?\)$/
            .exec(row.label)!
            .slice(1)
            .map(Number)
          expect(last).toBe(age + 9)
          expect(/^About|^대략/.test(row.label)).toBe(c.person.birthTimeUnknown)
          const n = Math.round(
            (Date.parse(row.dates[0]) - start) / DAY / ref.TROPICAL_YEAR_DAYS / 10
          )
          const step = (n + 1) * (forward ? 1 : -1)
          expect(row.pillar, about).toBe(sky.pillarOfIndex(sky.sexagenaryIndex(natal.month) + step))
          const opens = start + n * 10 * ref.TROPICAL_YEAR_DAYS * DAY
          expect(Math.abs(Date.parse(row.dates[0]) - opens) / DAY, about).toBeLessThan(2.5)
          // The ages belong to the dates: to the nearest birthday.
          const lived = (Date.parse(row.dates[0]) - Date.parse(c.person.birthDate)) / DAY
          expect(age, `${row.label} ${about}`).toBe(Math.round(lived / 365.2425))
          expect(row.meets).toEqual(
            meetsRef(row.pillar, Object.fromEntries(known(c).map((p) => [p, natal[p]])), true)
          )
        }
      }
  })

  it('says today, the next birthday and the age then', async () => {
    const DAYS = {
      en: 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday',
      ko: '일 월 화 수 목 금 토',
    }
    for (const c of cases)
      for (const lang of LANGS) {
        const { b } = await sheetOf(c, lang)
        const today = sky.ymdIn(c.now.getTime(), c.viewerTimeZone)
        const line = b.today[0]
        const LONG: Record<string, string> = {
          January: 'Jan',
          February: 'Feb',
          March: 'Mar',
          April: 'Apr',
          June: 'Jun',
          July: 'Jul',
          August: 'Aug',
          September: 'Sep',
          October: 'Oct',
          November: 'Nov',
          December: 'Dec',
        }
        const dates = read.datesIn(
          line.replace(/[A-Z][a-z]+/g, (w) => LONG[w] ?? w),
          lang
        )
        const age = ref.ageOn(c.person.birthDate, today) + 1
        const next = ref.civilBirthday(c.person.birthDate, age)
        expect(dates, line).toEqual([today, next])
        for (const d of dates) {
          const wd = DAYS[lang].split(' ')[new Date(`${d}T12:00:00Z`).getUTCDay()]
          expect(line).toContain(lang === 'ko' ? `일 ${wd}요일` : `${wd}, `)
        }
        expect(line).toMatch(
          lang === 'ko' ? new RegExp(`만 ${age}세`) : new RegExp(`turning ${age}\\.$`)
        )
      }
  })

  it('names the times the engine picked', async () => {
    for (const c of cases)
      for (const lang of LANGS) {
        const { view, b } = await sheetOf(c, lang)
        const map = c.person.sex ? view.map! : withoutSexFacts(view.map!)
        const picks = pickTimes(map, view.today, c.person.timeZone)
        const spans = (xs: Array<{ from: string; through: string }>) =>
          xs.flatMap((m) => [m.from, m.through])
        const line = (...s: string[]) => read.lineOf(b.picks, ...s)
        const money = line('- Work and pay', '- 일과 돈')
        const love = line('- Love, next', '- 사랑, 앞으로')
        const { young } = view.who
        expect(!money && !love, describeCase(c)).toBe(young)
        if (!young) {
          expect(read.datesIn(money, lang)).toEqual(
            spans([...(picks.money?.good.picks ?? []), ...(picks.money?.hard.picks ?? [])])
          )
          expect(read.datesIn(love, lang)).toEqual(
            spans([
              ...picks.love!.months.picks,
              ...(picks.love!.goEasy ? [picks.love!.goEasy] : []),
            ])
          )
        }
        // Ten-year periods: only what is not over, and only what reaches the mark of the years.
        const tens = line('- Ten-year', '- 10년씩')
        const left = picks.cycles.filter(
          (x) => x.through >= view.today && x.startAge <= 80 && (!young || x.startAge >= 18)
        )
        const score = (ages: string) =>
          left.find((x) => {
            const lived = (Date.parse(x.from) - Date.parse(c.person.birthDate)) / DAY
            return Math.round(lived / 365.2425) === Number(ages)
          })?.c.all
        for (const part of tens.split(': ').slice(1).join(': ').split('; ')) {
          const good = /^(best|가장 좋은 때)/.test(part)
          for (const [, from] of part.matchAll(/(\d+)(?: to |~)\d+/g)) {
            const all = score(from)
            expect(all, tens).toBe((good ? Math.max : Math.min)(...left.map((x) => x.c.all)))
            expect(good ? all! >= 2 : all! <= -2, tens).toBe(true)
          }
        }
        const whole = line('- All of life', '- 삶 전체')
        const years = (whole.match(/\b\d{4}(?=년?\s?\()/g) ?? []).map(Number)
        expect(years, whole).toEqual(
          [...picks.goodYears.picks, ...picks.hardYears.picks].map((y) => y.year)
        )
      }
  })
})

describeRealEphemeris('counselor sheet: planets', () => {
  /** Rising sign and midheaven from sidereal time (spherical trigonometry, no house routine). */
  function anglesRef(ms: number, lat: number, lon: number) {
    const rad = Math.PI / 180
    const t = (sky.jdOfMs(ms) - 2451545) / 36525
    const gmst = 280.46061837 + 360.98564736629 * (sky.jdOfMs(ms) - 2451545) + 0.000387933 * t * t
    const ramc = wrap(gmst + lon, 360) * rad
    const eps = (23.4392911 - 0.0130042 * t) * rad
    const mc = wrap(Math.atan2(Math.sin(ramc), Math.cos(ramc) * Math.cos(eps)) / rad, 360)
    const asc = wrap(
      Math.atan2(
        Math.cos(ramc),
        -(Math.sin(ramc) * Math.cos(eps) + Math.tan(lat * rad) * Math.sin(eps))
      ) / rad,
      360
    )
    return { Ascendant: asc, MC: mc }
  }
  const nearEdge = (lon: number) => Math.min(wrap(lon, 30), 30 - wrap(lon, 30)) < 0.1
  const natalLon = (c: SheetCase, body: string) => {
    const ms = birthMsOf(c)
    if (body !== 'Ascendant' && body !== 'MC') return sky.lonAt(body, ms)
    return anglesRef(ms, c.person.latitude, c.person.longitude)[body]
  }

  it('writes the right signs, houses, backward planets and closest angles', async () => {
    for (const c of cases)
      for (const lang of LANGS) {
        const { view, b } = await sheetOf(c, lang)
        const about = `${lang} ${describeCase(c)}`
        const placed = !c.person.birthTimeUnknown && !c.person.birthCityUnknown
        const list = b.sky.find((l) => / · /.test(l))!
        const planets = read.planetsOf(list, lang)
        expect(planets).toHaveLength(10)
        const day = (hm: string) => birthMsOf(c, hm)
        for (const x of planets) {
          // The sign that holds for the longer part of the day comes first.
          const main = c.person.birthTimeUnknown ? '12:00' : c.person.birthTime
          const signAt = (hm: string, plus = 0) => sky.signOf(sky.lonAt(x.body, day(hm) + plus))
          expect(x.sign, `${x.body} ${about}`).toBe(signAt(main))
          if (c.person.birthTimeUnknown) {
            const { other } = x
            expect(other && !other.before ? other.sign : x.sign, about).toBe(signAt('23:59'))
            expect(other?.before ? other.sign : x.sign, about).toBe(signAt('00:00'))
            if (other) {
              const [from, to] = other.before ? [other.sign, x.sign] : [x.sign, other.sign]
              expect(signAt(other.clock, 60_000)).toBe(to)
              expect(signAt(other.clock, -120_000)).toBe(from)
            }
          } else expect(x.other, about).toBeNull()
          const slowest = ['Uranus', 'Neptune', 'Pluto'].includes(x.body)
          expect(x.backward, `${x.body} ${about}`).toBe(
            !slowest && sky.bodyAt(x.body, birthMsOf(c)).speed < 0
          )
          expect(x.house !== null, about).toBe(placed)
        }
        const rising = read.lineOf(b.sky, 'Rising sign ', '상승점(첫인상) ')
        expect(!!rising, about).toBe(placed)
        if (placed) {
          const { Ascendant, MC } = anglesRef(birthMsOf(c), c.person.latitude, c.person.longitude)
          const named = b.sky[0].split(/Midheaven|중천점/).map((x) => read.signIn(x, lang))
          if (!nearEdge(Ascendant)) expect(named[0], about).toBe(sky.signOf(Ascendant))
          if (!nearEdge(MC)) expect(named[1], about).toBe(sky.signOf(MC))
        }
        for (const a of read.birthAnglesOf(
          read.lineOf(
            b.sky,
            'Closest angles at birth (degrees off exact): ',
            '태어날 때 가장 가까운 각도(어긋난 도수): '
          ),
          lang
        )) {
          const arc = Math.abs(sky.signedArc(natalLon(c, a.body), natalLon(c, a.target)))
          const off = Math.abs(arc - a.angle)
          expect(Math.abs(off - a.orb), `${a.body} ${a.target} ${about}`).toBeLessThan(
            c.person.birthTimeUnknown ? 0.51 : 0.12
          )
          if (c.person.birthTimeUnknown) expect([a.body, a.target]).not.toContain('Moon')
        }
        expect(view.sky).toBeTruthy()
      }
  })

  it('writes every exact day of the slow planets, and no other', async () => {
    const SLOW = ['Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']
    const ANGLES = [0, 90, 120, 180]
    for (const c of cases.slice(0, 12)) {
      const { view } = await sheetOf(c, 'en')
      const tz = c.person.timeZone
      const placed = !c.person.birthTimeUnknown && !c.person.birthCityUnknown
      const targets = [
        'Sun',
        'Mercury',
        'Venus',
        'Mars',
        ...(c.person.birthTimeUnknown ? [] : ['Moon']),
      ]
      const points = [...targets, ...(placed ? (['Ascendant', 'MC'] as const) : [])].map((t) => {
        // The two angles of the chart itself come from the engine; anglesRef has checked them above.
        const chart = view.sky!._chart
        const lon =
          t === 'Ascendant'
            ? chart.ascendant.longitude
            : t === 'MC'
              ? chart.mc.longitude
              : natalLon(c, t)
        return [t, lon] as const
      })
      const back = sky.addDaysYmd(view.today, -180)
      const end = sky.addDaysYmd(view.today, 730)
      const want = new Map<string, string[][]>()
      for (const body of SLOW) {
        const from = body === 'Jupiter' ? sky.addDaysYmd(view.today, -30) : back
        const series = scan.lonSeries(
          body,
          scan.civilDay(from, tz)[0],
          scan.civilDay(end, tz)[1],
          DAY / 2
        )
        for (const [target, lon] of points)
          for (const angle of ANGLES) {
            const days = scan
              .aspectPoints(lon, angle)
              .flatMap((p) => scan.crossingsInSeries(series, p))
              .sort((x, y) => x - y)
              .map((ms) => scan.acceptableDays(ms, tz))
            if (days.length) want.set(`${body} ${angle} ${target}`, days)
          }
      }
      for (const lang of LANGS) {
        const { b } = await sheetOf(c, lang)
        const got = read.slowOf(b.slow, lang)
        const about = `${lang} ${describeCase(c)}`
        expect(got.map((g) => `${g.body} ${g.angle} ${g.target}`).sort(), about).toEqual(
          [...want.keys()].sort()
        )
        for (const g of got) {
          const days = want.get(`${g.body} ${g.angle} ${g.target}`)!
          expect(g.days, about).toHaveLength(days.length)
          expect(g.about, about).toBe(c.person.birthTimeUnknown)
          g.days.forEach((d, i) =>
            expect(days[i], `${g.body} ${g.angle} ${g.target} ${about}`).toContain(d)
          )
        }
      }
    }
  })

  it('writes where Jupiter and Saturn stand and when planets move backward', async () => {
    for (const c of cases.slice(0, 12))
      for (const lang of LANGS) {
        const { view, b } = await sheetOf(c, lang)
        const about = `${lang} ${describeCase(c)}`
        const tz = c.person.timeZone
        const cusps = view.sky!._chart.houses.map((h: { cusp: number }) => h.cusp)
        const placed = !c.person.birthTimeUnknown && !c.person.birthCityUnknown
        const houseOf = (lon: number) =>
          cusps.findIndex(
            (cusp: number, i: number) =>
              wrap(lon - cusp, 360) < wrap(cusps[(i + 1) % 12] - cusp, 360)
          ) + 1
        const at = (body: string, d: string) => {
          const lon = sky.lonAt(body, sky.wallToMs(d, '12:00', tz))
          return placed ? houseOf(lon) : sky.signOf(lon)
        }
        const passages = read.passagesOf(b.slow, lang)
        expect(passages.map((p) => p.body)).toEqual(['Jupiter', 'Saturn'])
        for (const p of passages) {
          let here = at(p.body, view.today)
          expect(p.now, about).toBe(here)
          const steps: Array<{ at: string | number; day: string }> = []
          for (let i = 1; i <= 730; i++) {
            const d = sky.addDaysYmd(view.today, i)
            const now = at(p.body, d)
            if (now !== here) steps.push({ at: now, day: d })
            here = now
          }
          expect(p.later, `${p.body} ${about}`).toEqual(steps)
        }
        const line = read.lineOf(
          b.slow,
          'Moving backward (for everybody): ',
          '뒤로 가는 때(누구에게나 같음): '
        )
        for (const part of line.split('; ').filter(Boolean)) {
          const body = read.bodyIn(part, lang)
          const days = read.datesIn(part, lang)
          expect(days.length % 2).toBe(0)
          days.forEach((d, i) =>
            expect(scan.stationInDay(body, d, tz, i % 2 ? 'D' : 'R'), `${part} ${about}`).toBe(true)
          )
        }
        // No span is missing: Mercury turns three or four times a year.
        const turns = scan
          .stationInstants(
            'Mercury',
            Date.parse(`${view.today}T12:00:00Z`),
            Date.parse(`${view.today}T12:00:00Z`) + 364 * DAY,
            DAY
          )
          .filter((s) => s.kind === 'D').length
        const mercury = line.split('; ').find((x) => /^(Mercury|수성)/.test(x)) ?? ''
        expect(read.datesIn(mercury, lang).length / 2, about).toBeGreaterThanOrEqual(turns)
      }
  })
})

describe('counselor sheet: the birth time is not known', () => {
  const unknown = sheetCases(400, 77)
    .filter((c) => c.person.birthTimeUnknown)
    .slice(0, 60)
  const clocks = Array.from(
    { length: 96 },
    (_, i) =>
      `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`
  )
  it('says which letters another hour of the day would change, and from which clock time', async () => {
    let changed = 0
    for (const c of unknown) {
      const view = await loadSheetView(c.person, { ...c, sources: { saju: true, astro: false } })
      for (const lang of LANGS) {
        const b = read.blocksOf(writeCounselorSheet(view, lang).birth, lang)
        const about = `${lang} ${describeCase(c)}`
        const same = b.unknown.some((l) => /same at any hour|어느 시각에 태어났어도 같아요/.test(l))
        const lines = b.unknown.filter((l) => /^Born |태어났으면/.test(l))
        expect(same, about).toBe(!lines.length)
        if (lines.length) changed++
        const changes = lines.map((l) => {
          const before = /^Born (?:before|just after)|(?:쯤 전에|바로 뒤에) 태어났으면/.test(l)
          const names = { en: ['year', 'month', 'day'], ko: ['연의', '월의', '일의'] }[lang]
          const place =
            PLACES[
              names.findIndex((n) =>
                l.includes(lang === 'en' ? `letters of the ${n}` : `${n} 글자`)
              )
            ]
          const pairs = [
            ...l.matchAll(
              lang === 'en' ? /(y\w+ \w+) over (\w+)/g : /((?:양|음)의 \S+) \+ ([가-힣]+(?:\(미)?)/g
            ),
          ]
          const [x, y] = pairs.map(
            (m) =>
              read.letterAt(m[1], lang) + read.letterAt(m[2] === '양(미' ? '양(미)' : m[2], lang)
          )
          return { place, before, clock: read.clockIn(l, lang), other: lang === 'en' ? x : y }
        })
        const noon = pillarsRef(c, '12:00')
        const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3))
        for (const hm of clocks) {
          // The border is said in round words ("about 11:30 PM"): right to five minutes, ten at midnight.
          if (changes.some((x) => Math.abs(minutes(x.clock) - minutes(hm)) <= 5)) continue
          const there = pillarsRef(c, hm)
          for (const p of ['year', 'month', 'day'] as const) {
            const hit = changes.find(
              (x) => x.place === p && (x.before ? hm < x.clock : hm >= x.clock)
            )
            expect(hit?.other ?? noon[p], `${p} at ${hm}, ${about}`).toBe(there[p])
          }
        }
      }
    }
    expect(changed).toBeGreaterThan(10)
  }, 120_000)

  it('names every element another hour would put first, and "about" covers the ten-year dates', async () => {
    for (const c of unknown.slice(0, 20)) {
      const saju = { saju: true, astro: false }
      const view = await loadSheetView(c.person, { ...c, sources: saju })
      const line = read
        .blocksOf(writeCounselorSheet(view, 'en').birth, 'en')
        .unknown.find((l) => l.startsWith('What helps most'))!
      const said = /any of the five/.test(line)
        ? ['wood', 'fire', 'earth', 'metal', 'water']
        : line.match(/wood|fire|earth|metal|water/g)!
      const start = view.map?.cycles[0]?.from
      for (let h = 0; h < 24; h += 2) {
        const person = {
          ...c.person,
          birthTime: `${String(h).padStart(2, '0')}:30`,
          birthTimeUnknown: false,
        }
        const there = await loadSheetView(person, { ...c, sources: saju })
        const first = there.saju!.facts.yongsin!.primaryYongsin
        const word = { 목: 'wood', 화: 'fire', 토: 'earth', 금: 'metal', 수: 'water' }[
          first as string
        ]
        expect(said, `${h}:30 ${describeCase(c)}`).toContain(word)
        const other = there.map?.cycles[0]?.from
        const sameMonth =
          there.saju!.facts.pillars.month!.stem === view.saju!.facts.pillars.month!.stem
        if (start && other && c.person.sex && sameMonth)
          expect(Math.abs(Date.parse(start) - Date.parse(other)) / DAY).toBeLessThan(63)
      }
    }
  }, 120_000)
})
