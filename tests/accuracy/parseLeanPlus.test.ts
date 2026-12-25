/**
 * Unit tests for the LEAN+ context parser (tests/accuracy/lib/parseLeanPlus.ts) and the
 * relation-token reference (tests/accuracy/lib/relationRef.ts).
 *
 * Fixtures (tests/fixtures/counselor/leanplus-excerpts):
 *  - destiny.<case>.txt: the destiny counselor context (`<birth_data>` + `<daily_context>`)
 *    of each reference case, captured from the format-v16 builder at the pinned instant
 *    2026-12-07T03:00:00Z. Frozen copies: the real-engine tests re-parse live output.
 *  - compat.P2.txt: the compat cachedUserContext of pair P2 (`== Participants ==` …
 *    `== Natal core ==` … `== Timing ==`), captured from buildCompatCounselorContext at the
 *    same pinned instant (viewer clock America/Los_Angeles). Frozen copy, like the above.
 */
import * as fs from 'node:fs'
import * as path from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  areaIndex,
  bareShortDates,
  dailyRow,
  duplicates,
  eclipseRow,
  estimateTokens,
  exactKeys,
  extractTagged,
  fullDates,
  inclusiveEnds,
  loveYears,
  monthRow,
  moonRange,
  parseCompat,
  parseDestiny,
  periodFacts,
  coupleRow,
  coupleCycle,
  coupleGlance,
  pillarAltNotes,
  progressedRange,
  slowByBodyItems,
  splitTop,
  stationItems,
  transitItems,
  verdictOf,
} from './lib/parseLeanPlus'
import {
  areaIssues,
  parseRelationTokens,
  relationIssues,
  pairKinds,
  isPunishment,
} from './lib/relationRef'
import { REPO_ROOT } from './lib/gates'

const DIR = path.join(REPO_ROOT, 'tests/fixtures/counselor/leanplus-excerpts')
const read = (name: string) => fs.readFileSync(path.join(DIR, name), 'utf8')

function destinyFixture(id: string) {
  const text = read(`destiny.${id}.txt`)
  const cut = text.indexOf('</birth_data>') + '</birth_data>'.length
  return { text, d: parseDestiny(text.slice(0, cut), text.slice(cut)) }
}

describe('primitives', () => {
  it('splitTop ignores separators inside parentheses', () => {
    expect(splitTop('a (x · y) · b · c (d; (e · f))', ' · ')).toEqual([
      'a (x · y)',
      'b',
      'c (d; (e · f))',
    ])
  })

  it('date detectors: full dates, bare MM-DD, inclusive ends; times and age ranges are not dates', () => {
    const s =
      'from 2026-12-07 · next 2027-01-05 · exact 12-11 · 31~40 甲戌 · at 05:02 · 2026-02-04 05:02'
    expect(fullDates(s)).toEqual(['2026-12-07', '2027-01-05', '2026-02-04'])
    expect(bareShortDates(s)).toEqual(['12-11'])
    expect(bareShortDates('2026-12-07 12:00 · 05:02 · 31~40')).toEqual([])
    expect(inclusiveEnds('2026-12-07~2027-01-04 · 12-07..01-04 · in orb to 2027-01-04')).toEqual([
      '2026-12-07~2027-01-04',
      '12-07..01-04',
      'in orb to',
    ])
    expect(inclusiveEnds('daeun 31~40 甲戌 from 2023-05-15 · next 丙子 from 2033-05-15')).toEqual(
      []
    )
  })

  it('estimateTokens is the ctx-raw/tok.py formula (ASCII / 3.8 + 1.2 per non-ASCII char)', () => {
    expect(estimateTokens('abcd')).toBe(1)
    expect(estimateTokens('甲子')).toBe(2)
    expect(estimateTokens('a'.repeat(38) + '甲')).toBe(11)
  })

  it('duplicates and extractTagged', () => {
    expect(duplicates(['a', 'b', 'a', 'c', 'b'])).toEqual(['a', 'b'])
    expect(extractTagged('<daily_context>\nx\n</daily_context>', 'daily_context')).toEqual(['x'])
  })
})

