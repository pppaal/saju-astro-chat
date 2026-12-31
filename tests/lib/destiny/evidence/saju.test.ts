/**
 * The saju relation tables (src/lib/destiny/evidence/saju): three made-up charts worked out by hand from the
 * letters, and a second count for random births from the short tables below, typed here and not taken from
 * the engine. Made-up births only.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const log = vi.hoisted(() => ({ warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() }))
vi.mock('@/lib/logger', () => ({ logger: log }))

import { buildCoupleRawTables } from '@/lib/compatibility/coupleRawTables'
import { sajuBirthRelations, sajuTodayRelations } from '@/lib/destiny/evidence/saju'
import { byStrengthAlone } from '@/lib/destiny/evidence/saju/helpful'
import { nearestBand } from '@/lib/destiny/evidence/saju/rulings'
import { gapsIn } from '@/lib/destiny/rawTables/check'
import { loadRawPerson, type RawPerson, type RawPersonOptions } from '@/lib/destiny/rawTables/load'
import { ownNeeds } from '@/lib/destiny/rawTables/manifest'
import { buildRawTables, sheetOf, written, type Rows } from '@/lib/destiny/rawTables/person'
import type { SheetPerson } from '@/lib/destiny/sheetRows'
import { getStemElement } from '@/lib/saju/stemBranchUtils'
import { strengthClassOf } from '@/lib/saju/strengthScore'
import type { FiveElement } from '@/lib/saju/types'

const LANGS = ['en', 'ko'] as const
type Lang = (typeof LANGS)[number]
const NOW = new Date('2026-12-30T03:00:00Z')
const PERSON: SheetPerson = {
  birthDate: '1991-04-23',
  birthTime: '06:15',
  birthTimeUnknown: false,
  birthCityUnknown: false,
  sex: 'female',
  timeZone: 'Asia/Seoul',
  latitude: 35.87,
  longitude: 128.6,
}
const born = (birthDate: string, birthTime: string, over: Partial<SheetPerson> = {}) => ({
  ...PERSON,
  birthDate,
  birthTime,
  ...over,
})
/** 辛未 壬辰 癸亥 乙卯. */
const A = PERSON
/** 戊辰 壬戌 丁酉 己酉. */
const B = born('1988-10-09', '17:40', { sex: 'male', latitude: 35.18, longitude: 129.08 })
/** 甲戌 丁卯 辛丑 甲午. */
const C = born('1994-03-16', '12:50', { latitude: 37.57, longitude: 126.98 })

const OPTS = { now: NOW, sources: { saju: true, astro: false }, evidence: 1 } as const
const load = (p: SheetPerson, over: Partial<RawPersonOptions> = {}) =>
  loadRawPerson(p, { ...OPTS, ...over })
const tablesOf = (raw: RawPerson, lang: Lang): Record<string, readonly string[]> =>
  Object.fromEntries(
    [...sajuBirthRelations(raw, lang), ...sajuTodayRelations(raw, lang)].map(([name, rows]) => [
      name,
      rows(),
    ])
  )
const [LINKS, RULINGS, CYCLES, MONTHS] = [
  'saju links',
  'saju rulings',
  'saju cycles and years',
  'saju years and months',
]
beforeEach(() => vi.clearAllMocks())

