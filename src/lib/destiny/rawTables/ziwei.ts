/**
 * 자미두수의 표 — 한 사람의 명반과 때를 엔진(lib/ziwei)이 준 그대로 적는다. 판단은 없다.
 *
 * 명반과 10년은 평생 같고(birth), 열 해와 달들은 하루 동안 같다(today). 나이는 다른 표와 같은 셈이다: 그해 생일에
 * 되는 만 나이 = 음력 해 - 태어난 양력 해(엔진의 세는나이에서 하나를 빼면 1월생이 틀린다). 사주와 점성을 함께 볼
 * 때만 싣는다 — 하나만 고른 사람에게는 이 표도 이름도 없다. 태어난 시간을 모르면 명반이 없고, 성별을 모르면 10년과
 * 소한이 없다(여자와 남자가 반대로 센다): 지어내지 않고 없다고 적는다(ziweiOff · person.ts unknownLines).
 */
import type { SheetPerson } from '@/lib/destiny/sheetRows'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { L, NONE, pairName } from '@/lib/destiny/rawTables/words'
import {
  calculateZiweiChart,
  ziweiDecade,
  ziweiMonths,
  ziweiYear,
  ziweiYearAt,
  type ZiweiChart,
  type ZiweiDecadeLayer,
  type ZiweiLayer,
  type ZiweiMonthLayer,
  type ZiweiPalace,
  type ZiweiPalaceName,
  type ZiweiStar,
  type ZiweiStarName,
  type ZiweiYearLayer,
} from '@/lib/ziwei'

/** 이 나이가 넘어 시작하는 10년은 적지 않는다. */
export const ZIWEI_LAST_AGE = 100
/** 올해와 앞으로 열 해. 달은 월운 표가 끝나는 날까지다(calendarSpans) — 한쪽만 짧으면 그 뒤의 때를 반만 읽는다. */
export const ZIWEI_YEARS = 11
/** 엔진이 세는 태어난 해 — 음력 표가 있는 동안이다. */
const BIRTH_YEARS = { from: 1900, through: 2050 }
/** 유년과 유월을 셀 수 있는 마지막 음력 해. */
export const ZIWEI_LAST_YEAR = BIRTH_YEARS.through
/** 유년과 유월을 셀 수 있는 음력 해인가 — 태어나기 전과, 음력 표가 끝난 뒤의 해는 엔진이 던진다. */
export const hasZiweiYear = (c: ZiweiChart, lunarYear: number): boolean =>
  lunarYear >= c.birth.lunar.year && lunarYear <= BIRTH_YEARS.through
/** 짝으로 읽지 않을 때(만 18세 미만, 친구, 가족) 적지 않는 별 — 도화와 혼인의 별. 사주 표도 뺀다. */
const PARTNER_STARS: readonly string[] = ['hongluan', 'tianxi', 'xianchi', 'tianyao']
/** 읽는 소리가 같은 다른 이름이 있는 잡성 — 한자를 함께 적는다. */
const SAME_READING: readonly string[] = ['tianyue_ill', 'tianshang', 'xianchi']

// ─── 명반 ────────────────────────────────────────────────────────────────────────────

/** 명반을 세울 수 없는 까닭 — 입력만 보고 안다(목록과 글이 같은 것을 본다). 세울 수 있으면 null. */
export const ziweiOff = (person: SheetPerson): 'time' | 'date' | null => {
  if (person.birthTimeUnknown) return 'time'
  const year = Number(person.birthDate.slice(0, 4))
  return year < BIRTH_YEARS.from || year > BIRTH_YEARS.through ? 'date' : null
}

/** 명반 — 세울 수 없으면 null. 셀 수 있는 사람인데 엔진이 던지면 그대로 던진다(표가 빠진 것이 된다). */
export function ziweiChartOf(person: SheetPerson): ZiweiChart | null {
  if (ziweiOff(person)) return null
  const result = calculateZiweiChart({
    birthDate: person.birthDate,
    birthTime: person.birthTime,
    gender: person.sex ?? undefined,
    timezone: person.timeZone,
    longitude: person.longitude,
  })
  return result.status === 'ok' ? result.chart : null
}