describe('row parsers', () => {
  it('in-orb row: orb, station, exact dates, leaves orb', () => {
    const [t] = transitItems(
      '  Saturn(t) [square] Uranus 1.2° separating · station 2026-12-11 → applying · exact 2027-01-17 · leaves orb 2027-02-21',
      'inorb'
    )
    expect(t).toMatchObject({
      kind: 'inorb',
      body: 'Saturn',
      aspect: 'square',
      target: 'Uranus',
      targetVaries: false,
      orb: 1.2,
      stations: ['2026-12-11'],
      leavesOrb: '2027-02-21',
    })
    expect(t.exacts).toEqual([{ ymd: '2027-01-17', retro: false }])
    const [multi] = transitItems(
      '  Node(t) [square] Lilith 1.8° applying · exact 2026-12-26, 2026-12-29, 2027-01-01 · leaves orb 2027-04-10',
      'inorb'
    )
    expect(multi.exacts.map((e) => e.ymd)).toEqual(['2026-12-26', '2026-12-29', '2027-01-01'])
  })

  it('fast exact line: one item per mention, dated by the line', () => {
    const items = transitItems(
      '  2026-12-15 Sun(t) [opposition] MC · Venus(t) [opposition] Mercury · Sun(t) [square] ASC',
      'fast',
      '2026-12-15'
    )
    expect(items.map((i) => `${i.body} ${i.aspect} ${i.target} ${i.exacts[0].ymd}`)).toEqual([
      'Sun opposition MC 2026-12-15',
      'Venus opposition Mercury 2026-12-15',
      'Sun square ASC 2026-12-15',
    ])
  })

  it('slow exact row: R passes, grouped targets and ~ targets', () => {
    const [a] = slowByBodyItems('  Saturn(t): [sextile] MC 2027-05-20, 2027-11-08 R')
    expect(a.exacts).toEqual([
      { ymd: '2027-05-20', retro: false },
      { ymd: '2027-11-08', retro: true },
    ])
    const grouped = slowByBodyItems('  Jupiter(t): [trine] Sun/~Uranus 2027-09-09')
    expect(grouped.map((g) => [g.target, g.targetVaries, g.exacts[0].ymd])).toEqual([
      ['Sun', false, '2027-09-09'],
      ['Uranus', true, '2027-09-09'],
    ])
    expect(exactKeys(grouped)).toEqual([
      'Jupiter|trine|Sun|2027-09-09',
      'Jupiter|trine|Uranus|2027-09-09',
    ])
  })

  it('slow exact row grouped by body: per (aspect, target) items, R passes, ~ targets', () => {
    const items = slowByBodyItems(
      '  Saturn(t): [trine] Mars 2027-03-11 · [sextile] ~Mercury 2027-06-04, 2027-10-17 R · [square] Sun/Uranus 2027-07-01'
    )
    expect(items.map((i) => [i.body, i.aspect, i.target, i.targetVaries])).toEqual([
      ['Saturn', 'trine', 'Mars', false],
      ['Saturn', 'sextile', 'Mercury', true],
      ['Saturn', 'square', 'Sun', false],
      ['Saturn', 'square', 'Uranus', false],
    ])
    expect(items[1].exacts).toEqual([
      { ymd: '2027-06-04', retro: false },
      { ymd: '2027-10-17', retro: true },
    ])
    expect(items.every((i) => i.kind === 'slow')).toBe(true)
    expect(slowByBodyItems('  Saturn(t) [trine] Mars: 2027-03-11')).toEqual([])
  })

  it('stations line', () => {
    expect(
      stationItems(
        'stations (12 months; R/D = turns retrograde/direct): Saturn D 2026-12-11 · Jupiter R 2026-12-13'
      )
    ).toEqual([
      { body: 'Saturn', kind: 'D', ymd: '2026-12-11' },
      { body: 'Jupiter', kind: 'R', ymd: '2026-12-13' },
    ])
  })

  it('eclipse rows: destiny contacts with house tag, compat sides', () => {
    const d = eclipseRow(
      '  2027-07-19 penumbral lunar Capricorn 25°: Saturn [conjunction] 0.34°, Chiron [opposition] 0.66° (eclipse@H4)'
    )!
    expect(d).toMatchObject({
      ymd: '2027-07-19',
      kind: 'penumbral lunar',
      sign: 'Capricorn',
      deg: 25,
      house: 4,
    })
    expect(d.contacts.map((c) => `${c.target} ${c.aspect} ${c.orb}`)).toEqual([
      'Saturn conjunction 0.34',
      'Chiron opposition 0.66',
    ])
    const none = eclipseRow('  2027-02-21 penumbral lunar Virgo 1°: none')!
    expect(none.contacts).toEqual([])
    expect(none.house).toBeUndefined()
    const c = eclipseRow(
      '  2027-02-20 penumbral lunar Virgo 1°: A Pluto [square] 1.39° | B none (eclipse@H8)'
    )!
    expect(c.sides!.A.map((x) => x.target)).toEqual(['Pluto'])
    expect(c.sides!.B).toEqual([])
  })

  it('MONTHS AHEAD and DAILY rows', () => {
    const m = monthRow(
      '2027-10-08 庚戌 (Rob Wealth/Direct Resource): 戌午 half-trine year (寅 absent) · 戌未 punishment,break day · void 戌'
    )!
    expect(m).toMatchObject({
      ymd: '2027-10-08',
      through: null,
      pillar: '庚戌',
      tenGods: 'Rob Wealth/Direct Resource',
      voids: ['戌'],
    })
    expect(
      monthRow('2027-07-07 丁未 (Eating God/Indirect Wealth): no natal relation')!.relations
    ).toBe('no natal relation')
    const cm = monthRow(
      '  2027-04-05 甲辰 A: 辰子 half-trine day (申 not in year/month/day) · void 辰 | B: 辰戌 clash day · void 辰'
    )!
    expect(cm.sides).toEqual({
      A: '辰子 half-trine day (申 not in year/month/day) · void 辰',
      B: '辰戌 clash day · void 辰',
    })
    expect(cm.voidSides).toEqual({ A: true, B: true })
    // facts rows: first and last day, elements with their role, relations, love signs; the Ipchun
    // tag is read apart
    const v = monthRow(
      '2027-02-04~2027-03-05 壬寅 (Hurting Officer/Direct Wealth) (Ipchun: the saju year turns; not Lunar New Year): Water balancing/Wood neither · 寅午 half-trine year (戌 absent) · partner star, seat union'
    )!
    expect(v).toMatchObject({
      ymd: '2027-02-04',
      through: '2027-03-05',
      pillar: '壬寅',
      tenGods: 'Hurting Officer/Direct Wealth',
      elements: 'Water balancing/Wood neither',
      relations: '寅午 half-trine year (戌 absent)',
      loveSigns: ['partner star', 'seat union'],
      ipchun: true,
    })
    expect(
      monthRow(
        '2027-11-08 辛亥 (Companion/Hurting Officer): Metal helper/Water balancing · void 亥'
      )
    ).toMatchObject({ relations: 'void 亥', voids: ['亥'], loveSigns: [] })
    expect(periodFacts('Fire burdening x2 · no natal relation')).toEqual({
      elements: 'Fire burdening x2',
      relations: 'no natal relation',
      areas: '',
      loveSigns: [],
    })
    expect(
      periodFacts(
        'Wood neither x2 · 甲己 combine month · work: joined x2, plans: opposed · peach blossom'
      )
    ).toEqual({
      elements: 'Wood neither x2',
      relations: '甲己 combine month',
      areas: 'work: joined x2, plans: opposed',
      loveSigns: ['peach blossom'],
    })
    // an engine verdict tail is found, so the live checks can assert that no row has one
    expect(verdictOf('2027-01-05 辛丑 (…): [mixed: pressure in work] 丑午 harm year')).toBe(
      '[mixed: pressure in work]'
    )
    expect(verdictOf('2027년 [버거움] 丑午 해 년지')).toBe('[버거움]')
    expect(verdictOf('Saturn(t) [square] Moon 0.4°')).toBeNull()
    const r = dailyRow(
      '2026-12-08 Tue (tomorrow) 丙辰 (Hurting Officer/Direct Wealth) · 辰辰 punishment year · void 辰'
    )!
    expect(r).toMatchObject({
      ymd: '2026-12-08',
      weekday: 'Tue',
      today: false,
      pillar: '丙辰',
      voids: ['辰'],
    })
    expect(r.relations).toBe('辰辰 punishment year · void 辰')
    expect(dailyRow('2026-12-11 Fri 己未 (Indirect Wealth/Indirect Wealth)')!.relations).toBe('')
    expect(
      dailyRow(
        '2026-12-12 Sat 庚申 (Companion/Companion): Metal helper x2 · 申巳 union,punishment,break month'
      )
    ).toMatchObject({ elements: 'Metal helper x2', relations: '申巳 union,punishment,break month' })
  })

  it('time-unknown notes: pillar alternatives, Moon~ and P-Moon~ ranges', () => {
    expect(pillarAltNotes('day 乙未 Self/Indirect Wealth (甲午 if born before 00:32)')).toEqual([
      expect.objectContaining({ alt: '甲午' }),
    ])
    expect(pillarAltNotes('day pillar 庚子 (辛丑 if born 22:53 or later)')).toEqual([
      expect.objectContaining({ alt: '辛丑' }),
    ])
    const mr = moonRange(
      "  Moon~ Gemini 19°32'–Cancer 2°08' over the birth day (noon Gemini 25°52')"
    )!
    expect(mr.start).toMatchObject({ sign: 'Gemini', deg: 19, min: 32 })
    expect(mr.end).toMatchObject({ sign: 'Cancer', deg: 2, min: 8 })
    expect(mr.noon).toMatchObject({ sign: 'Gemini', deg: 25, min: 52 })
    const pm = progressedRange(
      'progression: P-Sun~ Virgo 22°–23° / P-Moon~ Scorpio 2°–15°',
      'Moon'
    )!
    expect([pm.start.deg, pm.end.deg]).toEqual([2, 15])
  })
})

