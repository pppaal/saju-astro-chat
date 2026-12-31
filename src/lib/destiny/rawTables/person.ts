/**
 * 상담 데이터로 보내는 계산 원본 표 — 한 사람. 엔진이 계산한 값을 고르거나 풀이하지 않고 표로 다 싣는다:
 * 원국, 대운 전부, 태어난 해부터 만 90세까지의 해, 뒤의 두 해까지의 달, 40일, 서양 출생 차트와 그 시기, 그리고
 * 둘을 함께 볼 때의 자미두수(ziwei.ts).
 *
 * 두 부분으로 나눈다(sheetStore 가 따로 저장한다): birth 는 태어난 순간에서 나오는 것이라 rawBirthStamp 가
 * 같으면 그대로고, today 는 오늘 하루 같다. 계산은 한 번(load.ts), 글은 언어마다 여기서 — 두 언어는 같은 재료에서
 * 같은 순서로 나온다. 순수: '지금'은 opts.now 로만 들어온다. 출생지, 좌표, 시간대는 글에 없다.
 */
import { headLine, todayLine } from '@/lib/destiny/counselorSheet'
import { evidenceBirthTables, evidenceTodayTables } from '@/lib/destiny/evidence'
import { ymdInTz } from '@/lib/destiny/fullDate'
import type { SheetText } from '@/lib/destiny/rawTables/check'
import {
  contactSpan,
  LAST_AGE,
  loadRawPerson,
  wholeLife,
  type RawBase,
  type RawPerson,
  type RawPersonOptions,
} from '@/lib/destiny/rawTables/load'
import {
  cycleHead,
  cycleRow,
  dayHead,
  dayRow,
  hourChanges,
  monthHead,
  monthRow,
  natalTable,
  yearHead,
  yearRow,
} from '@/lib/destiny/rawTables/saju'
import {
  chartTable,
  contactTable,
  lordsTable,
  progressedTable,
  returnsTable,
  solarReturnTable,
} from '@/lib/destiny/rawTables/sky'
import type { LifeYear } from '@/lib/destiny/lifeMap'
import { L, letterLegend } from '@/lib/destiny/rawTables/words'
import {
  ziweiDecadeTable,
  ziweiMonthsIn,
  ziweiMonthTable,
  ziweiNatalTable,
  ziweiOff,
  ziweiYearsFrom,
  ziweiYearTable,
} from '@/lib/destiny/rawTables/ziwei'
import { sheetLine, sheetYoung, type SheetPerson, type SheetView } from '@/lib/destiny/sheetRows'
import { upperFirst, type SheetLang } from '@/lib/destiny/sheetWords'
import { logger } from '@/lib/logger'

export interface RawTable {
  name: string
  part: 'birth' | 'today'
  text: string
}
/** 저장소가 두는 두 부분. tables 는 표마다의 글. */
export interface RawTables extends SheetText {
  tables: RawTable[]
}

/** birth 부분에서 '지금'에 기대는 둘 — 만 18세 미만인지, 해마다 표의 마지막 해(만 85세가 넘으면 해마다 는다). */
export function rawBirthStamp(
  person: SheetPerson,
  opts: Pick<RawPersonOptions, 'now' | 'viewerTimeZone'>
): string {
  const today = ymdInTz(opts.now, opts.viewerTimeZone ?? person.timeZone)
  const last = Number(today.slice(0, 4)) + wholeLife(person, today).ahead
  return `${last}${sheetYoung(person, opts) ? 'y' : ''}`
}