// ─── 이름 ────────────────────────────────────────────────────────────────────────────

/** 짝으로 읽지 않는 사이에는 부부궁을 '일대일 관계궁'이라 적는다 — 자료에도 메모에도 결혼 이야기가 없다. */
const SPOUSE = {
  en: { love: 'Spouse', plain: 'One-to-One' },
  ko: { love: '부부궁', plain: '일대일 관계궁' },
} as const
const seat = (p: ZiweiPalaceName, lang: SheetLang, love: boolean): string =>
  p.id === 'spouse' ? SPOUSE[lang][love ? 'love' : 'plain'] : L(lang, p.en, p.ko)
/** '관록궁' / 'Career Palace'. 엔진은 부처궁이라 하고, 표와 답은 널리 쓰는 부부궁이라 한다. */
export const palaceName = (p: ZiweiPalaceName, lang: SheetLang, love: boolean): string =>
  L(lang, `${seat(p, lang, love)} Palace`, seat(p, lang, love))
/** 별의 이름 — '칠살' / 'Seven Killings'. */
export const starName = (s: ZiweiStarName, lang: SheetLang): string => L(lang, s.en, s.ko)
/** 네 가지 변화 — '화록' / 'Lu (gain)'. 재물 궁과 섞이지 않게 영어는 뜻을 따로 적는다. */
const CHANGE: Readonly<Record<string, string>> = {
  lu: 'Lu (gain)',
  quan: 'Quan (control)',
  ke: 'Ke (good name)',
  ji: 'Ji (snag)',
}
export const changeName = (t: { id: string; ko: string }, lang: SheetLang): string =>
  L(lang, CHANGE[t.id], t.ko)

const pairOf = (
  { stem, branch }: { stem: { hanja: string }; branch: { hanja: string } },
  lang: SheetLang
) => pairName(stem.hanja, branch.hanja, lang, true)
/** 명주와 신주 — 읽는 소리가 같은 별(天相, 天傷)이 있어 한자를 함께 적는다. */
const masterName = (s: ZiweiStarName, lang: SheetLang) =>
  L(lang, `${s.en} ${s.hanja}`, `${s.ko}(${s.hanja})`)
const list = (xs: readonly string[]) => xs.join(', ') || NONE

// ─── 명반의 줄 ─────────────────────────────────────────────────────────────────────────