describe('relationRef (textbook tables)', () => {
  it('pair kinds and the punishment convention (寅申/丑未 are clash, not punishment)', () => {
    expect(pairKinds('丁', '癸', 'stem')).toEqual(['clash'])
    expect(pairKinds('乙', '庚', 'stem')).toEqual(['combine'])
    expect(pairKinds('未', '子', 'branch')).toEqual(['harm', 'resentment'])
    expect(pairKinds('戌', '未', 'branch')).toEqual(['break', 'punishment'])
    expect(isPunishment('丑', '未')).toBe(false)
    expect(isPunishment('午', '午')).toBe(true)
    expect(isPunishment('子', '子')).toBe(false)
  })

  it('parses tokens, voids and "none"', () => {
    const p = parseRelationTokens(
      '未亥卯 trine year,month (Wood) · 未子 harm,resentment day · void 戌'
    )
    expect(p.tokens.map((t) => [t.chars, t.kinds, t.pillars, t.element])).toEqual([
      ['未亥卯', ['trine'], ['year', 'month'], 'Wood'],
      ['未子', ['harm', 'resentment'], ['day'], null],
    ])
    expect(p.voids).toEqual(['戌'])
    expect(parseRelationTokens('none').none).toBe(true)
  })

  it('flags a wrong kind, a wrong pillar and a missing relation (the check is not vacuous)', () => {
    const natal = { year: '庚午', month: '辛巳', day: '庚辰', hour: '癸未' }
    expect(relationIssues('丁未', natal, '未午 union year · 丁癸 clash hour')).toEqual([])
    expect(relationIssues('丁未', natal, '未午 clash year · 丁癸 clash hour')).toEqual(
      expect.arrayContaining([expect.stringContaining('is not clash')])
    )
    expect(relationIssues('丁未', natal, '未午 union month · 丁癸 clash hour')).toEqual(
      expect.arrayContaining([expect.stringContaining('natal month branch is not 午')])
    )
    expect(relationIssues('丁未', natal, '未午 union year')).toEqual([
      'missing 丁癸 clash hour (luck 丁未)',
    ])
  })

  it('writes the parts of life again from the pillars, and flags a joined pillar called opposed', () => {
    const natal = { year: '甲戌', month: '庚午', day: '乙丑', hour: null }
    const words = 'home: lightly opposed, work: joined x2, close ties: opposed'
    expect(areaIssues('乙未', natal, words)).toEqual([])
    expect(areaIssues('乙未', natal, words.replace('joined x2', 'opposed'))).toHaveLength(1)
    // a full trine joins every pillar in it; two of the three only lightly
    const trine = { year: '壬申', month: '癸卯', day: '己丑', hour: '戊辰' }
    const day = 'work: lightly opposed, close ties: joined, self: joined'
    expect(areaIssues('甲子', trine, `home: joined, ${day}, plans: joined`)).toEqual([])
    expect(areaIssues('甲子', { ...trine, hour: null }, `home: lightly joined, ${day}`)).toEqual([])
  })
})

