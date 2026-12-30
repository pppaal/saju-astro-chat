/**
 * 긴 메모(long.ts)의 먼 때 — '언제부터 편해질까'와 인생 전체를 물었을 때. 고른 때(longTimes.ts)는 정확한 날을 센 세 해
 * 안에서만 나와서, 정작 답이 있는 그 뒤의 해와 10년은 상담사가 표에서 스스로 찾아야 했다.
 *
 * 해마다 도움 되는 쪽과 힘든 쪽을 나란히 적고(한쪽만 적으면 답도 한쪽만 말한다), 세 해가 지난 뒤의 나은 해와 힘든 해를
 * 이름으로 말한다. 셈은 계절과 같은 것(times.ts countPair)에 그해의 화록과 화기를 더한 것이다. 순수.
 */
import {
  type Book,
  cyclesOf,
  godsOf,
  sajuYearOf,
  tellFacts,
  yearPair,
  YEARS_AHEAD,
  type Fact,
  type TellPerson,
} from '@/lib/destiny/mustTell/facts'
import { seatsOf, type LongTimes, type Matter } from '@/lib/destiny/mustTell/longTimes'
import type { Point } from '@/lib/destiny/mustTell/points'
import { halves, type Season } from '@/lib/destiny/mustTell/text'
import {
  countPair,
  godsFor,
  nameOf,
  rowText,
  RULE,
  seasonsFrom,
  whyOf,
  type TimesTopic,
} from '@/lib/destiny/mustTell/times'
import { ziweiFacts } from '@/lib/destiny/mustTell/ziwei'
import { contactSpan } from '@/lib/destiny/rawTables/load'
import { ageOn } from '@/lib/destiny/rawTables/saju'
import { L, pairName, tenGodName } from '@/lib/destiny/rawTables/words'
import type { SheetLang } from '@/lib/destiny/sheetWords'

/** 그 사주 해의 한가운데 — 어느 해의 세운인지만 정한다. */
const inYear = (year: number): Season => ({
  year,
  month: 6,
  from: `${year}-06-01`,
  through: `${year}-08-31`,
})

interface YearOf {
  result: number
  /** '{A} 세운 …' — 이름은 붙이지 않은 한 사람의 칸들. */
  cells: string[]
  /** 그해를 한마디로 말할 때의 도움 되는 점 하나와 힘든 점 하나 — 뜻이 가장 또렷한 화록과 화기부터. */
  one: { good?: string; hard?: string }
}
/** 한 사람의 한 해 — 세운, 유년, 프로펙션, 그 해의 목성·토성 회귀를 도움 되는 쪽과 힘든 쪽으로. */
function yearOf(p: TellPerson, year: number, matter: Matter, lang: SheetLang): YearOf {
  const { topic } = matter
  const s = inYear(year)
  const pair = yearPair(p, year)
  const { plus, minus } = pair
    ? countPair(p, 0, 'year', pair, godsFor(p, topic))
    : { plus: [], minus: [] }
  const f = tellFacts(p, lang)
  const age = year - Number(p.view.person.birthDate.slice(0, 4))
  const lord = f.lord(age)
  const inHouse = p.lords.some((x) => x.age === age && x.activatedHouse === RULE[topic].house)
  const changes = ziweiFacts(p, lang).yearChanges(year)
  const seated = (id: 'lu' | 'ji') =>
    changes.some((x) => x.id === id && seatsOf(matter).includes(x.palace))
  const texts = (id: 'lu' | 'ji') => changes.filter((x) => x.id === id).map((x) => x.text)
  const good = [...(pair ? whyOf(p, 'year', s, plus, lang) : []), ...texts('lu')]
  const hard = [...(pair ? whyOf(p, 'year', s, minus, lang) : []), ...texts('ji')]
  const gods = pair
    ? godsOf(p, pair)
        .map((g) => tenGodName(g, lang))
        .join('/')
    : ''
  const side = (en: string, ko: string, xs: readonly string[]) =>
    xs.length ? [`${L(lang, en, ko)}: ${xs.join(', ')}`] : []
  return {
    one: { good: texts('lu')[0] ?? good[0], hard: texts('ji')[0] ?? hard[0] },
    result:
      plus.length -
      minus.length +
      Number(seated('lu')) -
      Number(seated('ji')) +
      Number(!!lord && inHouse),
    cells: [
      ...(pair
        ? [`${L(lang, 'year', '세운')} ${pairName(pair.stem, pair.branch, lang)} ${gods}`]
        : []),
      ...side('helpful', '도움 되는 점', good),
      ...side('hard', '힘든 점', hard),
      ...[lord, ...f.returnsIn(year)].flatMap((x) => (x ? [x.text] : [])),
    ],
  }
}