describe('three charts worked out by hand', () => {
  it('辛未 壬辰 癸亥 乙卯: what the letters do', async () => {
    expect(tablesOf(await load(A), 'ko')[LINKS].slice(1, -1)).toEqual([
      '월령: 辰(본기 戊 정관) | 투출: 乙(여기) 시 천간',
      '통근(지지 속 같은 오행, 글자가 다르면 괄호에): 연 辛 없음 | 월 壬 일지 본기, 월지 중기(癸) | 일 癸 일지 본기(壬), 월지 중기 | 시 乙 시지 본기, 연지 중기, 일지 중기(甲), 월지 여기',
      '득지: 예 | 인성·비겁: 일간 말고 7글자 가운데 3 | 관살혼잡: 예, 정관 월지, 편관 연지',
      '한 글자 빠진 합(+빠진 글자; 방합은 그 글자의 해, 삼합의 해는 세운 표): 방합(목) 卯辰+寅 1998, 2010, 2022, 2034, 2046, 2058, 2070',
      '해와 원국 기둥: 복음 연주 2051, 월주 2012·2072, 일주 2043, 시주 2035 | 반음 연주 2045, 월주 2006·2066, 일주 2037, 시주 2041',
    ])
  })
  it('辛未 壬辰 癸亥 乙卯: the years of each cycle, the months of each year', async () => {
    const tables = tablesOf(await load(A), 'ko')
    expect(tables[CYCLES].slice(1, 5)).toEqual([
      '4~14세 癸巳 | 1995* 충, 1997 천간충, 1998 천간합·형·해, 2002 방합(화, 원국 未), 2004 육합·형·파, 2005* 반합',
      '14~24세 甲午 | 2006 반합, 2008 충, 2009 천간합·해, 2010 천간충·반합, 2011 파, 2013 방합(화, 원국 未), 2014 복음·형, 2015* 육합',
      '24~34세 乙未 | 2015* 복음, 2018 형·파, 2020 천간합·해, 2021 반음, 2023 반합',
      '34~44세 丙申 | 2025* 육합·형·파, 2031 천간합·해, 2032 천간충·삼합(수, 원국 辰), 2034 충',
    ])
    expect(tables[MONTHS].slice(1, 3)).toEqual([
      '2026 丙午 | 6월 형, 7월 육합, 10월 반합, 12월 충, 2027년 1월 천간합·해',
      '2027 丁未 | 2월 천간합·방합(목, 원국 卯辰), 3월 천간충·반합, 6월 육합, 7월 복음, 10월 형·파, 12월 천간합·해, 2028년 1월 반음',
    ])
  })
  it('戊辰 壬戌 丁酉 己酉: no root in its own branch, one kind of officer', async () => {
    const tables = tablesOf(await load(B), 'ko')
    expect(tables[LINKS].slice(1, -1)).toEqual([
      '월령: 戌(본기 戊 상관) | 투출: 戊(본기) 연 천간',
      '통근(지지 속 같은 오행, 글자가 다르면 괄호에): 연 戊 연지 본기, 월지 본기 | 월 壬 연지 중기(癸) | 일 丁 월지 중기 | 시 己 연지 본기(戊), 월지 본기(戊)',
      '득지: 아님 | 인성·비겁: 일간 말고 7글자 가운데 0 | 관살혼잡: 아님, 정관 월 천간',
      '한 글자 빠진 합(+빠진 글자; 방합은 그 글자의 해, 삼합의 해는 세운 표): 방합(금) 酉戌+申 1992, 2004, 2016, 2028, 2040, 2052, 2064, 2076',
      '해와 원국 기둥: 복음 연주 2048, 월주 2042, 일주 2017·2077, 시주 2029 | 반음 월주 2036, 일주 2023',
    ])
    // The combination of 丁 and 壬 is named, and why it is only a combination: a 戌 month, one wood letter.
    expect(tables[RULINGS]).toContain(
      '일간의 합 丁壬(목): 합화 아님, 모자란 조건: 목의 달, 지장간까지 목 다섯'
    )
  })
  it('甲戌 丁卯 辛丑 甲午: a cycle and a year complete what the chart began', async () => {
    const tables = tablesOf(await load(C), 'ko')
    expect(tables[LINKS].slice(1, -1)).toEqual([
      '월령: 卯(본기 乙 편재) | 투출: 없음',
      '통근(지지 속 같은 오행, 글자가 다르면 괄호에): 연 甲 월지 본기(乙) | 월 丁 시지 본기, 연지 중기, 시지 여기(丙) | 일 辛 일지 중기, 연지 여기 | 시 甲 월지 본기(乙)',
      '득지: 예 | 인성·비겁: 일간 말고 7글자 가운데 2 | 관살혼잡: 아님, 편관 월 천간·시지',
      '한 글자 빠진 합(+빠진 글자; 방합은 그 글자의 해, 삼합의 해는 세운 표): 삼합(화) 午戌+寅',
      '해와 원국 기둥: 복음 연주 2054, 월주 2047, 일주 2021·2081, 시주 2014·2074 | 반음 연주 2000·2060, 월주 2053, 일주 2015·2075, 시주 2020·2080',
    ])
    // 丙寅 with 庚辰 needs the 卯 of the chart; 寅午 stays a half, the chart holds 午 already.
    expect(tables[CYCLES][1].split(' | ').slice(1)).toEqual([
      '2000 방합(목, 원국 卯), 2001 천간합·형·해, 2002 천간충·반합, 2004 충, 2007* 육합·파',
    ])
  })
})