describe('parseDestiny on the captured v16 contexts', () => {
  it('A (time and place known): header, pillars, periods, astro timing, 12-month lists', () => {
    const { d } = destinyFixture('A_seoul_known')
    expect(d.today).toBe('2026-12-07')
    expect(d.clockTz).toBe('Asia/Seoul')
    expect(d.natalPillars.day).toMatch(/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/)
    expect(d.natalPillars.hour).toMatch(/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/)
    expect(d.daeunNow).toEqual({
      pillar: '丁丑',
      from: '2023-05-15',
      around: false,
      exactTurn: null,
      next: { pillar: '丙子', from: '2033-05-15' },
    })
    expect(d.annual).toMatchObject({ year: 2026, pillar: '丙午', from: '2026-02-04' })
    // (this frozen v16 capture has no `now and next` block, so no next-annual relations are read)
    expect(d.annual!.next).toEqual({
      year: 2027,
      pillar: '丁未',
      from: '2027-02-04',
      relations: null,
    })
    expect(d.monthly).toMatchObject({
      pillar: '庚子',
      from: '2026-12-07',
      beganToday: true,
      next: { pillar: '辛丑', from: '2027-01-05' },
    })
    expect(d.transits.length).toBeGreaterThanOrEqual(8)
    expect(d.fastExacts.length).toBeGreaterThan(5)
    expect(d.slowExacts.length).toBeGreaterThan(10)
    expect(d.stationLines).toBe(1)
    expect(d.stations[0]).toEqual({ body: 'Saturn', kind: 'D', ymd: '2026-12-11' })
    expect(d.eclipses.map((e) => e.ymd)).toEqual([
      '2027-02-07',
      '2027-02-21',
      '2027-07-19',
      '2027-08-02',
      '2027-08-17',
    ])
    expect(d.solarReturn).toMatchObject({ inForce: '2026-05-15', next: '2027-05-15' })
    expect(d.solarReturn!.chart).toMatch(/^ASC Gemini/)
    expect(d.profection!.cur).toEqual({
      age: 36,
      house: 1,
      sign: 'Virgo',
      lord: 'Mercury',
      lordSign: 'Taurus',
      lordHouse: 8,
      from: '2026-05-15',
    })
    expect(d.profection!.next).toMatchObject({
      age: 37,
      house: 2,
      sign: 'Libra',
      lord: 'Venus',
      from: '2027-05-15',
    })
    expect(d.zr!.parts.find((p) => p.level === 2)).toMatchObject({
      sign: 'Leo',
      from: '2026-07-15',
      tags: 'peak',
      next: { sign: 'Virgo', from: '2028-02-14' },
    })
    expect(d.monthsAhead.length).toBe(11)
    expect(d.daily.length).toBe(8)
    expect(d.daily[0]).toMatchObject({
      ymd: '2026-12-07',
      weekday: 'Mon',
      today: true,
      pillar: '乙卯',
    })
  })

  it('B3 (city unknown): Los Angeles clock, SR without chart, no Profection/ZR', () => {
    const { d } = destinyFixture('B3_la_city_unknown')
    expect(d.today).toBe('2026-12-06')
    expect(d.clockTz).toBe('America/Los_Angeles')
    expect(d.solarReturn).toEqual({
      inForce: '2026-03-09',
      chart: '',
      next: '2027-03-10',
      raw: 'solar return 2026-03-09 (in force) · next return 2027-03-10',
    })
    expect(d.profection).toBeNull()
    expect(d.zr).toBeNull()
    expect(d.monthly!.from).toBe('2026-12-06')
  })

  it('C (time unknown): three pillars, day alternative, Moon~ and P-Moon~', () => {
    const { d, text } = destinyFixture('C_seoul_time_unknown')
    expect(d.natalPillars.hour ?? null).toBeNull()
    expect(d.dayAlt).toEqual([{ alt: '甲午', hm: '00:32', before: true }])
    expect(d.natalMoon).toBeTruthy()
    expect(d.progression).toContain('P-Moon~ Scorpio 2°–15°')
    expect(d.monthsAhead.find((r) => r.ymd === '2027-07-07')!.relations).toBe('no natal relation')
    // the mask notice (`# Birth time unknown — … ASC, MC and houses are masked`) is the only mention
    expect(
      text
        .split('\n')
        .filter((l) => !l.startsWith('# '))
        .join('\n')
    ).not.toMatch(/\bASC\b/)
  })

  it('D (late 子 hour): profection and ZR boundaries on 12-31, next L2 from 2027-09-01', () => {
    const { d } = destinyFixture('D_seoul_late_zi')
    expect(d.profection!.cur).toMatchObject({
      age: 35,
      house: 12,
      sign: 'Virgo',
      from: '2025-12-31',
    })
    expect(d.profection!.next).toMatchObject({
      age: 36,
      house: 1,
      sign: 'Libra',
      lord: 'Venus',
      from: '2026-12-31',
    })
    expect(d.zr!.parts.find((p) => p.level === 2)!.next).toEqual({
      sign: 'Cancer',
      from: '2027-09-01',
    })
    expect(d.solarReturn).toMatchObject({ inForce: '2025-12-31', next: '2026-12-31' })
  })

  it('every captured context has full dates only and no inclusive ends', () => {
    for (const id of [
      'A_seoul_known',
      'B3_la_city_unknown',
      'C_seoul_time_unknown',
      'D_seoul_late_zi',
    ]) {
      const { text } = destinyFixture(id)
      expect(bareShortDates(text), id).toEqual([])
      expect(inclusiveEnds(text), id).toEqual([])
    }
  })
})