/** 나은 해는 셋까지, 힘든 해는 둘까지 말한다. */
const MOST = { better: 3, harder: 2 }

/**
 * 앞으로 열 해 — 해마다의 양쪽(details)과, 고른 때가 닿지 않는 뒤의 해들 가운데 나은 해와 힘든 해(lines). told 는 이 답이나
 * 앞의 답이 고른 때가 든 해들 — 같은 해를 두 가지로 부르지 않는다.
 */
export function laterYears(
  people: readonly TellPerson[],
  matter: Matter,
  told: ReadonlySet<number>,
  lang: SheetLang
): Pick<LongTimes, 'lines' | 'details'> {
  const { today } = people[0].view
  const first = sajuYearOf(today) + 1
  const years = Array.from({ length: YEARS_AHEAD }, (_, i) => first + i).map((year) => {
    const each = people.map((p) => ({ p, ...yearOf(p, year, matter, lang) }))
    return { year, each, result: each.reduce((n, x) => n + x.result, 0) }
  })
  const rows = years.flatMap(({ year, each }) =>
    each
      .filter((x) => x.cells.length)
      .map(({ p, cells }) => {
        const age = year - Number(p.view.person.birthDate.slice(0, 4))
        const name = L(lang, `${year}, ${nameOf(p)}age ${age}`, `${year}년 ${nameOf(p)}${age}세`)
        return `${name} | ${cells.join(' | ')}`
      })
  )
  if (!rows.length) return { lines: [], details: [] }

  // 표에 없는 것(시간을 모르는 사람의 하우스와 명반)은 이름도 꺼내지 않는다.
  const has = (of: (p: TellPerson) => unknown, en: string, ko: string) =>
    people.some(of) ? [L(lang, en, ko)] : []
  const rules = [
    ...has((p) => p.view.saju, 'the saju year starts around February 4', '세운은 입춘부터'),
    ...has(
      (p) => ziweiFacts(p, lang).yearChanges(first).length,
      'the Zi Wei year at Lunar New Year',
      '유년은 설부터'
    ),
    ...has((p) => p.lords.length, 'the yearly house on the birthday', '프로펙션은 생일부터'),
  ]

  const starts = rules.length ? L(lang, ` (${rules.join(', ')})`, `(${rules.join(', ')})`) : ''
  // 철을 다 센 해는 빼고 — 한 해를 '나은 해'라고도, 그 안의 철을 '조심할 때'라고도 하지 않는다.
  const last = seasonsFrom(today).at(-1)!.year
  const free = years.filter((x) => x.year > last && !told.has(x.year))
  const pick = (side: 1 | -1, most: number) =>
    free
      .filter((x) => x.result * side > 0)
      .sort((a, b) => (b.result - a.result) * side || a.year - b.year)
      .slice(0, most)
      .sort((a, b) => a.year - b.year)
  const [better, harder] = [pick(1, MOST.better), pick(-1, MOST.harder)]
  /** '2029년: 도움 …, 힘듦 …' — 해의 이름만 적으면 답도 이름만 말한다. */
  const oneOf = ({ year, each }: (typeof free)[number]) => {
    const side = (label: string, of: (x: (typeof each)[number]) => string | undefined) => {
      const x = each.find(of)
      return x ? [`${label} ${nameOf(x.p)}${of(x)}`] : []
    }
    const both = [
      ...side(L(lang, 'for', '도움'), (x) => x.one.good),
      ...side(L(lang, 'against', '힘듦'), (x) => x.one.hard),
    ]
    return `${year}${L(lang, '', '년')}${both.length ? `: ${both.join(', ')}` : ''}`
  }
  const named = (en: string, ko: string, xs: typeof free) =>
    xs.length ? [`${L(lang, en, ko)} ${xs.map(oneOf).join(' // ')}`] : []
  const text = [
    ...named('better', '나은 해', better),
    ...named('harder', '힘든 해', harder),
    L(lang, 'both sides of every year are above', '해마다 도움 되는 점과 힘든 점은 위에 있음'),
  ].join(' / ')
  return {
    lines:
      better.length || harder.length
        ? [[L(lang, 'The years after that', '그 뒤의 해들'), text]]
        : [],
    details: [
      [
        L(lang, `The next ten years one by one${starts}`, `앞으로 열 해를 하나씩${starts}`),
        ...rows,
      ].join('\n'),
    ],
  }
}

