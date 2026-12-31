/**
 * 계산 원본 표의 목록 — 이 사람, 이 상황이면 어떤 표가 있어야 하고 표마다 어떤 줄이 있어야 하나. 다 만든 글과 저장소에서
 * 꺼낸 글을 이 목록과 맞춰 본다(check.ts): 빠진 것이 있는데 답이 나가면 상담이 그 빈 곳을 지어내기 때문이다.
 *
 * 목록은 입력(출생 · 오늘 · 켠 쪽 · 언어)과 표를 만드는 쪽이 쓰는 상수에서만 나온다. 만들어진 값에서 세지 않는다 —
 * 거기서 세면 빠진 줄도 맞는 것이 된다. 순수: 계산도 천체력도 없다. 두 사람 표는 coupleManifest 가 이것을 두 번 쓴다.
 * 새 표를 만들면 여기에 적는다(rawManifest 테스트가 묻는다).
 */
import { DOMICILE } from '@/lib/astrology/foundation/dignities'
import { isPlaceUnreliable } from '@/lib/astrology/foundation/placeMask'
import { addDaysYmd, dayInWords, ymdInTz } from '@/lib/destiny/fullDate'
import { LIFE_MILESTONES, milestoneName } from '@/lib/destiny/lifeMap'
import type { DayRange } from '@/lib/destiny/askedSpan'
import type { WantedTables } from '@/lib/destiny/rawTables/extras'
import {
  calendarSpans,
  contactSpan,
  LAST_AGE,
  lordAges,
  otherBirthdays,
  progressedAges,
  solarReturnYears,
  wholeLife,
  withZiwei,
  type RawPersonOptions,
} from '@/lib/destiny/rawTables/load'
import { ageOn } from '@/lib/destiny/rawTables/saju'
import { bodyName, elementName, L, pillarName } from '@/lib/destiny/rawTables/words'
import { palaceName, ZIWEI_LAST_YEAR, ZIWEI_YEARS, ziweiOff } from '@/lib/destiny/rawTables/ziwei'
import { sheetYoung, type SheetPerson, type SheetSource } from '@/lib/destiny/sheetRows'
import { SHEET_ELEMENTS, SHEET_PILLARS, type SheetLang } from '@/lib/destiny/sheetWords'
import { FAST_BODIES, SLOW_PLANETS } from '@/lib/destiny/skyScan'
import { PALACES } from '@/lib/ziwei/data/palaces'

export type Who = 'A' | 'B'