describe('couple rows: one half of facts per person', () => {
  it('a month row: ten gods, elements, relations, love signs, slow planets, the pair column', () => {
    const r = coupleRow(
      '2027-03-05~2027-04-04 癸卯 (now) | A (Hurting Officer/Direct Wealth): Water balancing/Wood rival · 卯午 break year · 卯辰 harm day · planets Jupiter [sextile] MC 2027-03-21 R, Saturn [square] Moon 2027-03-28 | B (Eating God/Indirect Wealth): Water helper/Wood balancing · 卯酉 clash day · partner star, seat clash | pair: 卯酉 clash on the 辰酉 union'
    )!
    expect(r).toMatchObject({
      key: '2027-03-05',
      through: '2027-04-04',
      pillar: '癸卯',
      now: true,
    })
    expect(r.A).toEqual({
      age: null,
      areas: '',
      tenGods: 'Hurting Officer/Direct Wealth',
      elements: 'Water balancing/Wood rival',
      relations: '卯午 break year · 卯辰 harm day',
      loveSigns: [],
      houses: null,
      sky: ['Jupiter [sextile] MC 2027-03-21 R', 'Saturn [square] Moon 2027-03-28'],
      milestones: [],
    })
    expect(r.B).toMatchObject({
      relations: '卯酉 clash day',
      loveSigns: ['partner star', 'seat clash'],
      sky: [],
    })
    expect(r.pair).toBe('卯酉 clash on the 辰酉 union')
  })

  it('a year row and a ten-year cycle', () => {
    const r = coupleRow(
      '2028 戊申 | A 38 (Indirect Resource/Companion): Earth helper/Metal neither · 戊癸 combine hour · void 申 · J12→1→2 S8 | B 40 (Direct Resource/Rob Wealth): Earth burdening/Metal rival · no natal relation · J10→11 S5→6 · Neptune square 2028-05-12'
    )!
    expect(r).toMatchObject({ key: '2028', through: null, pillar: '戊申', now: false, pair: null })
    expect(r.A).toMatchObject({
      age: 38,
      relations: '戊癸 combine hour · void 申',
      houses: 'J12→1→2 S8',
    })
    expect(r.B).toMatchObject({
      relations: 'no natal relation',
      milestones: ['Neptune square 2028-05-12'],
    })
    expect(
      coupleCycle(
        'A 43~52 2033-09-13~2043-09-12 丙子 (Seven Killings/Hurting Officer): Fire burdening/Water balancing · 子午 clash year · partner star · to B 丙辛 combine day, 子酉 break day'
      )
    ).toMatchObject({
      who: 'A',
      startAge: 43,
      endAge: 52,
      from: '2033-09-13',
      through: '2043-09-12',
      pillar: '丙子',
      toPartner: ['丙辛 combine day', '子酉 break day'],
      facts: { relations: '子午 clash year', loveSigns: ['partner star'] },
    })
  })

  it('an at-a-glance line, and an old tagged row that is no longer a couple row', () => {
    expect(
      coupleGlance('at a glance · day branch clashed: A 2018, 2030~2031 · B none · both 2030')
    ).toEqual({
      fact: 'day branch clashed',
      A: ['2018', '2030~2031'],
      B: [],
      both: ['2030'],
    })
    expect(
      coupleGlance(
        'at a glance · with the burdening element: A 2026~2027 · B none (this chart has no burdening element)'
      )
    ).toMatchObject({ A: ['2026~2027'], B: [] })
    expect(coupleRow('2027-03-05 癸卯 B- · seat A harm, B clash · tie shaken')).toBeNull()
  })
})

