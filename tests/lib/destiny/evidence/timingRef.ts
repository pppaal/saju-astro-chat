/**
 * The period index worked out a second time, without its code: the dates and pairs are read from the text of
 * the raw tables, the meetings of the letters from the textbook tables, the four Zi Wei changes from their
 * own table of ten stems, the yearly ruler from the age on that day. Nothing here is imported from
 * src/lib/destiny/evidence.
 */
import { milestoneName } from '@/lib/destiny/lifeMap'
import type { RawPerson } from '@/lib/destiny/rawTables/load'
import type { RawTable } from '@/lib/destiny/rawTables/person'
import {
  BRANCH_BREAK,
  BRANCH_CLASH,
  BRANCH_HARM,
  BRANCH_RESENTMENT,
  BRANCH_UNION,
  isPunishment,
  STEM_CLASH,
  STEM_COMBINE,
  TRINES,
} from '../../../accuracy/lib/relationRef'

const STEMS = '甲乙丙丁戊己庚辛壬癸'
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'
const [STEM_KO, BRANCH_KO] = ['갑을병정무기경신임계', '자축인묘진사오미신유술해']
export const readingOf = (pair: string) =>
  STEM_KO[STEMS.indexOf(pair[0])] + BRANCH_KO[BRANCHES.indexOf(pair[1])]
const has = (list: readonly string[], a: string, b: string) =>
  list.includes(a + b) || list.includes(b + a)

const stemKinds = (a: string, b: string) => [
  ...(has(STEM_COMBINE, a, b) ? ['합'] : []),
  ...(has(STEM_CLASH, a, b) ? ['충'] : []),
]
const branchKinds = (a: string, b: string) => [
  ...(has(BRANCH_CLASH, a, b) ? ['충'] : []),
  ...(has(BRANCH_UNION, a, b) ? ['육합'] : []),
  ...(isPunishment(a, b) ? ['형'] : []),
  ...(has(BRANCH_BREAK, a, b) ? ['파'] : []),
  ...(has(BRANCH_HARM, a, b) ? ['해'] : []),
  ...(has(BRANCH_RESENTMENT, a, b) ? ['원진'] : []),
]
/** Two of three count only with the middle letter (子 午 卯 酉). */
const halfTrine = (a: string, b: string) =>
  a !== b &&
  TRINES.some((t) => t.group.includes(a) && t.group.includes(b)) &&
  ['子', '午', '卯', '酉'].some((m) => m === a || m === b)

const PLACES = { year: '연', month: '월', day: '일', time: '시' } as const
export type Natal = Partial<Record<keyof typeof PLACES, string>>
export const natalOf = ({ view }: RawPerson): Natal => {
  const { pillars } = view.saju!.facts
  return Object.fromEntries(
    (Object.keys(PLACES) as Array<keyof typeof PLACES>).flatMap((k) => {
      const p = pillars[k]
      return p && !(k === 'time' && view.person.birthTimeUnknown) ? [[k, p.stem + p.branch]] : []
    })
  )
}

/** 원국과 만나는 것 — '연간 합', '일지 원진', '공망'. */
export function natalMeets(pair: string, natal: Natal): string[] {
  const places = Object.entries(natal) as Array<[keyof typeof PLACES, string]>
  const branches = new Set([pair[1], ...places.map(([, p]) => p[1])])
  const day = natal.day!
  // The two letters missing in the ten days of the day pillar.
  const start = (BRANCHES.indexOf(day[1]) - STEMS.indexOf(day[0]) + 12) % 12
  const empty = [10, 11].map((n) => BRANCHES[(start + n) % 12])
  return [
    ...places.flatMap(([k, p]) => [
      ...stemKinds(pair[0], p[0]).map((x) => `${PLACES[k]}간 ${x}`),
      ...branchKinds(pair[1], p[1]).map((x) => `${PLACES[k]}지 ${x}`),
      ...(pair[1] !== p[1]
        ? TRINES.filter((t) => t.group.includes(pair[1]) && t.group.includes(p[1])).flatMap((t) =>
            [...t.group].every((b) => branches.has(b))
              ? [`${PLACES[k]}지 삼합`]
              : halfTrine(pair[1], p[1])
                ? [`${PLACES[k]}지 반합`]
                : []
          )
        : []),
    ]),
    ...(empty.includes(pair[1]) ? ['공망'] : []),
  ].sort()
}
/** 두 때의 간지끼리 — 원진은 표에도 색인에도 적지 않는다. */
export const pairMeets = (a: string, b: string): string[] =>
  [
    ...(a === b ? ['복음'] : []),
    ...stemKinds(a[0], b[0]).map((x) => `천간 ${x}`),
    ...branchKinds(a[1], b[1])
      .filter((x) => x !== '원진')
      .map((x) => `지지 ${x}`),
    ...(halfTrine(a[1], b[1]) ? ['지지 반합'] : []),
  ].sort()