/** 표의 이름과, 글에서 그 표를 여는 말('[대운] …'). 이름 뒤가 쉼표인 표는 end 로 — 트랜짓과 빠른 행성의 트랜짓을 가른다. */
const title = (en: string, ko: string, end = ']') => ({ en, ko, end })
export const TITLES = {
  head: title('the birth line', '태어난 날의 줄'),
  legend: title('the names of the letters', '글자의 이름'),
  natal: title('SAJU BIRTH CHART', '사주 원국'),
  cycles: title('TEN-YEAR CYCLES', '대운'),
  years: title('YEARS', '세운'),
  // 점성술만 볼 때 — 세운이 아니라 달력의 해다.
  'calendar years': title('YEARS', '해'),
  chart: title('WESTERN BIRTH CHART', '서양 점성술 출생 차트'),
  returns: title('RETURNS OF A LIFETIME', '일생의 회귀'),
  progressions: title('PROGRESSIONS', '프로그레션', ','),
  today: title("today's line", '오늘의 줄'),
  months: title('MONTHS', '월운'),
  days: title('DAYS', '일진'),
  'progressions now': title('PROGRESSIONS AROUND NOW', '지금 앞뒤의 프로그레션', ','),
  'yearly house': title('YEARLY HOUSE (PROFECTION)', '프로펙션'),
  'solar return': title('SOLAR RETURN', '솔라 리턴'),
  transits: title('TRANSITS', '트랜짓', ','),
  'fast planets': title('TRANSITS OF THE FAST PLANETS', '빠른 행성의 트랜짓', ','),
  eclipses: title('ECLIPSES', '일식과 월식', ','),
  'ziwei birth': title('ZI WEI BIRTH CHART', '자미두수 명반'),
  'ziwei periods': title('ZI WEI TEN-YEAR PERIODS', '자미두수 대한(10년)'),
  'ziwei years': title('ZI WEI YEARS', '자미두수 유년(한 해)'),
  'ziwei months': title('ZI WEI MONTHS', '자미두수 유월(한 달)'),
  'between saju': title('BETWEEN THE TWO, SAJU', '두 사람 사이, 사주'),
  // 근거 구성(destiny/evidence)이 더하는 표 — 이름 뒤에 무엇을 적은 표인지가 이어진다.
  'saju links': title('SAJU LINKS', '사주 관계', ','),
  'saju rulings': title('SAJU RULINGS', '사주 판정', ','),
  'saju cycles and years': title('TEN-YEAR CYCLES WITH YEARS', '대운과 세운', ','),
  'saju years and months': title('YEARS WITH MONTHS', '세운과 월운', ','),
  'chart links': title('CHART LINKS', '점성 관계', ','),
  'ziwei links': title('ZI WEI LINKS', '자미두수 관계', ','),
  'ziwei overlaps': title('ZI WEI OVERLAPS', '자미두수 겹침', ','),
  timing: title('PERIOD INDEX', '시기 색인', ','),
  scope: title('WHAT IS HERE AND WHAT IS NOT', '자료의 범위'),
  'between sky': title('BETWEEN THE TWO, WESTERN ASTROLOGY', '두 사람 사이, 서양 점성술'),
} as const
export type TableName = keyof typeof TITLES

/** 있어야 하는 줄 하나. */
export interface RowNeed {
  /** 줄의 첫머리. */
  starts: string | RegExp
  /** 칸이 적어도 몇 개. */
  cells?: number
  /** 그 줄에 있어야 하는 글. */
  has?: readonly string[]
  /** 없을 때 부르는 이름 — 해, 날, 기둥, 행성. */
  label: string
  /** 없으면 그 표가 없는 것과 같다 — 기둥 하나, 행성 하나가 없는 출생 차트로는 답하지 않는다. */
  core?: boolean
  /** 두 사람 사이의 줄이 부르는 기둥은 누구의 것인가. */
  of?: Who
}
/** 기간이 빈틈없이 이어져야 하는 줄 — 첫날과 끝날은 계산해야 알므로 덮어야 하는 동안만 안다. */
export interface SpanNeed {
  /** 'YYYY-MM-DD~YYYY-MM-DD' 가 있는 칸. */
  at: number
  cells: number
  from: string
  through: string
}
/** 대운 — 월주의 다음(또는 앞) 간지에서 한 칸씩, 이 해를 넘길 때까지. */
export interface CycleNeed {
  cells: number
  lastYear: number
  today: string
}
export interface TableNeed {
  table: TableName
  who?: Who
  part: 'birth' | 'today'
  system: SheetSource | null
  /** 없으면 그쪽(사주나 점성술)이 없는 것과 같다. */
  base?: boolean
  /** 표를 여는 글. */
  opens: string
  rows: RowNeed[]
  span?: SpanNeed
  cycles?: CycleNeed
  /** 줄이 적어도 몇 개 — 첫 줄과 끝 줄이 무엇인지 계산해야 아는 표(자미두수의 때). */
  least?: number
  /** 누구의 표인가 — 태어난 날. 줄이 다 있어도 다른 사람의 것이면 없는 표다(owner.ts). */
  born?: string
}

export type NeedOptions = RawPersonOptions & { lang: SheetLang }

/** 두 사람 표에서 그 사람의 이름 자리 — '{A}'. */
export const placeOf = (who: Who) => `{${who}}`
const opening = (t: { en: string; ko: string; end: string }, lang: SheetLang, who?: Who) =>
  `[${who ? `${placeOf(who)}: ` : ''}${t[lang]}${t.end}`