/** 이보다 많은 해를 물으면 하나씩 적지 않는다 — 여러 해는 laterYears 가 말한다. */
const YEARS_ONE_BY_ONE = 3
/**
 * 때를 고르는 세 해보다 뒤의 해를 짚어 물었으면 그해('2031년에 이직해도 돼요?', 'what about 2030 for us') — 이것이 없으면
 * 목록에 물은 해가 한 번도 나오지 않는다. 한 사람의 '2030년 어때요'(points.ts)와 같은 사실이다.
 */
export function yearsBeyond(
  people: readonly TellPerson[],
  years: readonly number[],
  lang: SheetLang
): Point[] {
  const last = Number(contactSpan(people[0].view.today).through.slice(0, 4))
  if (years.length > YEARS_ONE_BY_ONE) return []
  const each = (of: (p: TellPerson) => Array<Fact | null>, book: Book) =>
    people.flatMap((p) => {
      const facts = book.take(of(p).map((x) => x && { ...x, key: `${p.name} ${x.key}` }))
      return facts.map((text) => nameOf(p) + text)
    })
  return years
    .filter((year) => year > last)
    .map(
      (year): Point => [
        `${year}`,
        (book) =>
          halves(
            each((p) => {
              const f = tellFacts(p, lang)
              return [f.yearRow(year), f.cycleIn(year)]
            }, book),
            each((p) => {
              const f = tellFacts(p, lang)
              return [
                f.lord(year - Number(p.view.person.birthDate.slice(0, 4))),
                ...f.returnsIn(year),
              ]
            }, book),
            lang,
            each((p) => ziweiFacts(p, lang).of(`${year}`, []), book)
          ),
      ]
    )
}

/** 이 나이가 되기 전에 시작하는 10년까지. */
const LAST_START = 85
/**
 * 앞으로의 10년들 — 사주의 대운과 자미두수의 대한. most 는 저마다 몇 개까지. after 면 다음 10년은 이 답의 '지금 10년과 다음
 * 10년'에 있으니 그 뒤부터, 아니면(앞의 답에서 말했으면) 다음 10년부터 그 까닭과 함께.
 */
export function laterCycles(
  people: readonly TellPerson[],
  { most, after }: { most: number; after: boolean },
  lang: SheetLang
): Point {
  const skip = after ? 1 : 0
  const saju = (p: TellPerson): Fact[] => {
    const { today, person } = p.view
    return cyclesOf(p)
      .filter((c) => c.from > today)
      .slice(skip)
      .filter((c) => ageOn(person.birthDate, c.from) < LAST_START)
      .slice(0, most)
      .map((c, i) => {
        const at = Number(c.from.slice(0, 4)) + 1
        const { plus, minus } = countPair(p, 0, 'cycle', c, null)
        const text = rowText(p, 'cycle', inYear(at), [...plus, ...minus], lang)
        return { order: i, key: `${p.name} ahead:${c.from}`, text }
      })
  }
  const each = (of: (p: TellPerson) => string[]) =>
    people.flatMap((p) => of(p).map((text) => nameOf(p) + text))
  return [
    after ? 'laterCycles' : 'cyclesAhead',
    (book) =>
      halves(
        each((p) => book.take(saju(p), most)),
        [],
        lang,
        each((p) => book.take(ziweiFacts(p, lang).decadesAhead(LAST_START).slice(skip), most))
      ),
  ]
}