// ─── the raw tables, read back from their Korean text ─────────────────────────────────────

const rowsOf = (tables: readonly RawTable[], name: string) =>
  (
    tables
      .find((t) => t.name === name)
      ?.text.split('\n')
      .slice(1) ?? []
  ).map((l) => l.split(' | '))
const span = (cell: string) => cell.split('~') as [string, string]
/** '일·시 卯 육합·파' of the raw table as places: 일지 육합, 일지 파, 시지 육합 … */
const rawMeets = (cell: string): string[] =>
  cell === '-'
    ? []
    : cell
        .split(', ')
        .flatMap((x) => {
          if (x === '공망') return [x]
          const [places, letter, kinds] = x.split(' ')
          const side = STEMS.includes(letter) ? '간' : '지'
          return places
            .split('·')
            .flatMap((p) => kinds.split('·').map((kind) => `${p}${side} ${kind}`))
        })
        .sort()
export interface RefPair {
  from: string
  through: string
  pair: string
  gods: string
  meets: string[]
}
const pairRow = (dates: string, [pair, gods, , , meets]: string[]): RefPair => {
  const [from, through] = span(dates)
  return { from, through, pair: pair.slice(0, 2), gods, meets: rawMeets(meets) }
}
export const rawMonths = (tables: readonly RawTable[]) =>
  rowsOf(tables, 'months').map(([dates, ...cells]) => pairRow(dates, cells))
export const rawCycles = (tables: readonly RawTable[]) =>
  rowsOf(tables, 'cycles').map(([, dates, ...cells]) => pairRow(dates, cells))
export const rawYears = (tables: readonly RawTable[]) =>
  rowsOf(tables, 'years').map(([year, ...cells]) => ({
    ...pairRow('~', cells),
    year: Number(year.slice(0, 4)),
  }))

/** The four changes of a stem: Lu, Quan, Ke, Ji. */
const CHANGES: Record<string, string> = {
  甲: '廉貞 破軍 武曲 太陽',
  乙: '天機 天梁 紫微 太陰',
  丙: '天同 天機 文昌 廉貞',
  丁: '太陰 天同 天機 巨門',
  戊: '貪狼 太陰 右弼 天機',
  己: '武曲 貪狼 天梁 文曲',
  庚: '太陽 武曲 太陰 天同',
  辛: '巨門 太陽 文曲 文昌',
  壬: '天梁 紫微 左輔 武曲',
  癸: '破軍 巨門 太陰 貪狼',
}
export const lunarStem = (year: number) => STEMS[(((year - 4) % 10) + 10) % 10]
/** The pair of the saju year. */
export const yearPair = (year: number) => lunarStem(year) + BRANCHES[(((year - 4) % 12) + 12) % 12]
/** Palace of each of the four changes, by the stem and the birth chart alone. */
export function changesOf(stem: string, { ziwei }: RawPerson, love: boolean): string[] {
  return CHANGES[stem].split(' ').map((star) => {
    const p = ziwei!.palaces.find((x) => x.stars.some((s) => s.hanja === star))
    if (!p) throw new Error(`no palace of ${star}`)
    return p.id === 'spouse' ? (love ? '부부' : '일대일 관계') : p.ko.replace(/궁$/, '')
  })
}
export interface RefLayer {
  from: string
  through: string
  palace: string
  stem: string
  /** The four palaces the raw table names. */
  palaces: string[]
}
const palacesOf = (cell: string) =>
  [...cell.matchAll(/\(([^)]+)\)/g)].map((m) => m[1].replace(/궁$/, ''))
export const rawZiweiMonths = (tables: readonly RawTable[]): RefLayer[] =>
  rowsOf(tables, 'ziwei months').map(([dates, , palace, pair, changes]) => {
    const [from, through] = span(dates)
    return { from, through, palace, stem: pair[0], palaces: palacesOf(changes) }
  })