describe('parseCompat on the captured P2 context', () => {
  const c = parseCompat(read('compat.P2.txt'))

  it('meta, natal core (A time and city unknown) and the Timing header', () => {
    expect(c.meta.A).toContain('timeUnknown=true')
    expect(c.meta.A).toContain('day pillar 庚子 (辛丑 if born 22:53 or later)')
    expect(c.natalCore.A).toMatchObject({
      pillars: ['乙亥', '己卯', '庚子'],
      hourUnknown: true,
      asc: 'unknown',
    })
    expect(c.natalCore.A!.moon.varies).toBe(true)
    expect(c.natalCore.A!.moon.range!.start).toMatchObject({ sign: 'Gemini', deg: 29, min: 10 })
    expect(c.natalCore.B).toMatchObject({
      pillars: ['壬申', '丁未', '戊戌', '辛酉'],
      hourUnknown: false,
    })
    expect(c.natalCore.B!.asc).toEqual({ sign: 'Capricorn', deg: 7 })
    expect(c.natalCore.B!.moon).toMatchObject({ varies: false, sign: 'Aries', deg: 16 })
    expect(c.clockTz).toBe('America/Los_Angeles')
    expect(c.today).toBe('2026-12-06')
  })

  it('daeun, annual, month and the per-person relation lines', () => {
    // 이 갈무리는 생일로 적던 때의 글이다 — 지금은 정밀 전환일('from around …')을 적는다.
    expect(c.daeun.A).toEqual({
      pillar: '壬午',
      from: '2023-03-10',
      around: false,
      exactTurn: null,
      next: { pillar: '癸未', from: '2033-03-10' },
    })
    expect(c.daeun.B).toMatchObject({
      pillar: '庚戌',
      from: '2017-07-21',
      next: { pillar: '辛亥', from: '2027-07-21' },
    })
    expect(c.annual).toMatchObject({
      year: 2026,
      pillar: '丙午',
      from: '2026-02-03',
      next: { year: 2027, pillar: '丁未', from: '2027-02-03' },
    })
    expect(c.month).toMatchObject({
      pillar: '庚子',
      from: '2026-12-06',
      beganToday: true,
      next: { pillar: '辛丑', from: '2027-01-05' },
    })
    expect(c.pillarRelations.map((r) => r.pillar)).toEqual(['丙午', '丁未', '庚子'])
    expect(c.pillarRelations[1].B).toBe(
      '丁壬 combine year · 未戌 punishment,break day · daeun 庚戌: 未戌 punishment,break'
    )
  })

  it('months ahead, eclipses and the shared stations line', () => {
    expect(c.monthsAhead).toHaveLength(11)
    expect(c.monthsAhead[0]).toMatchObject({ ymd: '2027-01-05', pillar: '辛丑' })
    expect(
      c.monthsAhead
        .filter((r) => r.voidSides!.A || r.voidSides!.B)
        .map((r) => [r.ymd, r.pillar, r.voidSides])
    ).toEqual([
      ['2027-04-04', '甲辰', { A: true, B: true }],
      ['2027-05-05', '乙巳', { A: true, B: true }],
    ])
    expect(c.eclipses.map((e) => [e.ymd, e.sides!.A.length, e.sides!.B.length])).toEqual([
      ['2027-02-06', 0, 5],
      ['2027-02-20', 1, 0],
      ['2027-07-18', 1, 0],
      ['2027-08-02', 1, 2],
      ['2027-08-17', 1, 1],
    ])
    expect(c.eclipses[3].sides!.A[0]).toMatchObject({ target: 'Venus', targetVaries: true })
    expect(c.stationLines).toBe(1)
    expect(c.stations).toHaveLength(18)
    expect(c.stations[0]).toEqual({ body: 'Saturn', kind: 'D', ymd: '2026-12-10' })
  })

  it('slow transits per side: in-orb rows then by-body exact rows', () => {
    const inorbA = c.slow.A.filter((t) => t.kind === 'inorb')
    expect(inorbA.map((t) => `${t.body} ${t.target}${t.targetVaries ? '~' : ''}`)).toEqual([
      'Saturn Lilith',
      'Neptune Pluto',
      'Node Mercury~',
      'Saturn Venus~',
      'Neptune Uranus',
      'Jupiter Mercury~',
      'Uranus Pluto',
    ])
    expect(inorbA[3]).toMatchObject({
      orb: 1.4,
      stations: ['2026-12-10'],
      exacts: [{ ymd: '2027-01-19', retro: false }],
      leavesOrb: '2027-02-21',
    })
    const satMerc = c.slow.A.find(
      (t) => t.kind === 'slow' && t.body === 'Saturn' && t.target === 'Mercury'
    )!
    expect(satMerc).toMatchObject({ aspect: 'sextile', targetVaries: true })
    expect(satMerc.exacts).toEqual([
      { ymd: '2027-06-04', retro: false },
      { ymd: '2027-10-17', retro: true },
    ])
    expect(c.slow.B[0]).toMatchObject({
      kind: 'inorb',
      body: 'Saturn',
      aspect: 'square',
      target: 'ASC',
      orb: 0.4,
      leavesOrb: '2027-02-04',
    })
    const nodeChiron = c.slow.B.find((t) => t.body === 'Node' && t.target === 'Chiron')!
    expect(nodeChiron.exacts.map((e) => e.ymd)).toEqual([
      '2027-07-17',
      '2027-07-22',
      '2027-08-05',
      '2027-08-11',
      '2027-08-19',
    ])
    expect(duplicates(exactKeys(c.slow.A))).toEqual([])
    expect(duplicates(exactKeys(c.slow.B))).toEqual([])
  })
})

