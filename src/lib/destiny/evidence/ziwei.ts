/**
 * 자미두수의 관계 줄 — 명반과 때의 표(rawTables/ziwei)에 흩어져 있는 별과 사화를 궁과 궁, 때와 때로 이어 적는다.
 *
 * 둘 다 계산한 사실이고 판단은 없다. 관계(birth)는 열두 궁을 삼방과 맞은편으로 묶은 두 줄이다: 명궁 · 재백궁 · 관록궁의
 * 맞은편 셋이 다시 서로 삼방이라, 두 줄이면 어느 궁에서 보든 함께 보는 네 궁이 다 있고 별은 한 번씩만 적힌다. 겹침(today)은
 * 때가 아니라 궁으로 묶는다: 해와 달의 줄마다 적으면 대한과 타고난 사화를 줄마다 되풀이하게 된다. 화권과 화과의 겹침,
 * 비화, 자화, 격국, 유성, 소한, 유일은 엔진이 세지만 싣지 않는다 — 글이 길어지는 만큼 답이 나아지는지 아직 모른다.
 */
import type { RawPerson } from '@/lib/destiny/rawTables/load'
import type { Rows } from '@/lib/destiny/rawTables/person'
import { L, NONE } from '@/lib/destiny/rawTables/words'
import {
  changeName,
  mainStars,
  palaceName,
  starName,
  ziweiDecades,
  ziweiMonthsIn,
  ziweiYearsFrom,
} from '@/lib/destiny/rawTables/ziwei'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import {
  ziweiYear,
  type ZiweiChart,
  type ZiweiPalace,
  type ZiweiPalaceName,
  type ZiweiTransformation,
} from '@/lib/ziwei'

/** 표의 이름을 줄인 것 — '재백궁' / 'Wealth'. */
const seat = (p: ZiweiPalaceName, lang: SheetLang, love: boolean) =>
  palaceName(p, lang, love).replace(/ Palace$/, '')
/** 뜻을 뺀 이름 — '화록' / 'Lu'. */
const change = (t: { id: string; ko: string }, lang: SheetLang) => changeName(t, lang).split(' ')[0]

// ─── 궁과 궁 ──────────────────────────────────────────────────────────────────────────

/** 궁 하나 — '관록궁 천상, 문창(화과), 살성 경양'. */
function palaceCell(p: ZiweiPalace, lang: SheetLang, love: boolean): string {
  const named = (group: string) =>
    p.stars
      .filter((s) => s.group === group)
      .map((s) => {
        const born = s.transformation ? `(${change(s.transformation, lang)})` : ''
        return `${starName(s, lang)}${born && L(lang, ` ${born}`, born)}`
      })
  const sharp = named('difficult')
  const stars = [
    ...(mainStars(p).length ? named('major') : [L(lang, 'no main star', '주성 없음')]),
    ...named('helper'),
    ...(sharp.length ? [`${L(lang, 'sha', '살성')} ${sharp.join(', ')}`] : []),
  ]
  return `${seat(p, lang, love)}${L(lang, ': ', ' ')}${stars.join(', ')}`
}

function linkRows(c: ZiweiChart, lang: SheetLang, love: boolean): string[] {
  const at = (id: string) => c.palaces.find((p) => p.id === id)!
  const cell = (p: ZiweiPalace) => palaceCell(p, lang, love)
  const [career, life, wealth, spouse] = ['career', 'life', 'wealth', 'spouse'].map((id) =>
    seat(at(id), lang, love)
  )
  return [
    L(
      lang,
      `[ZI WEI LINKS, calculated facts] ↔ joins opposite palaces; in each row the three left of ↔ are trines of each other, and so are the three right of it (${career} is read with ${life}, ${wealth} and ${spouse}). In brackets: the change given at birth. A palace with no main star borrows those of its opposite`,
      `[자미두수 관계, 계산한 사실] ↔는 맞은편(대궁). 줄마다 ↔ 왼쪽 셋끼리, 오른쪽 셋끼리 서로 삼방(${career}의 삼방사정은 ${life}, ${wealth}, ${spouse}). 괄호는 타고난 사화. 주성이 없는 빈 궁은 대궁의 주성을 빌림(차성)`
    ),
    ...c.palaces
      .slice(0, 2)
      .map((p) =>
        [p, ...p.trines.map(at)].map((x) => `${cell(x)} ↔ ${cell(at(x.opposite))}`).join(' | ')
      ),
  ]
}

export const ziweiBirthRelations = (raw: RawPerson, lang: SheetLang): Rows[] => {
  const { ziwei: c, view } = raw
  return c ? [['ziwei links', () => linkRows(c, lang, view.who.love)]] : []
}

// ─── 때와 때 ──────────────────────────────────────────────────────────────────────────

const LAYER = {
  birth: { en: 'birth', ko: '타고난' },
  decade: { en: 'ten-year', ko: '대한' },
  year: { en: 'year', ko: '유년' },
  month: { en: 'month', ko: '유월' },
} as const
type Layer = keyof typeof LAYER
const LAYERS = Object.keys(LAYER) as Layer[]

/** 화록이나 화기 하나가 어느 때에 어느 별에 붙는가 — 때는 음력 해로 견준다. 유월은 한 음력 해 안에 있다. */
interface Landing {
  layer: Layer
  from: number
  through: number
  /** 적는 때 — '2025~2034', '2027', '2027-03-08~04-06'. 타고난 것은 ''. */
  when: string
  at: ZiweiTransformation
}
const MEETING: readonly string[] = ['lu', 'ji']