export const rawZiweiYears = (tables: readonly RawTable[]) =>
  rowsOf(tables, 'ziwei years').map(([year, dates, palace, pair, changes]) => {
    const [from, through] = span(dates)
    return {
      from,
      through,
      palace,
      stem: pair[0],
      palaces: palacesOf(changes),
      year: Number(year.slice(0, 4)),
    }
  })
export const rawDecades = (tables: readonly RawTable[]) =>
  rowsOf(tables, 'ziwei periods').map(([, years, palace, pair, changes]) => {
    const [first, last] = span(years).map(Number)
    return { first, last, palace, stem: pair[0], palaces: palacesOf(changes) }
  })

export interface RefHit {
  ymd: string
  body: string
  target: string
  aspect: string
}
export const rawTransits = (tables: readonly RawTable[]): RefHit[] =>
  (
    tables
      .find((t) => t.name === 'transits')
      ?.text.split('\n')
      .slice(1) ?? []
  ).flatMap((line) => {
    const [body, rest] = line.split(': ')
    return rest === '-'
      ? []
      : rest.split(' / ').flatMap((x) => {
          const m = /^(.+) (\S+)\(\d+°\) (.+)$/.exec(x)!
          return m[3].split(', ').map((ymd) => ({ ymd, body, target: m[1], aspect: m[2] }))
        })
  })
export const rawHouses = (tables: readonly RawTable[]) =>
  rowsOf(tables, 'yearly house').map(([age, house, , ruler]) => ({
    age: parseInt(age, 10),
    house,
    ruler,
  }))
/** Returns of a lifetime, with the names the engine gives them in Korean. */
export const milestonesOf = ({ view }: RawPerson) =>
  (view.map?.milestones ?? []).map((m) => ({
    name: milestoneName(m, 'ko'),
    from: m.exact,
    last: m.lastExact,
  }))
/** Age on a day — the 29th of February comes on 1 March in other years. */
export const ageOnDay = (birth: string, day: string) =>
  Number(day.slice(0, 4)) - Number(birth.slice(0, 4)) - (day.slice(5) < birth.slice(5) ? 1 : 0)

// ─── the index, read back from its Korean text ─────────────────────────────────────────────

export interface IndexFact {
  /** 'running', '2027' or '2027-03'. */
  page: string
  from: string
  through: string
  text: string
}
export function readIndex(lines: readonly string[]): IndexFact[] {
  return lines.flatMap((line) => {
    const [name, ...cells] = line.split(' | ')
    const page = /^\d{4}(-\d\d)?$/.test(name)
      ? name
      : /^(\d{4}-\d\d 전에 시작한 것|begun before \d{4}-\d\d)$/.test(name)
        ? 'running'
        : ''
    if (!page) return []
    const year = page === 'running' ? '' : page.slice(0, 4)
    const full = (d: string) => (d.length === 5 ? `${year}-${d}` : d)
    return cells
      .flatMap((c) => c.split(' / '))
      .filter((c) => c !== '-')
      .map((c) => {
        const m = /^((?:\d{4}-)?\d\d-\d\d)(?:~((?:\d{4}-)?\d\d-\d\d))? (.+)$/.exec(c)
        if (!m) throw new Error(`unread fact on ${page}: ${c}`)
        return { page, from: full(m[1]), through: full(m[2] ?? m[1]), text: m[3] }
      })
  })
}
/** '연간 합, 일·시지 육합·파' as single meetings. */
const single = (cell: string): string[] =>
  cell === '-' || !cell
    ? []
    : cell
        .split(', ')
        .flatMap((x) => {
          const m = /^([연월일시·]+)([간지]) (.+)$/.exec(x) ?? /^()(천간|지지) (.+)$/.exec(x)
          if (!m) return [x]
          return (m[1] ? m[1].split('·') : ['']).flatMap((p) =>
            m[3].split('·').map((kind) => `${p}${m[2]} ${kind}`)
          )
        })
        .sort()
export interface IndexPair {
  pair: string
  gods: string
  meets: string[]
  others: Record<string, string[]>
}
/** '정미 비견/식신: …; 대운 병신: …' */
export function readPair(text: string): IndexPair {
  const m = /^(\S\S) (\S+): (.+)$/.exec(text)
  if (!m) throw new Error(`unread pair: ${text}`)
  const [own, ...rest] = m[3].split('; ')
  return {
    pair: m[1],
    gods: m[2],
    meets: single(own),
    others: Object.fromEntries(
      rest.map((x) => {
        const i = x.indexOf(': ')
        return [x.slice(0, i), single(x.slice(i + 2))]
      })
    ),
  }
}