// ─── A second count ──────────────────────────────────────────────────────────────────

const pairsOf = (s: string) => (x: string, y: string) =>
  s.split(' ').some((p) => p === x + y || p === y + x)
const STEM = { 천간합: pairsOf('甲己 乙庚 丙辛 丁壬 戊癸'), 천간충: pairsOf('甲庚 乙辛 丙壬 丁癸') }
const BRANCH = {
  충: pairsOf('子午 丑未 寅申 卯酉 辰戌 巳亥'),
  육합: pairsOf('子丑 寅亥 卯戌 辰酉 巳申 午未'),
  // 寅申 and 丑未 are clashes here, not punishments (CONVENTIONS 8.2).
  형: pairsOf('寅巳 巳申 丑戌 戌未 子卯 辰辰 午午 酉酉 亥亥'),
  파: pairsOf('子酉 丑辰 寅亥 卯午 巳申 未戌'),
  해: pairsOf('子未 丑午 寅巳 卯辰 申亥 酉戌'),
  반합: pairsOf('申子 子辰 亥卯 卯未 寅午 午戌 巳酉 酉丑'),
}
const TRIOS = [
  ...'申子辰수 亥卯未목 寅午戌화 巳酉丑금'.split(' ').map((t) => ['삼합', t]),
  ...'寅卯辰목 巳午未화 申酉戌금 亥子丑수'.split(' ').map((t) => ['방합', t]),
].map(([name, t]) => ({ name, letters: t.slice(0, 3), element: t[3] }))
interface Pair {
  stem: string
  branch: string
}
/** Completed only by all the new letters together with the chart. */
function wholeWith(own: readonly string[], added: readonly string[]) {
  if (added.some((x, i) => own.includes(x) || added.indexOf(x) !== i)) return []
  return TRIOS.flatMap(({ name, letters, element }) => {
    const rest = [...letters].filter((x) => !added.includes(x))
    const fits =
      added.length + rest.length === 3 && rest.length && rest.every((x) => own.includes(x))
    return fits ? [{ name, text: `${name}(${element}, 원국 ${rest.join('')})` }] : []
  })
}
const isBoth = (x: Pair, y: Pair) => STEM.천간충(x.stem, y.stem) && BRANCH.충(x.branch, y.branch)
const isSame = (x: Pair, y: Pair) => x.stem === y.stem && x.branch === y.branch
function meets(own: readonly string[], x: Pair, y: Pair): string[] {
  const both = isBoth(x, y)
  const whole = wholeWith(own, [x.branch, y.branch])
  return [
    ...(isSame(x, y) ? ['복음'] : []),
    ...(both ? ['반음'] : []),
    ...Object.entries(STEM).flatMap(([n, is]) =>
      is(x.stem, y.stem) && !(both && n === '천간충') ? [n] : []
    ),
    ...Object.entries(BRANCH).flatMap(([n, is]) => {
      if (!is(x.branch, y.branch) || (both && n === '충')) return []
      return n === '반합' && whole.some((w) => w.name === '삼합') ? [] : [n]
    }),
    ...whole.map((w) => w.text),
  ]
}
const NAMES = { year: '연', month: '월', day: '일', time: '시' } as const
const chartOf = (raw: RawPerson) => {
  const { pillars } = raw.view.saju!.facts
  return (['year', 'month', 'day', 'time'] as const).flatMap((k) => {
    const x = pillars[k]
    return x ? [{ name: NAMES[k], stem: x.stem, branch: x.branch }] : []
  })
}
/** With the chart, only what the older tables leave out. */
function alone(chart: ReturnType<typeof chartOf>, x: Pair): string[] {
  const at = (is: typeof isSame, name: string) => {
    const where = chart.filter((p) => is(p, x)).map((p) => p.name)
    return where.length ? [`${name}(원국 ${where.join('·')}주)`] : []
  }
  const own = chart.map((p) => p.branch)
  const seasons = wholeWith(own, [x.branch]).filter((w) => w.name === '방합')
  return [...at(isSame, '복음'), ...at(isBoth, '반음'), ...seasons.map((w) => w.text)]
}
const listed = (cells: Array<[string, string[]]>) =>
  cells
    .flatMap(([when, names]) => (names.length ? [`${when} ${names.join('·')}`] : []))
    .join(', ') || '없음'