describe('facts-only daily blocks — now and next, AT A GLANCE, LOVE YEARS', () => {
  const EN = [
    '<daily_context>',
    '# Today: 2026-12-07 (Asia/Seoul)',
    '',
    '## TIMING',
    'Annual 2026 丙午 (Seven Killings/Direct Officer) from 2026-02-04 · next 2027 丁未 (Direct Officer/Direct Resource) from 2027-02-04',
    'Monthly 庚子 (Companion/Hurting Officer) from 2026-12-07 (began today) · next 辛丑 from 2027-01-05',
    'now and next (columns as in LIFE MAP):',
    '  decade 丁丑: Fire burdening/Earth helper · 丑午 harm,resentment year',
    '  annual 2026 丙午: Fire burdening x2 · 午午 punishment year · partner star',
    '  next annual 2027 丁未: Fire burdening/Earth helper · 未午 union year · 丁癸 clash hour · partner star',
    '  month 庚子: Metal neither/Water balancing · 子午 clash year',
    '',
    '## AT A GLANCE (an index of the year and month rows above by part of life; A~B = from A through B)',
    'love and people (day branch): year 2027 partner star · 2026-12-07~2027-01-04 (now) 子申辰 trine year,day (Water), partner star · planets Saturn now~2027-03-07 ([square] Venus 2027-02-24)',
    'work (month pillar): 2027-01-05~2027-02-03 丑巳 half-trine',
    '',
    '## LOVE YEARS (for when to marry or meet someone: 2027~2038 ranked by code)',
    'rank 1: 2032 壬子 turns 42, partner star, Jupiter in the 7th house',
    'rank 2 (tie): 2034 甲寅 turns 44, seat union · 2035 乙卯 turns 45, partner star',
    '</daily_context>',
  ].join('\n')

  it('next-annual relations come from the now-and-next row, without elements and love signs', () => {
    const d = parseDestiny('', EN)
    expect(d.annual).toMatchObject({ year: 2026, pillar: '丙午', from: '2026-02-04' })
    expect(d.annual!.next).toEqual({
      year: 2027,
      pillar: '丁未',
      from: '2027-02-04',
      relations: '未午 union year · 丁癸 clash hour',
    })
    expect(d.monthly).toMatchObject({ pillar: '庚子', beganToday: true })
  })

  it('AT A GLANCE items: ranges, whole years, now, the slow planets', () => {
    const g = areaIndex(EN)!
    expect(g.areas.get('love and people (day branch)')).toEqual({
      items: [
        { key: 'year 2027', now: false, facts: ['partner star'] },
        {
          key: '2026-12-07',
          start: '2026-12-07',
          end: '2027-01-04',
          now: true,
          facts: ['子申辰 trine year,day (Water)', 'partner star'],
        },
      ],
      sky: 'Saturn now~2027-03-07 ([square] Venus 2027-02-24)',
    })
    expect(g.areas.get('work (month pillar)')!.items).toEqual([
      expect.objectContaining({ start: '2027-01-05', now: false, facts: ['丑巳 half-trine'] }),
    ])
    expect(areaIndex('## DAILY\nx')).toBeNull()
  })

  it('KO index and LOVE YEARS in both languages, with and without pillars', () => {
    const ko = [
      '## 한눈에 (위 해·달 줄을 삶의 영역별로 찾아보는 색인; A~B = A부터 B까지)',
      '일(월주): 2027년 전체 丁癸 충 · 2026-12-07~2027-01-04 (지금) 子卯 형 · 행성 토성 지금~2027-03-07 ([사각] 금성)',
      '',
      '## 연애의 해 (결혼·만남 시기용)',
      '1위 (동점): 2032 만 42세가 되는 해, 목성 7하우스 · 2034 甲寅 만 44세가 되는 해, 배우자 십성',
    ].join('\n')
    expect(areaIndex(ko)!.areas.get('일(월주)')).toEqual({
      items: [
        { key: '2027년 전체', now: false, facts: ['丁癸 충'] },
        {
          key: '2026-12-07',
          start: '2026-12-07',
          end: '2027-01-04',
          now: true,
          facts: ['子卯 형'],
        },
      ],
      sky: '토성 지금~2027-03-07 ([사각] 금성)',
    })
    expect(loveYears(ko)).toEqual([
      {
        rank: 1,
        tie: true,
        years: [
          { year: 2032, age: 42, signs: ['목성 7하우스'] },
          { year: 2034, age: 44, signs: ['배우자 십성'] },
        ],
      },
    ])
    expect(loveYears(EN)).toEqual([
      {
        rank: 1,
        tie: false,
        years: [{ year: 2032, age: 42, signs: ['partner star', 'Jupiter in the 7th house'] }],
      },
      {
        rank: 2,
        tie: true,
        years: [
          { year: 2034, age: 44, signs: ['seat union'] },
          { year: 2035, age: 45, signs: ['partner star'] },
        ],
      },
    ])
  })
})