function starCell(s: ZiweiStar, lang: SheetLang): string {
  const hanja = s.group !== 'minor' || SAME_READING.includes(s.id)
  const level = s.brightness && L(lang, s.brightness.en.replace(/ \(.*/, ''), s.brightness.ko)
  return lang === 'ko'
    ? `${s.ko}${hanja ? `(${s.hanja})` : ''}${level ? ` ${level}` : ''}`
    : `${s.en.replace(/, (.+)$/, ' ($1)')}${hanja ? ` ${s.hanja}` : ''}${level ? ` [${level}]` : ''}`
}
export const mainStars = (p: ZiweiPalace) => p.stars.filter((s) => s.group === 'major')
export const birthChanges = (p: ZiweiPalace, lang: SheetLang): string[] =>
  p.stars.flatMap((s) =>
    s.transformation ? [`${changeName(s.transformation, lang)} ${starName(s, lang)}`] : []
  )
/** 궁의 이름과 간지 — '관록궁: 丁酉(정유)'. */
export const palaceHead = (p: ZiweiPalace, lang: SheetLang, love: boolean) =>
  `${palaceName(p, lang, love)}: ${pairOf(p, lang)}`

function palaceRow(p: ZiweiPalace, lang: SheetLang, love: boolean): string {
  const shown = p.stars.filter((s) => love || !PARTNER_STARS.includes(s.id))
  const cells = (groups: readonly string[]) =>
    list(shown.filter((s) => groups.includes(s.group)).map((s) => starCell(s, lang)))
  const from = !mainStars(p).length && p.borrowed && palaceName(p.borrowed.from, lang, love)
  return [
    palaceHead(p, lang, love),
    from ? L(lang, `none (opposite: ${from})`, `없음(맞은편 ${from})`) : cells(['major']),
    `${cells(['helper', 'difficult'])} / ${cells(['minor'])}`,
    list(birthChanges(p, lang)),
  ].join(' | ')
}

export function ziweiNatalTable(c: ZiweiChart, lang: SheetLang, love: boolean): string[] {
  const { lunar, hour } = c.birth
  return [
    L(
      lang,
      '[ZI WEI BIRTH CHART] palace: pair | main stars [brightness] | helper stars / small stars | changes given at birth',
      '[자미두수 명반] 궁: 간지 | 주성과 밝기 | 보조성 / 잡성 | 타고난 사화'
    ),
    ...c.palaces.map((p) => palaceRow(p, lang, love)),
    L(
      lang,
      'Brightness, from brightest: Temple, Thriving, Settled, Useful, Neutral, Unsettled, Fallen. Changes: Lu (gain), Quan (control), Ke (good name), Ji (snag)',
      '밝기(밝은 순서): 묘, 왕, 득지, 이익, 평화, 불득지, 함지'
    ),
    [
      L(
        lang,
        `Body palace: same place as the ${palaceName(c.bodyPalace, lang, love)}`,
        `신궁(身宮): ${palaceName(c.bodyPalace, lang, love)}과 같은 자리`
      ),
      `${L(lang, 'Five-element number', '오행국')}: ${L(lang, c.bureau.en, c.bureau.ko)}`,
      `${L(lang, 'Life master', '명주')}: ${masterName(c.lifeMaster, lang)}`,
      `${L(lang, 'Body master', '신주')}: ${masterName(c.bodyMaster, lang)}`,
      `${L(lang, 'Born', '태어난 때')}: ${L(lang, `${lunar.en}, ${hour.en} hour`, `${lunar.ko} ${hour.ko}시`)}`,
    ].join(' | '),
    ...c.notices.map((n) => `${L(lang, 'Note', '참고')}: ${L(lang, n.en, n.ko)}`),
  ]
}

// ─── 때 ─────────────────────────────────────────────────────────────────────────────

/** 뜻을 뺀 이름만 — 'Lu'. */
const plainChange = (t: { id: string; ko: string }, lang: SheetLang) =>
  changeName(t, lang).split(' ')[0]
/** 때의 사화 중 얻는 것과 걸리는 것 — 메모가 뜻 뒤에 적는 이름. '화록 탐랑 재백궁' / 'Lu Greedy Wolf in Wealth Palace'. */
export const gainAndSnag = (l: ZiweiLayer, lang: SheetLang, love: boolean): string[] =>
  l.transformations
    .filter((t) => t.transformation.id === 'lu' || t.transformation.id === 'ji')
    .map((t) =>
      [
        plainChange(t.transformation, lang),
        starName(t.star, lang),
        ...(lang === 'en' ? ['in'] : []),
        palaceName(t.palace, lang, love),
      ].join(' ')
    )
/** 표의 칸 — 넷 다. '화록 탐랑(재백궁)' / 'Lu Greedy Wolf (Wealth)'. 영어 이름의 뜻은 명반 밑의 줄에 있다. */
const allChanges = (l: ZiweiLayer, lang: SheetLang, love: boolean): string =>
  list(
    l.transformations.map(
      (t) =>
        `${plainChange(t.transformation, lang)} ${starName(t.star, lang)}${L(lang, ' ', '')}(${seat(t.palace, lang, love)})`
    )
  )
const cells = (l: ZiweiLayer, lang: SheetLang, love: boolean): string[] => [
  palaceName(l.natalPalace, lang, love),
  pairName(l.pillar.stem.hanja, l.pillar.branch.hanja, lang),
  allChanges(l, lang, love),
]
const daysOf = ({ dates }: ZiweiLayer) => `${dates.from}~${dates.to}`

const bornIn = (person: SheetPerson) => Number(person.birthDate.slice(0, 4))
/** 그 10년의 만 나이 — 그해 생일에 되는 나이. */
export const decadeAges = ({ decade }: ZiweiDecadeLayer, person: SheetPerson) => ({
  from: decade.lunarYears.from - bornIn(person),
  through: decade.lunarYears.to - bornIn(person),
})
/** 100세 전에 시작하는 10년들 — 성별을 모르면 없다. */
export const ziweiDecades = (c: ZiweiChart, person: SheetPerson): ZiweiDecadeLayer[] =>
  c.decades.status === 'known'
    ? c.decades.value
        .map((d) => ziweiDecade(c, d))
        .filter((l) => decadeAges(l, person).from < ZIWEI_LAST_AGE)
    : []

export function ziweiDecadeTable(
  c: ZiweiChart,
  person: SheetPerson,
  lang: SheetLang,
  love: boolean
): string[] {
  const rows = ziweiDecades(c, person).map((l) => {
    const { from, through } = decadeAges(l, person)
    const { lunarYears } = l.decade
    return [
      `${from}~${through}`,
      `${lunarYears.from}~${lunarYears.to}`,
      ...cells(l, lang, love),
    ].join(' | ')
  })
  if (!rows.length) return []
  return [
    L(
      lang,
      '[ZI WEI TEN-YEAR PERIODS] age turned in the first and last year | lunar years | palace the period stands in | pair | changes of the period: star and the birth palace it is in',
      '[자미두수 대한(10년)] 첫해와 끝해 생일에 되는 만 나이 | 음력 해 | 그 10년이 놓이는 궁 | 간지 | 그 10년의 사화: 별과 그 별이 있는 타고난 궁'
    ),
    ...rows,
  ]
}

/** 오늘이 든 음력 해부터 열 해. */
export const ziweiYearsFrom = (c: ZiweiChart, today: string): ZiweiYearLayer[] => {
  const first = ziweiYearAt(c, today).lunarYear
  return Array.from({ length: ZIWEI_YEARS }, (_, i) => ziweiYear(c, first + i))
}
export const ziweiYearTable = (
  years: readonly ZiweiYearLayer[],
  person: SheetPerson,
  lang: SheetLang,
  love: boolean
): string[] => [
  L(
    lang,
    '[ZI WEI YEARS] lunar year, age turned that year | dates (from Lunar New Year) | palace the year stands in | pair | changes of the year | palace of the small period',
    '[자미두수 유년(한 해)] 음력 해, 그해 생일에 되는 만 나이 | 기간(설부터) | 그해가 놓이는 궁 | 간지 | 그해의 사화 | 소한이 놓이는 궁'
  ),
  ...years.map((l) => {
    const age = l.lunarYear - bornIn(person)
    return [
      L(lang, `${l.lunarYear} age ${age}`, `${l.lunarYear} ${age}세`),
      daysOf(l),
      ...cells(l, lang, love),
      l.minorYear.status === 'known' ? palaceName(l.minorYear.value.palace, lang, love) : NONE,
    ].join(' | ')
  }),
]

/** from 부터 through 까지에 하루라도 걸치는 유월들 — 셀 수 있는 음력 해의 것만. */
export function ziweiMonthsIn(c: ZiweiChart, from: string, through: string): ZiweiMonthLayer[] {
  const [first, last] = [from, through].map((d) => Number(d.slice(0, 4)))
  return Array.from({ length: last - first + 2 }, (_, i) => first - 1 + i)
    .filter((y) => hasZiweiYear(c, y))
    .flatMap((y) => ziweiMonths(c, y))
    .filter(({ dates }) => !!dates.from && !!dates.to && dates.from <= through && dates.to >= from)
}
export const ziweiMonthTable = (
  months: readonly ZiweiMonthLayer[],
  lang: SheetLang,
  love: boolean
): string[] => [
  L(
    lang,
    '[ZI WEI MONTHS] dates | lunar month | palace the month stands in | pair | changes of the month',
    '[자미두수 유월(한 달)] 기간 | 음력 달 | 그달이 놓이는 궁 | 간지 | 그달의 사화'
  ),
  ...months.map((l) => [daysOf(l), `${l.month}`, ...cells(l, lang, love)].join(' | ')),
]