function secondCycles(raw: RawPerson): string[] {
  const chart = chartOf(raw)
  const own = chart.map((p) => p.branch)
  const years = raw.view.map!.years as Array<Pair & { year: number; from: string; through: string }>
  return raw.view.map!.cycles.flatMap((c) => {
    const inside = years.filter((y) => y.through >= c.from && y.from <= c.through)
    const part = (y: (typeof years)[number]) => y.from < c.from || y.through > c.through
    if (!inside.length) return []
    const met = listed(inside.map((y) => [`${y.year}${part(y) ? '*' : ''}`, meets(own, c, y)]))
    return [[`${c.stem}${c.branch}`, ...alone(chart, c), met].join(' | ')]
  })
}
function secondMonths(raw: RawPerson): string[] {
  const chart = chartOf(raw)
  const own = chart.map((p) => p.branch)
  return [...new Set(raw.months.map((m) => m.sajuYear))].map((year) => {
    const pair = {
      stem: '庚辛壬癸甲乙丙丁戊己'[year % 10],
      branch: '申酉戌亥子丑寅卯辰巳午未'[year % 12],
    }
    const cells = raw.months
      .filter((m) => m.sajuYear === year)
      .map((m): [string, string[]] => {
        const [y, month] = m.startDate.split('-').map(Number)
        return [
          `${y === year ? '' : `${y}년 `}${month}월`,
          [...meets(own, pair, m), ...alone(chart, m)],
        ]
      })
    return `${year} ${pair.stem}${pair.branch} | ${listed(cells)}`
  })
}
const HIDDEN: Record<string, string> = Object.fromEntries(
  // The main stem first, then the middle, then the residual one.
  '子癸 丑己辛癸 寅甲丙戊 卯乙 辰戊癸乙 巳丙庚戊 午丁己丙 未己乙丁 申庚壬戊 酉辛 戌戊丁辛 亥壬甲戊'
    .split(' ')
    .map((x) => [x[0], x.slice(1)])
)
const layerOf = (branch: string, at: number) =>
  HIDDEN[branch].length === 1 ? '본기' : ['본기', '중기', '여기'][at]
const ELEMENT = (stem: string) => Math.floor('甲乙丙丁戊己庚辛壬癸'.indexOf(stem) / 2)
function secondRoots(raw: RawPerson): string {
  const chart = chartOf(raw)
  return chart
    .map(({ name, stem }) => {
      const roots = [0, 1, 2].flatMap((at) =>
        chart.flatMap((p) => {
          const h = HIDDEN[p.branch][at]
          if (!h || ELEMENT(h) !== ELEMENT(stem)) return []
          return [`${p.name}지 ${layerOf(p.branch, at)}${h === stem ? '' : `(${h})`}`]
        })
      )
      return `${name} ${stem} ${roots.join(', ') || '없음'}`
    })
    .join(' | ')
}
function secondMissing(raw: RawPerson): string {
  const own = chartOf(raw).map((p) => p.branch)
  const years = raw.view.map!.years
  const cells = TRIOS.flatMap(({ name, letters, element }) => {
    const lost = [...letters].filter((x) => !own.includes(x))
    if (lost.length !== 1) return []
    const when = name === '방합' ? years.filter((y) => y.branch === lost[0]).map((y) => y.year) : []
    const have = letters.replace(lost[0], '')
    return [`${name}(${element}) ${have}+${lost[0]}${when.length ? ` ${when.join(', ')}` : ''}`]
  })
  return cells.join(' | ') || '없음'
}
function secondYears(raw: RawPerson): string {
  const chart = chartOf(raw)
  const years = raw.view.map!.years.filter((y) => y.year > raw.view.map!.years[0].year || y.age)
  const cell = (is: typeof isSame) =>
    chart
      .flatMap((p) => {
        const hit = years.filter((y) => is(p, y as Pair)).map((y) => y.year)
        return hit.length ? [`${p.name}주 ${hit.join('·')}`] : []
      })
      .join(', ') || '없음'
  return `복음 ${cell(isSame)} | 반음 ${cell(isBoth)}`
}

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}
function randomPeople(count: number, seed: number): SheetPerson[] {
  const pick = seeded(seed)
  const two = (n: number) => String(n).padStart(2, '0')
  return Array.from({ length: count }, () => {
    const day = new Date(Date.UTC(1932 + Math.floor(pick() * 93), 0, 1 + Math.floor(pick() * 365)))
    const time = `${two(Math.floor(pick() * 24))}:${two(Math.floor(pick() * 60))}`
    return born(day.toISOString().slice(0, 10), time, {
      birthTimeUnknown: pick() < 0.25,
      sex: ([null, 'female', 'male', 'female', 'male', 'female'] as const)[Math.floor(pick() * 6)],
    })
  })
}