/** 태어난 시간, 곳, 성별을 몰라 없는 것과 달라질 수 있는 것 — 날짜가 얼마나 다를지는 그 표의 머리에 있다. */
export function unknownLines(
  { view: v, ziwei }: Pick<RawBase, 'view' | 'ziwei'>,
  lang: SheetLang
): string[] {
  const { birthTimeUnknown: noTime, birthCityUnknown: noCity, sex } = v.person
  const placed = sheetLine('unknown hour', () => {
    const missing = [
      ...(v.saju && noTime ? [L(lang, 'hour pillar', '시주')] : []),
      ...(v.sky && (noTime || noCity)
        ? [
            L(
              lang,
              'Ascendant, Midheaven, houses, yearly house, solar return',
              '상승점, 중천점, 하우스, 프로펙션, 솔라 리턴'
            ),
          ]
        : []),
    ].join(', ')
    if (!missing) return ''
    const may = [
      ...(v.saju && noTime ? hourChanges(v, lang) : []),
      ...(v.sky && !noTime && noCity
        ? [L(lang, "the Moon's degree can differ", '달의 도수는 다를 수 있음')]
        : []),
    ]
    const what = noTime
      ? L(lang, 'Birth time unknown', '태어난 시간 모름')
      : L(lang, 'Birth place unknown', '태어난 곳 모름')
    return [`${what}: ${L(lang, `no ${missing}`, `${missing} 없음`)}.`, ...may]
      .map((x, i) => (i ? `${upperFirst(x)}.` : x))
      .join(' ')
  })
  const lost = [
    L(lang, 'no ten-year cycles', '대운'),
    ...(ziwei ? [L(lang, 'no Zi Wei ten-year or small periods', '자미두수 대한과 소한')] : []),
  ]
  const cycles =
    v.saju && !sex
      ? [
          L(
            lang,
            `Sex not given: ${lost.join(', ')} (they run in opposite directions for a woman and a man).`,
            `성별 모름: ${lost.join(', ')} 없음(여자와 남자가 반대 방향으로 셈).`
          ),
        ]
      : []
  return [...placed, ...cycles, ...(ziwei === undefined ? [] : noChartLine(v.person, lang))]
}
/** 자미두수 명반이 없다는 줄 — 없으면 상담이 없는 명반을 지어낸다. 셀 수 있는 사람이면 []. */
function noChartLine(person: SheetPerson, lang: SheetLang): string[] {
  const why = ziweiOff(person)
  if (!why) return []
  return [
    why === 'time'
      ? L(
          lang,
          'No Zi Wei Dou Shu chart: it needs the birth time.',
          '자미두수 명반 없음: 태어난 시간을 알아야 셀 수 있음.'
        )
      : L(
          lang,
          'No Zi Wei Dou Shu chart: this birth date is outside the years it can be counted for.',
          '자미두수 명반 없음: 셀 수 있는 해가 아님.'
        ),
  ]
}

/** 표 하나 — 이름과, 머리와 줄을 만드는 일. */
export type Rows = readonly [name: string, rows: () => readonly string[]]
/** 줄마다 따로 — 한 줄이 실패하면 그 줄만 빠진다. */
const each = <T>(name: string, xs: readonly T[], row: (x: T) => string) =>
  xs.flatMap((x) => sheetLine(name, () => row(x)))
/** 줄이 하나도 없으면 머리도 없다. */
const filled = (head: string, rows: readonly string[]) => (rows.length ? [head, ...rows] : [])

/** 표마다 글로 — 줄이 없으면 표도 없다. 한 표가 실패해도 나머지는 간다(빠진 표는 manifest 가 안다). */
export const written = (part: RawTable['part'], tables: readonly Rows[]): RawTable[] =>
  tables.flatMap(([name, rows]) => {
    try {
      const text = rows().join('\n')
      return text ? [{ name, part, text }] : []
    } catch (err) {
      logger.warn(`[rawTables] ${name} could not be written`, {
        err: err instanceof Error ? err.message : String(err),
      })
      return []
    }
  })