/** 상승점과 하우스를 쓰는 사람인가. */
export const isHoused = (p: SheetPerson, sources: { astro: boolean }): boolean =>
  sources.astro &&
  !isPlaceUnreliable({ timeUnknown: p.birthTimeUnknown, cityUnknown: p.birthCityUnknown })

/** 표 하나를 목록에 — 여는 글은 이름에서, 줄은 없으면 '하나라도'다. */
export const listed =
  (lang: SheetLang, who?: Who) =>
  (
    part: TableNeed['part'],
    system: TableNeed['system'],
    table: TableName,
    more: Partial<Omit<TableNeed, 'who' | 'part' | 'system' | 'table'>> = {}
  ): TableNeed => ({
    table,
    ...(who ? { who } : {}),
    part,
    system,
    opens: opening(TITLES[table], lang, who),
    rows: [],
    ...more,
  })

// ─── 줄 ──────────────────────────────────────────────────────────────────────────────

/** 시기의 줄 하나 — 간지, 십신, 십이운성, 십이신살, 원국과 만나는 글자(saju.ts periodCells). */
const PERIOD_CELLS = 5
const yearRows = (
  born: number,
  years: readonly number[],
  { saju, housed, lang }: { saju: boolean; housed: boolean; lang: SheetLang }
): RowNeed[] =>
  years.map((y) => ({
    starts: `${y} ${L(lang, `age ${y - born}`, `${y - born}세`)} | `,
    cells: 1 + (saju ? PERIOD_CELLS : 0) + (housed ? 1 : 0),
    label: `${y}`,
  }))
const dayRows = (days: readonly string[], lang: SheetLang): RowNeed[] =>
  days.map((d) => ({ starts: `${d}${L(lang, ' ', '(')}`, cells: 1 + PERIOD_CELLS, label: d }))
const ageRows = (ages: readonly number[], cells: number, lang: SheetLang): RowNeed[] =>
  ages.map((a) => {
    const label = L(lang, `${a}`, `${a}세`)
    return { starts: `${label} | `, cells, label }
  })
const returnRows = (years: readonly number[], lang: SheetLang): RowNeed[] =>
  years.map((y) => {
    const label = L(lang, `${y}`, `${y}년`)
    return { starts: `${label} | `, cells: 2, label }
  })
const between = (from: number, through: number) =>
  Array.from({ length: Math.max(0, through - from + 1) }, (_, i) => from + i)