describe('random births against the second count', () => {
  const people = randomPeople(260, 20270)
  const all: Array<{ p: SheetPerson; raw: RawPerson }> = []
  const about = (p: SheetPerson) =>
    `${p.birthDate} ${p.birthTimeUnknown ? '?' : p.birthTime} ${p.sex}`
  const loaded = async () => {
    if (!all.length) for (const p of people) all.push({ p, raw: await load(p) })
    return all
  }
  const after = (line: string) => line.slice(line.indexOf(': ') + 2)

  it('every cycle, year and month', async () => {
    for (const { p, raw } of await loaded()) {
      const tables = tablesOf(raw, 'ko')
      if (p.sex) {
        const rows = tables[CYCLES].slice(1).map((r) => r.replace(/^\d+~\d+세 /, ''))
        expect(rows, about(p)).toEqual(secondCycles(raw))
      } else expect(tables, about(p)).not.toHaveProperty(CYCLES)
      expect(tables[MONTHS].slice(1), about(p)).toEqual(secondMonths(raw))
    }
  }, 120_000)

  it('roots, combinations one letter short, years against a pillar', async () => {
    for (const { p, raw } of await loaded()) {
      const [, , roots, , missing, years] = tablesOf(raw, 'ko')[LINKS]
      expect(after(roots), about(p)).toBe(secondRoots(raw))
      expect(after(missing), about(p)).toBe(secondMissing(raw))
      expect(after(years), about(p)).toBe(secondYears(raw))
    }
  })

  it('every ruling is written, and says what the engine does', async () => {
    const texts: string[] = []
    for (const { p, raw } of await loaded()) {
      const { facts, natal } = raw.view.saju!
      const rows = tablesOf(raw, 'ko')[RULINGS]
      const head = (start: string) => rows.filter((r) => r.startsWith(start)).length
      expect([head('신강약: '), head('격국: ')], about(p)).toEqual([1, 1])
      expect(head('용신 '), about(p)).toBe(natal.roles ? 1 : 0)
      texts.push(...rows)
      // Strength alone is read again by the same rule: the engine gives it when season comes first.
      const { yongsin: y, strengthLevel5, johuYongsin } = facts
      const day = getStemElement(facts.pillars.day.stem) as FiveElement
      const strong = strengthClassOf(strengthLevel5!) === 'strong'
      const strength = byStrengthAlone(day, strong)
      if (y!.yongsinType === '조후용신')
        expect(y!.secondaryYongsin ?? y!.primaryYongsin, about(p)).toBe(strength)
      if (y!.yongsinType === '억부용신') expect(y!.primaryYongsin, about(p)).toBe(strength)
      // A strong season need is set aside for one reason only: it controls a weak Day Master.
      const controls: Record<string, string> = { 목: '토', 토: '수', 수: '화', 화: '금', 금: '목' }
      if (johuYongsin!.rating >= 4 && y!.yongsinType !== '조후용신')
        expect(controls[johuYongsin!.primaryYongsin], about(p)).toBe(day)
    }
    // Rows left out for a word without a translation would be in the log.
    expect(log.error).not.toHaveBeenCalled()
    // Every kind of reason is among these people, so none of the words above went unread.
    const text = texts.join('\n')
    const kinds = [
      ...['투출 | ', '만 보고 정함', '건록 자리', '양인 자리', '본기가 겁재', '쪽을 따를 만큼'],
      ...['확신 높음', '확신 중간', '성격(이뤄짐)', '파격(깨짐)', '반성반파', '성패 규칙 없음'],
      ...[
        '통관(',
        '병약(',
        ': 조후, 필요도',
        '약한 일간을 극해',
        '이 격국은 보지 않고',
        '합화 아님',
      ],
    ]
    expect(kinds.filter((k) => !text.includes(k))).toEqual([])
  })

  it('every reason is true of the letters', async () => {
    const GENERATES = '목화토금수'
    const next = (e: string, by: number) => GENERATES[(GENERATES.indexOf(e) + by) % 5]
    const stems = '甲乙丙丁戊己庚辛壬癸'
    const GODS = [
      ['비견', '겁재'],
      ['식신', '상관'],
      ['편재', '정재'],
      ['편관', '정관'],
      ['편인', '정인'],
    ]
    const godOf = (day: string, x: string) =>
      GODS[(ELEMENT(x) - ELEMENT(day) + 5) % 5][(stems.indexOf(x) + stems.indexOf(day)) % 2]
    const GROUPS: Record<string, string[]> = {
      비겁: GODS[0],
      식상: GODS[1],
      재성: GODS[2],
      관성: GODS[3],
      인성: GODS[4],
    }
    let [factors, seconds, between, shown] = [0, 0, 0, 0]
    for (const { p, raw } of await loaded()) {
      const chart = chartOf(raw)
      const day = chart[2].stem
      const letters = chart.flatMap((x, i) => [...(i === 2 ? [] : [x.stem]), HIDDEN[x.branch][0]])
      const gods = letters.map((x) => godOf(day, x))
      const count = (name: string) =>
        gods.filter((g) => (GROUPS[name] ?? [name]).includes(g)).length
      const rows = tablesOf(raw, 'ko')[RULINGS]
      const row = (start: string) => rows.find((r) => r.startsWith(start)) ?? ''
      // '편인 있음', '편인 없음', '비견이나 겁재 2 이상'
      for (const [, names, how] of row('격국: ').matchAll(
        /(?:: |, )([가-힣]{2}(?:이나 [가-힣]{2})?) (있음|없음|\d 이상)/g
      )) {
        const most = Math.max(...names.split('이나 ').map(count))
        const least = how === '있음' ? 1 : parseInt(how, 10)
        expect(how === '없음' ? most === 0 : most >= least, `${about(p)} ${names} ${how}`).toBe(
          true
        )
        factors++
      }
      const top = row('격국: ').match(/격국: (.+)격 .*월지 (.)\(.+\) 투출/)
      if (top) {
        expect(HIDDEN[chart[1].branch], about(p)).toContain(top[2])
        expect(chart.filter((x, i) => i !== 2 && x.stem === top[2]).length).toBeGreaterThan(0)
        expect(godOf(day, top[2]), about(p)).toBe(top[1])
        shown++
      }
      const use = row('용신 ').match(/^용신 (.)\((..)\): (?:통관\((.)·(.) 사이\))?/)
      if (!use) continue
      const own = GENERATES[ELEMENT(day)]
      expect(GROUPS[use[2]], about(p)).toBe(
        GODS[(GENERATES.indexOf(use[1]) - GENERATES.indexOf(own) + 5) % 5]
      )
      if (use[3]) {
        expect([next(use[3], 1), next(use[1], 1)], about(p)).toEqual([use[1], use[4]])
        between++
      }
      const second = row('희신 ').match(
        /^희신 (.)\(..\), (용신을 생함|용신이 생함|용신을 극함|용신이 극함)/
      )
      if (!second) continue
      const step = (GENERATES.indexOf(use[1]) - GENERATES.indexOf(second[1]) + 5) % 5
      const words = ['', '용신을 생함', '용신을 극함', '용신이 극함', '용신이 생함']
      expect(second[2], about(p)).toBe(words[step])
      seconds++
    }
    expect(Math.min(factors, seconds, between, shown)).toBeGreaterThan(20)
  })

  it('a ruling can be followed by the reader: the parts make the score, a state has its reason', async () => {
    let bare = 0
    for (const { p, raw } of await loaded())
      for (const lang of LANGS) {
        const rows = tablesOf(raw, lang)[RULINGS]
        const cells = rows.find((r) => /^(신강약|Strength): /.test(r))!.split(' | ')
        const parts = cells[2].split(', ').map((x) => Number(x.split(' ').at(-1)))
        const sum = Math.max(0, Math.min(100, Math.round(parts.reduce((a, b) => a + b) * 10) / 10))
        expect(cells[0], about(p)).toMatch(new RegExp(` ${sum}/100$`))
        const structure = rows.find((r) => /^(격국|Structure): /.test(r))!
        // The third cell; a chart the rules give no structure has only one.
        const state = structure.split(' | ').at(-1)!
        expect(state, about(p)).not.toMatch(/^(partly formed|반성반파\(일부만 이뤄짐\))$/)
        if (/(nothing for or against found|받침도 걸림도 없음)$/.test(state)) bare++
        // The birth table already names it.
        expect(rows.join('\n'), about(p)).not.toMatch(/구신|(feeds the|second) unhelpful/)
      }
    expect(bare).toBeGreaterThan(20)
  })

  it('the second unhelpful element is not said to feed the first', async () => {
    const birth = async (evidence?: 0 | 1 | 2) => {
      const opts = { ...OPTS, evidence, lang: 'en' as const }
      const two = await buildCoupleRawTables({ a: A, b: B }, opts)
      return [(await buildRawTables(A, opts)).birth, two.birth]
    }
    for (const level of [0, 1, 2] as const)
      for (const text of await birth(level)) {
        expect(text).toMatch(/\| unhelpful: \w+ \| second unhelpful: \w+/)
        expect(text).not.toContain('feeds the unhelpful')
      }
    // The versions without evidence stay as they are.
    for (const text of await birth()) expect(text).toMatch(/\| feeds the unhelpful: \w+/)
  })

  it('nothing is missing, in both languages, and both say the same', async () => {
    const marks = (rows: readonly string[]) =>
      (rows.join(' ').match(/\d+(?:\.\d+)?|[\u4e00-\u9fff]/g) ?? []).sort().join(' ')
    for (const { p, raw } of await loaded()) {
      const texts = LANGS.map((lang) => {
        const [birth, today] = [sajuBirthRelations(raw, lang), sajuTodayRelations(raw, lang)]
        const sheet = sheetOf([...written('birth', birth), ...written('today', today)])
        const needs = ownNeeds(p, { ...OPTS, lang }).filter((n) =>
          [LINKS, RULINGS, CYCLES, MONTHS].includes(n.table)
        )
        expect(needs.length, about(p)).toBe(p.sex ? 4 : 3)
        expect(gapsIn(needs, sheet), about(p)).toEqual([])
        return sheet
      })
      const body = (text: string) => text.split('\n').filter((r) => !/^(\[|Terms|용어)/.test(r))
      expect(marks(body(texts[0].birth)), about(p)).toBe(marks(body(texts[1].birth)))
      const text = texts.map((t) => `${t.birth}\n${t.today}`).join('\n')
      expect(text, about(p)).not.toMatch(/undefined|NaN|null|\| \||기운|흐름|에너지|energy|flow/)
    }
  })
})

describe('what is not known is not written', () => {
  const both = async (p: SheetPerson, over: Partial<RawPersonOptions> = {}) => {
    const raw = await load(p, over)
    return LANGS.map((lang) => Object.values(tablesOf(raw, lang)).flat().join('\n'))
  }
  it('without the hour no table speaks of an hour pillar, and the rulings say so', async () => {
    const [en, ko] = await both({ ...A, birthTimeUnknown: true })
    expect(en).toContain('on three pillars')
    expect(ko).toContain('시주 없이 세 기둥으로')
    expect(ko).not.toMatch(/시 천간|시지|시주 \d|시주\)/)
    expect(en).not.toMatch(/\bhour\b/)
    expect(ko).toContain('일간 말고 5글자')
  })
  it('no helpful element when the hour could make it any of the five', async () => {
    const people = randomPeople(80, 7).map((p) => ({ ...p, birthTimeUnknown: true }))
    let unknown = 0
    for (const p of people) {
      const raw = await load(p)
      const rulings = tablesOf(raw, 'ko')[RULINGS].join('\n')
      if (raw.view.saju!.natal.roles) continue
      unknown++
      expect(rulings).not.toMatch(/용신|희신|기신/)
    }
    expect(unknown).toBeGreaterThan(0)
  })
  it('the time tables say which relation of the other tables they do not count', async () => {
    const [en, ko] = await both(A)
    expect(en).toContain('resentment between two times is not counted')
    expect(ko).toContain('두 시기 사이의 원진은 세지 않음')
  })
  it('without the sex there are no cycles and everything else stays', async () => {
    const raw = await load({ ...A, sex: null })
    expect(Object.keys(tablesOf(raw, 'ko'))).toEqual([LINKS, RULINGS, MONTHS])
  })
  it('astrology alone has none of them', async () => {
    const raw = { ...(await load(A)), view: { ...(await load(A)).view, saju: null } } as RawPerson
    expect([...sajuBirthRelations(raw, 'ko'), ...sajuTodayRelations(raw, 'ko')]).toEqual([])
  })
  it('an unknown place, somebody under 18, a pair who are not a couple: the same facts', async () => {
    expect(await both({ ...A, birthCityUnknown: true })).toEqual(await both(A))
    expect(await both(A, { love: false })).toEqual(await both(A))
    const child = born('2014-05-05', '10:00')
    expect(await both(child)).toEqual(await both(child, { love: false }))
    expect((await both(child))[1]).not.toMatch(/연애|결혼|배우자/)
  })
  it('the part of the birth does not move with today', async () => {
    const at = async (now: string): Promise<Rows[1][]> => {
      const rows = sajuBirthRelations(await load(A, { now: new Date(now) }), 'ko')
      return rows.map(([, make]) => make)
    }
    const [one, two] = await Promise.all(['2026-12-30T03:00:00Z', '2029-07-01T03:00:00Z'].map(at))
    expect(one.map((m) => m())).toEqual(two.map((m) => m()))
  })
})