/** '2027-03-08~04-06' — 해가 바뀔 때만 끝의 해를 적는다. */
const span = (from: string, through: string) =>
  `${from}~${from.slice(0, 4) === through.slice(0, 4) ? through.slice(5) : through}`

/** 표에 실린 해와 달, 그것이 든 대한, 타고난 것 — 지난달이 지난 음력 해의 것이면 그해도. */
function landings({ ziwei, view, monthsFrom, monthsEnd }: RawPerson, c: ZiweiChart) {
  const months = ziweiMonthsIn(c, monthsFrom, monthsEnd)
  const ahead = ziweiYearsFrom(c, view.today)
  const past = [...new Set(months.map((m) => m.lunarYear))].filter((y) => y < ahead[0].lunarYear)
  const years = [...past.map((y) => ziweiYear(c, y)), ...ahead]
  const [first, last] = [years[0].lunarYear, years.at(-1)!.lunarYear]
  const put = (
    layer: Layer,
    [from, through]: readonly [number, number],
    when: string,
    all: readonly ZiweiTransformation[]
  ): Landing[] =>
    all
      .filter((t) => MEETING.includes(t.transformation.id))
      .map((at) => ({ layer, from, through, when, at }))
  const own = [
    ...put('birth', [-Infinity, Infinity], '', c.transformations),
    ...ziweiDecades(c, view.person).flatMap(({ decade, transformations }) => {
      const { from, to } = decade.lunarYears
      return from <= last && to >= first
        ? put('decade', [from, to], `${from}~${to}`, transformations)
        : []
    }),
    ...years.flatMap(({ lunarYear: y, transformations }) =>
      put('year', [y, y], `${y}`, transformations)
    ),
    ...months.flatMap(({ lunarYear: y, dates, transformations }) =>
      put('month', [y, y], span(dates.from!, dates.to!), transformations)
    ),
  ]
  return {
    own,
    newYears: months.flatMap((m) => (m.month === 1 ? [m.dates.from!] : [])),
    years: `${first}~${last}`,
    months: span(months[0].dates.from!, months.at(-1)!.dates.to!),
  }
}
const meets = (a: Landing, b: Landing) =>
  a.layer !== b.layer &&
  a.at.palace.id === b.at.palace.id &&
  a.from <= b.through &&
  b.from <= a.through

/** 별 하나에 붙는 것 — '파군: 대한 화록 2020~2029; 유월 화록 2027-03-08~04-06 / 화기 …'. */
function starCell(own: readonly Landing[], lang: SheetLang): string {
  const layers = LAYERS.flatMap((layer) => {
    const kinds = MEETING.flatMap((id) => {
      const hits = own.filter((x) => x.layer === layer && x.at.transformation.id === id)
      const when = hits.map((x) => x.when).filter(Boolean)
      return hits.length
        ? [[change(hits[0].at.transformation, lang), when.join(', ')].filter(Boolean).join(' ')]
        : []
    })
    return kinds.length ? [`${LAYER[layer][lang]} ${kinds.join(' / ')}`] : []
  })
  return `${starName(own[0].at.star, lang)}: ${layers.join('; ')}`
}

function overlapRows(raw: RawPerson, c: ZiweiChart, lang: SheetLang): string[] {
  const { own, newYears, years, months } = landings(raw, c)
  // 성별을 모르면 대한이 없다 — 세었다고 적지 않는다.
  const decades = c.decades.status === 'known'
  const met = own.filter((x) => own.some((y) => meets(x, y)))
  const rows = c.palaces.flatMap((p) => {
    const here = met.filter((x) => x.at.palace.id === p.id)
    const stars = [...new Set(here.map((x) => x.at.star.id))]
    if (!here.length) return []
    return [
      [
        seat(p, lang, raw.view.who.love),
        ...stars.map((id) =>
          starCell(
            here.filter((x) => x.at.star.id === id),
            lang
          )
        ),
      ].join(' | '),
    ]
  })
  return [
    L(
      lang,
      `[ZI WEI OVERLAPS, calculated facts] Where Lu or Ji of birth, ${decades ? 'ten-year period, ' : ''}year and month meet. palace | star: changes and times. Entries under one star meet on that star, different stars of a row only in the same palace, and only while their times overlap. Years are lunar (Lunar New Year ${newYears.join(', ')}). Counted: years ${years}, months ${months}; times not listed have none. Quan and Ke are not counted`,
      `[자미두수 겹침, 계산한 사실] 타고난 것, ${decades ? '대한, ' : ''}유년, 유월의 화록과 화기가 한자리에 모이는 때. 궁 | 별: 사화와 기간. 한 별에 적힌 것끼리는 같은 별에서, 한 줄의 다른 별끼리는 같은 궁에서만 겹침(기간이 서로 겹치는 것끼리만). 해는 음력 해(설 ${newYears.join(', ')}). 센 범위는 유년 ${years}, 유월 ${months}이고 적지 않은 때는 겹침 없음. 화권과 화과는 세지 않음`
    ),
    // 비는 일이 없다: 열한 해 안에 태어난 해와 천간이 같은 해가 꼭 있고, 둘은 같은 별에 붙는다.
    ...rows,
  ]
}

export const ziweiTodayRelations = (raw: RawPerson, lang: SheetLang): Rows[] => {
  const { ziwei: c } = raw
  return c ? [['ziwei overlaps', () => overlapRows(raw, c, lang)]] : []
}