const daysOf = ({ from, through }: { from: string; through: string }): string[] => {
  const out: string[] = []
  for (let d = from; d <= through; d = addDaysYmd(d, 1)) out.push(d)
  return out
}
const line = (starts: string, more: Partial<RowNeed> = {}): RowNeed => ({
  starts,
  label: starts.replace(/^\{[AB]\}: /, '').replace(/[:(]?\s*$/, ''),
  ...more,
})

/** 태어난 시간을 모르면 시주가 없다. */
export const pillarsOf = (p: SheetPerson) =>
  SHEET_PILLARS.filter((k) => k !== 'time' || !p.birthTimeUnknown)

function natalRows(p: SheetPerson, lang: SheetLang): RowNeed[] {
  return [
    ...pillarsOf(p).map((k) =>
      line(`${pillarName(k, lang)}${L(lang, '', '주')}: `, { cells: 1 + PERIOD_CELLS, core: true })
    ),
    // 격국은 정하지 못하는 원국이 있다(null). 신강약은 늘 있다.
    line(L(lang, 'Day Master: ', '일간: '), { core: true }),
    line(L(lang, 'Day Master: ', '일간: '), {
      has: [L(lang, ' | strength: ', ' | 신강약: ')],
      label: L(lang, 'strength', '신강약'),
    }),
    line(L(lang, 'Elements counted: ', '오행: '), {
      has: SHEET_ELEMENTS.map((e) => `${elementName(e, lang)} `),
    }),
    line(L(lang, 'Helpful element: ', '용신: ')),
    line(L(lang, 'Void letters: ', '공망: ')),
    line(L(lang, 'Relations inside the chart: ', '원국 합충: ')),
  ]
}

export const CHART_BODIES = [...FAST_BODIES, 'Moon', ...SLOW_PLANETS, 'True Node']
function chartRows(p: SheetPerson, housed: boolean, lang: SheetLang): RowNeed[] {
  const cells = housed ? 3 : 2
  const moon = bodyName('Moon', lang)
  return [
    ...CHART_BODIES.map((b) => line(`${bodyName(b, lang)}: `, { cells, core: true })),
    // 태어난 시간을 모르면 달은 하루 동안의 범위다 — 한 자리만 있으면 틀린 값이다.
    ...(p.birthTimeUnknown ? [line(`${moon}: `, { has: [' ~ '] })] : []),
    ...(housed
      ? [
          line(`${bodyName('Ascendant', lang)}: `, {
            has: [` | ${bodyName('MC', lang)}: `],
            core: true,
          }),
          line(L(lang, 'House cusps (', '하우스 시작('), { has: [', 12 '], core: true }),
        ]
      : []),
    line(L(lang, 'Aspects (', '각도(')),
  ]
}

/** 정확히 닿는 날 — 그 동안의 것이 행성마다 한 줄. 닿지 않은 행성도 '-' 로 적는다: 없는 것과 못 센 것은 다르다. */
const contactNeed = (
  table: 'transits' | 'fast planets',
  { from, through }: DayRange,
  lang: SheetLang,
  who?: Who
): TableNeed =>
  listed(lang, who)('today', 'astro', table, {
    opens: `${opening(TITLES[table], lang, who)} ${L(lang, 'exact days', '정확한 날')} ${from}~${through}]`,
    rows: (table === 'transits' ? SLOW_PLANETS : FAST_BODIES).map((b) =>
      line(`${bodyName(b, lang)}: `)
    ),
  })

/** 태어난 시간, 곳, 성별을 모른다고 적은 줄 — 없으면 상담이 없는 표를 있는 줄 안다. */
export function unknownRows(p: SheetPerson, opts: NeedOptions, who?: Who): RowNeed[] {
  const { lang } = opts
  const { saju, astro } = opts.sources
  const of = who ? `${placeOf(who)}: ` : ''
  const noTime = p.birthTimeUnknown && (saju || astro)
  const noPlace = !p.birthTimeUnknown && p.birthCityUnknown && astro
  const noChart = withZiwei(opts) && !!ziweiOff(p)
  return [
    ...(noTime ? [line(`${of}${L(lang, 'Birth time unknown: ', '태어난 시간 모름: ')}`)] : []),
    ...(noPlace ? [line(`${of}${L(lang, 'Birth place unknown: ', '태어난 곳 모름: ')}`)] : []),
    ...(saju && !p.sex ? [line(`${of}${L(lang, 'Sex not given: ', '성별 모름: ')}`)] : []),
    ...(noChart
      ? [line(`${of}${L(lang, 'No Zi Wei Dou Shu chart: ', '자미두수 명반 없음: ')}`)]
      : []),
  ]
}

/** 글자의 이름 — 영어 표에만 있다(한국어 표는 간지마다 읽는 소리가 붙는다). */
export const legendNeed = (lang: SheetLang): TableNeed[] =>
  lang === 'en'
    ? [
        listed(lang)('birth', 'saju', 'legend', {
          opens: 'Letters: ',
          rows: [line('Stages: '), line('Twelve spirits: ')],
        }),
      ]
    : []

export const todayNeed = (today: string, lang: SheetLang): TableNeed =>
  listed(lang)('today', null, 'today', {
    base: true,
    opens: `${L(lang, 'Today is ', '오늘은 ')}${dayInWords(today, lang, true)}`,
  })
/** 첫 줄의 태어난 날 — 다른 사람의 글이 섞이지 않았는지도 본다. */
export const bornRow = (p: SheetPerson, lang: SheetLang, starts = ''): RowNeed => ({
  starts,
  has: [dayInWords(p.birthDate, lang, true)],
  label: TITLES.head[lang],
  core: true,
})

/** 만 100세 전에 시작하는 10년은 늘 열 개다 — 첫 10년은 만 0세에서 5세 사이에 시작한다. */
const ZIWEI_PERIODS = 10
const ZIWEI_CELLS = { birth: 4, periods: 5, years: 6, months: 5 }
/** 사주와 점성을 함께 볼 때의 자미두수 — 태어난 시간을 모르면 없고, 성별을 모르면 10년이 없다. */
function ziweiNeeds(p: SheetPerson, opts: NeedOptions, today: string, who?: Who): TableNeed[] {
  if (!withZiwei(opts) || ziweiOff(p)) return []
  const { lang } = opts
  const add = listed(lang, who)
  const love = opts.love !== false && !sheetYoung(p, opts)
  const [born, thisYear] = [p.birthDate, today].map((d) => Number(d.slice(0, 4)))
  /** 그 음력 해가 든 10년 — 열 가지 가운데 하나다. */
  const holding = (y: number): RowNeed => {
    const spans = between(y - 9, y).map((from) => `${from}~${from + 9}`)
    return {
      starts: new RegExp(`^\\d+~\\d+ \\| (?:${spans.join('|')}) \\| `),
      cells: ZIWEI_CELLS.periods,
      label: `${y}`,
    }
  }
  return [
    add('birth', null, 'ziwei birth', {
      rows: [
        ...PALACES.map((x) => line(`${palaceName(x, lang, love)}: `, { cells: ZIWEI_CELLS.birth })),
        line(L(lang, 'Brightness, ', '밝기('), { label: L(lang, 'brightness', '밝기') }),
        line(L(lang, 'Body palace: ', '신궁(身宮): ')),
      ],
    }),
    ...(p.sex
      ? [
          add('birth', null, 'ziwei periods', {
            rows: between(1, ZIWEI_PERIODS - 1).map((i) => holding(born + 10 * i)),
            least: ZIWEI_PERIODS,
          }),
        ]
      : []),
    // 설 앞에는 지난 음력 해부터다 — 두 경우에 다 있는 해만 부르고, 나머지는 줄의 수로 안다.
    add('today', null, 'ziwei years', {
      rows: between(thisYear, thisYear + ZIWEI_YEARS - 2).map((y) => ({
        starts: `${y} ${L(lang, `age ${y - born}`, `${y - born}세`)} | `,
        cells: ZIWEI_CELLS.years,
        label: `${y}`,
      })),
      least: ZIWEI_YEARS,
    }),
    add('today', null, 'ziwei months', {
      span: { at: 0, cells: ZIWEI_CELLS.months, ...calendarSpans(today, opts).months },
    }),
  ]
}

/** 하우스가 있으면 지배성 일곱의 줄, 없으면 각의 방향만(evidence/western). 해와 달의 넓은 각은 실험이라 묻지 않는다. */
const chartLinkRows = (housed: boolean, lang: SheetLang): RowNeed[] => [
  ...(housed
    ? [
        ...Object.keys(DOMICILE).map((body) => ({
          starts: new RegExp(`^[^|]+ \\| ${bodyName(body, lang)}: `),
          cells: 3,
          label: bodyName(body, lang),
        })),
        line(L(lang, 'Houses: ', '하우스 기준: ')),
      ]
    : [line(L(lang, 'Applying: ', '접근: ')), line(L(lang, 'Separating: ', '분리: '))]),
  line(L(lang, 'Mutual reception (', '뮤추얼 리셉션(')),
]

/** 근거 구성의 표 — 줄이 하나도 없는 관계는 '없음'이라고 적는다(빈 표는 만들지 못한 것이다). */
function evidenceNeeds(p: SheetPerson, opts: NeedOptions, who?: Who): TableNeed[] {
  const { evidence, lang, sources } = opts
  if (evidence === undefined) return []
  const add = listed(lang, who)
  const ziwei = withZiwei(opts) && !ziweiOff(p)
  const links = [
    ...(sources.saju
      ? [
          add('birth', 'saju', 'saju links'),
          add('birth', 'saju', 'saju rulings'),
          ...(p.sex ? [add('birth', 'saju', 'saju cycles and years')] : []),
          add('today', 'saju', 'saju years and months'),
        ]
      : []),
    ...(sources.astro
      ? [add('birth', 'astro', 'chart links', { rows: chartLinkRows(isHoused(p, sources), lang) })]
      : []),
    // 관계는 늘 두 줄이다 — 하나면 여섯 궁이 빠졌다.
    ...(ziwei
      ? [add('birth', null, 'ziwei links', { least: 2 }), add('today', null, 'ziwei overlaps')]
      : []),
  ]
  return [
    ...(evidence >= 1 ? links : []),
    ...(evidence >= 2 ? [add('today', null, 'timing')] : []),
    add('today', null, 'scope'),
  ]
}

// ─── 목록 ─────────────────────────────────────────────────────────────────────────────

/** 저마다의 표 — 첫 줄과 오늘 줄은 뺀 것. 두 사람 표는 사람마다 한 번씩 쓴다(who). */
export function ownNeeds(p: SheetPerson, opts: NeedOptions, who?: Who): TableNeed[] {
  const { lang } = opts
  const { saju, astro } = opts.sources
  const today = ymdInTz(opts.now, opts.viewerTimeZone ?? p.timeZone)
  const [born, thisYear] = [p.birthDate, today].map((d) => Number(d.slice(0, 4)))
  const age = Math.max(0, ageOn(p.birthDate, today))
  const housed = isHoused(p, opts.sources)
  const { back, ahead } = opts.years ?? wholeLife(p, today)
  const lastYear = thisYear + ahead
  const { months, days } = calendarSpans(today, opts)
  const cells = 1 + PERIOD_CELLS
  const add = listed(lang, who)
  const names = LIFE_MILESTONES.filter((k) => !(p.birthTimeUnknown && k === 'progressed_lunar_1'))
  const years = yearRows(born, between(Math.max(born, thisYear - back), lastYear), {
    saju,
    housed,
    lang,
  })
  const needs = [
    ...(saju
      ? [
          add('birth', 'saju', 'natal', { base: true, rows: natalRows(p, lang) }),
          add('birth', 'saju', 'years', { rows: years }),
          add('today', 'saju', 'months', { span: { at: 0, cells, ...months } }),
          add('today', 'saju', 'days', { rows: dayRows(daysOf(days), lang) }),
        ]
      : []),
    // 여자와 남자가 반대 방향으로 세므로 성별을 모르면 없다.
    ...(saju && p.sex
      ? [
          add('birth', 'saju', 'cycles', {
            base: true,
            cycles: { cells: cells + 1, lastYear: Math.max(born + LAST_AGE, lastYear), today },
          }),
        ]
      : []),
    // 점성술만이면 목성과 토성이 지나는 하우스가 해마다 표의 전부다.
    ...(!saju && housed ? [add('birth', 'astro', 'calendar years', { rows: years })] : []),
    ...(astro
      ? [
          add('birth', 'astro', 'chart', { base: true, rows: chartRows(p, housed, lang) }),
          add('birth', 'astro', 'returns', {
            rows: names.map((kind) => {
              const label = milestoneName({ kind }, lang)
              return { starts: '[', has: [` ${label} `], label }
            }),
          }),
          add('today', 'astro', 'progressions now', { rows: ageRows([age, age + 1], 3, lang) }),
          contactNeed('transits', contactSpan(today, opts.evidence), lang, who),
        ]
      : []),
    ...(astro && !opts.onlyNow
      ? [add('birth', 'astro', 'progressions', { rows: ageRows(progressedAges(), 3, lang) })]
      : []),
    ...(housed
      ? [
          add('today', 'astro', 'yearly house', { rows: ageRows(lordAges(age), 4, lang) }),
          add('today', 'astro', 'solar return', {
            rows: returnRows(solarReturnYears(p, age, today), lang),
          }),
        ]
      : []),
    ...ziweiNeeds(p, opts, today, who),
    ...evidenceNeeds(p, opts, who),
  ]
  return ownedBy(p, needs)
}
const ownedBy = (p: SheetPerson, needs: readonly TableNeed[]): TableNeed[] =>
  needs.map((n) => ({ ...n, born: p.birthDate }))

/** 한 사람 상담이 늘 싣는 것 전부. */
export function personNeeds(p: SheetPerson, opts: NeedOptions): TableNeed[] {
  const { lang, sources } = opts
  const today = ymdInTz(opts.now, opts.viewerTimeZone ?? p.timeZone)
  return [
    listed(lang)('birth', null, 'head', {
      base: true,
      opens: '',
      rows: [bornRow(p, lang), ...unknownRows(p, opts)],
    }),
    ...(sources.saju ? legendNeed(lang) : []),
    ...ownNeeds(p, opts),
    todayNeed(today, lang),
  ]
}

/** 질문이 부른 때의 표 — 늘 가는 표에 없는 것만 부른다(wantedTables). */
export function extraNeeds(
  p: SheetPerson,
  wanted: WantedTables,
  opts: Pick<NeedOptions, 'lang' | 'sources'> & { today: string },
  who?: Who
): TableNeed[] {
  const { lang, today } = opts
  const { saju, astro } = opts.sources
  const born = Number(p.birthDate.slice(0, 4))
  const housed = isHoused(p, opts.sources)
  const add = (system: SheetSource, table: TableName, rows: RowNeed[]): TableNeed[] =>
    rows.length ? [listed(lang, who)('today', system, table, { rows })] : []
  const { ages, returns } = otherBirthdays(
    p,
    Math.max(0, ageOn(p.birthDate, today)),
    today,
    wanted.birthdays
  )
  const years = yearRows(
    born,
    wanted.years.filter((y) => y >= born),
    { saju, housed, lang }
  )
  const months = wanted.months.map((w) => {
    const label = `${w.startDate}~${w.endDate}`
    return { starts: `${label} | `, cells: 1 + PERIOD_CELLS, label }
  })
  return ownedBy(p, [
    ...(saju ? add('saju', 'years', years) : housed ? add('astro', 'calendar years', years) : []),
    ...add('saju', 'months', months),
    ...add('saju', 'days', dayRows(wanted.dates, lang)),
    ...(housed ? add('astro', 'yearly house', ageRows(ages, 4, lang)) : []),
    ...(housed ? add('astro', 'solar return', returnRows(returns, lang)) : []),
    ...wanted.contacts.map((r) => contactNeed('transits', r, lang, who)),
    ...wanted.fast.map((r) => contactNeed('fast planets', r, lang, who)),
    ...(astro && wanted.eclipses ? [listed(lang, who)('today', 'astro', 'eclipses')] : []),
    ...ziweiExtraNeeds(p, wanted, lang, who),
  ])
}
/** 늘 가는 표 밖의 유년과 유월(근거 구성) — 태어난 해는 음력 해가 앞설 수 있어 그다음 해부터 부른다. */
function ziweiExtraNeeds(
  p: SheetPerson,
  { ziwei }: WantedTables,
  lang: SheetLang,
  who?: Who
): TableNeed[] {
  if (!ziwei || ziweiOff(p)) return []
  const born = Number(p.birthDate.slice(0, 4))
  const years = ziwei.years.filter((y) => y > born && y <= ZIWEI_LAST_YEAR)
  const months = ziwei.months.filter(
    (r) => r.from > `${born}-12-31` && r.through < `${ZIWEI_LAST_YEAR}-12-31`
  )
  const add = listed(lang, who)
  return [
    ...(years.length
      ? [
          add('today', null, 'ziwei years', {
            rows: years.map((y) => ({
              starts: `${y} ${L(lang, `age ${y - born}`, `${y - born}세`)} | `,
              cells: ZIWEI_CELLS.years,
              label: `${y}`,
            })),
          }),
        ]
      : []),
    ...(months.length ? [add('today', null, 'ziwei months', { least: 1 })] : []),
  ]
}