/** 태어난 순간에서 나오는 표 — 두 사람 표도 쓴다. */
export function birthTables({ view: v, ziwei, evidence }: RawBase, lang: SheetLang): Rows[] {
  const { love } = v.who
  const years = v.map?.years ?? []
  // 만 90세까지, 해마다 표가 더 길면 거기까지 — 오늘이 아니라 해로 가른다(rawBirthStamp).
  const last = Math.max(Number(v.person.birthDate.slice(0, 4)) + LAST_AGE, years.at(-1)?.year ?? 0)
  const cycles = (v.saju && v.person.sex ? (v.map?.cycles ?? []) : []).filter(
    (c) => Number(c.from.slice(0, 4)) <= last
  )
  return [
    ['natal', () => (v.saju ? natalTable(v, lang, evidence) : [])],
    [
      'cycles',
      () =>
        filled(
          cycleHead(v.person, lang),
          each('cycle', cycles, (c) => cycleRow(v, c, lang))
        ),
    ],
    ['years', () => yearsTable(v, years, lang)],
    ['chart', () => chartTable(v, lang)],
    ['returns', () => returnsTable(v, lang)],
    ...(ziwei
      ? ([
          ['ziwei birth', () => ziweiNatalTable(ziwei, lang, love)],
          ['ziwei periods', () => ziweiDecadeTable(ziwei, v.person, lang, love)],
        ] satisfies Rows[])
      : []),
  ]
}
/** 해마다 — 덧붙는 해도 같은 꼴이다. */
export const yearsTable = (v: SheetView, years: readonly LifeYear[], lang: SheetLang) =>
  filled(
    yearHead(v, years, lang),
    each('year', years, (y) => yearRow(v, y, lang))
  )

/** 달과 날 — 오늘부터의 것도, 질문에 덧붙는 것도. */
export const calendarTables = (
  { view: v, months, days }: Pick<RawBase, 'view' | 'months' | 'days'>,
  lang: SheetLang
): Rows[] =>
  v.saju
    ? [
        [
          'months',
          () =>
            filled(
              monthHead(lang),
              each('month', months, (w) => monthRow(v, w, lang))
            ),
        ],
        [
          'days',
          () =>
            filled(
              dayHead(lang),
              each('day', days, (d) => dayRow(v, d, lang))
            ),
        ],
      ]
    : []

/** 오늘에 기대는 표 — 달, 날, 하늘의 시기. 두 사람 표도 쓴다. */
export const todayTables = (raw: RawPerson, lang: SheetLang): Rows[] => [
  ...calendarTables(raw, lang),
  ['progressions now', () => progressedTable(raw, lang, true)],
  ['yearly house', () => lordsTable(raw, lang)],
  ['solar return', () => solarReturnTable(raw.solarReturns, lang)],
  [
    'transits',
    () => contactTable(raw, raw.contacts, contactSpan(raw.view.today, raw.evidence), lang),
  ],
  ...ziweiTimes(raw, lang),
  ...evidenceTodayTables(raw, lang),
]
/** 자미두수의 열 해와, 월운 표가 끝나는 날까지의 유월. */
function ziweiTimes({ view, ziwei, monthsFrom, monthsEnd }: RawBase, lang: SheetLang): Rows[] {
  if (!ziwei) return []
  const { person, today, who } = view
  return [
    ['ziwei years', () => ziweiYearTable(ziweiYearsFrom(ziwei, today), person, lang, who.love)],
    [
      'ziwei months',
      () => ziweiMonthTable(ziweiMonthsIn(ziwei, monthsFrom, monthsEnd), lang, who.love),
    ],
  ]
}

const joinTables = (tables: readonly RawTable[], part: RawTable['part']): string =>
  tables
    .filter((t) => t.part === part)
    .map((t) => t.text)
    .join('\n\n')

/** 표를 저장소가 받는 꼴로. */
export const sheetOf = (tables: RawTable[]): RawTables => ({
  birth: joinTables(tables, 'birth'),
  today: joinTables(tables, 'today'),
  tables,
})

/** 재료에서 글로 — 계산은 없다. */
export function writeRawPerson(raw: RawPerson, lang: SheetLang): RawTables {
  const { view: v } = raw
  return sheetOf([
    ...written('birth', [
      ['head', () => [headLine(v, lang), ...unknownLines(raw, lang)]],
      ['legend', () => (v.saju ? letterLegend(lang, v.who.young) : [])],
      ...birthTables(raw, lang),
      ['progressions', () => progressedTable(raw, lang)],
      ...evidenceBirthTables(raw, lang),
    ]),
    ...written('today', [['today', () => [todayLine(v, lang)]], ...todayTables(raw, lang)]),
  ])
}

/** 한 사람의 표 전부. */
export async function buildRawTables(
  person: SheetPerson,
  opts: Omit<RawPersonOptions, 'love'> & { lang: SheetLang }
): Promise<RawTables> {
  return writeRawPerson(await loadRawPerson(person, opts), opts.lang)
}