describe('two people', () => {
  /** The tables of one of them: heading and rows, by the first words of the heading. */
  const tables = (text: string, who: string) =>
    Object.fromEntries(
      text
        .split(/\n(?=\[)/)
        .filter((t) => t.startsWith(`[${who}`))
        .map((t) => [
          t
            .slice(who.length + 1)
            .split(/[,\]]/)[0]
            .replace(/^:\s*/, ''),
          t.trim().split('\n'),
        ])
    )
  const pair = (lang: Lang, b: SheetPerson = B) =>
    buildCoupleRawTables({ a: A, b }, { ...OPTS, lang, timeZone: 'Asia/Seoul' })
  const NAMES = {
    ko: {
      a: '{A}',
      b: '{B}',
      all: ['사주 관계', '사주 판정', '대운과 세운'],
      months: '세운과 월운',
    },
    en: {
      a: '{A}',
      b: '{B}',
      all: ['SAJU LINKS', 'SAJU RULINGS', 'TEN-YEAR CYCLES WITH YEARS'],
      months: 'YEARS WITH MONTHS',
    },
  }

  it('each has the tables of their own chart, over the years of the couple tables', async () => {
    const alone = { a: tablesOf(await load(A), 'ko'), b: tablesOf(await load(B), 'ko') }
    const { birth, today } = await pair('ko')
    for (const who of ['a', 'b'] as const) {
      const [links, rulings, cycles] = NAMES.ko.all.map((t) => tables(birth, NAMES.ko[who])[t])
      expect(links.slice(1, 4)).toEqual(alone[who][LINKS].slice(1, 4))
      expect(rulings.slice(1)).toEqual(alone[who][RULINGS].slice(1))
      const years = cycles
        .slice(1)
        .join(' ')
        .match(/(?:19|20)\d\d/g)!
        .map(Number)
      expect(Math.min(...years)).toBeGreaterThanOrEqual(2016)
      expect(Math.max(...years)).toBeLessThanOrEqual(2056)
      const months = tables(today, NAMES.ko[who])[NAMES.ko.months].slice(1)
      expect(months.map((r) => r.slice(0, 4))).toEqual(['2026', '2027'])
    }
  })

  it('the terms are explained once, and one unknown birth time touches one person only', async () => {
    for (const lang of LANGS) {
      const { birth } = await pair(lang)
      expect(birth.match(/^(Terms|용어): /gm)).toHaveLength(1)
      const half = (await pair(lang, { ...B, birthTimeUnknown: true })).birth
      const [title] = NAMES[lang].all
      expect(tables(half, '{A}')[title]).toEqual(tables(birth, '{A}')[title])
      expect(tables(half, '{B}')[title].join(' ')).toMatch(lang === 'ko' ? /5글자/ : /other 5/)
    }
  })
})

it('the nearest band, and 20 belongs to the lowest one', () => {
  expect(nearestBand({ total: 38, level: '신약' })).toEqual({ band: '중화', away: 2 })
  expect(nearestBand({ total: 23, level: '신약' })).toEqual({ band: '극신약', away: 3 })
  expect(nearestBand({ total: 20, level: '극신약' })).toEqual({ band: '신약', away: 0 })
  expect(nearestBand({ total: 80, level: '극신강' })).toEqual({ band: '신강', away: 0 })
  expect(nearestBand({ total: 50, level: '중화' }).away).toBe(10)
})
