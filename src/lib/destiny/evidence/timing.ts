/**
 * 시기 색인 — 체계마다 나뉜 표의 사실을 시작하는 때의 차례로 다시 놓은 것. 새 사실도 판단도 없다: 좋은 때와 나쁜 때,
 * 점수, 고르거나 피할 날은 어디에도 없고, 합과 충, 화록과 화기, 부드러운 각과 부딪치는 각을 똑같이 싣는다.
 *
 * 줄(해, 달)은 찾는 자리일 뿐이다. 사실은 저마다 자기 첫날과 끝날을 가지고 시작하는 줄에 한 번만 적힌다(timingFacts).
 * 달의 줄은 지난 여섯 달부터 열두 달 뒤까지 — 그 뒤의 월운과 유월은 싣지 않고, 무엇을 뺐는지 머리에 적는다.
 */
import { timingFacts, timingSpan, type TimingFact } from '@/lib/destiny/evidence/timingFacts'
import { contactSpan, type RawPerson } from '@/lib/destiny/rawTables/load'
import type { Rows } from '@/lib/destiny/rawTables/person'
import { L, NONE } from '@/lib/destiny/rawTables/words'
import type { SheetLang } from '@/lib/destiny/sheetWords'

/** 달의 줄은 이번 달 뒤로 열두 달까지. */
const MONTHS_AHEAD = 12

const monthOf = (ymd: string) => ymd.slice(0, 7)
const yearOf = (ymd: string) => ymd.slice(0, 4)
const monthCount = (ymd: string) => Number(yearOf(ymd)) * 12 + Number(ymd.slice(5, 7)) - 1
const monthAt = (n: number) => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`
const listOf = (from: number, through: number) =>
  Array.from({ length: Math.max(0, through - from + 1) }, (_, i) => from + i)

/** 줄의 해와 같은 해는 적지 않는다 — '02-04~2028-02-03'. */
const written = ({ from, through, text }: TimingFact, year = '') => {
  const day = (ymd: string) => (yearOf(ymd) === year ? ymd.slice(5) : ymd)
  return `${day(from)}${through ? `~${day(through)}` : ''} ${text}`
}

export function timingTable(raw: RawPerson, lang: SheetLang): string[] {
  const facts = timingFacts(raw, lang)
  const { since, last } = timingSpan(raw)
  const shown = { saju: raw.months.length > 0, ziwei: !!raw.ziwei, sky: !!raw.contacts }
  const cells = (['saju', 'ziwei', 'sky'] as const).filter((cell) => shown[cell])
  // 지난 여섯 달의 첫날에 걸린 월운과 유월은 그 앞달에 시작한다 — 그 달의 줄부터.
  const first = [since, ...facts.filter((f) => f.cell !== 'long' && f.through).map((f) => f.from)]
    .map(monthOf)
    .sort()[0]
  const end = [monthAt(monthCount(raw.view.today) + MONTHS_AHEAD), monthOf(raw.monthsEnd)].sort()[0]

  const monthRow = (ym: string) => [
    ym,
    ...cells.map(
      (cell) =>
        facts
          .filter((f) => f.cell === cell && monthOf(f.from) === ym)
          .map((f) => written(f, yearOf(ym)))
          .join(' / ') || NONE
    ),
  ]
  /** 해의 줄 — 긴 것과, 달의 줄이 끝난 뒤의 하늘. 그 뒤의 월운과 유월은 싣지 않는다. */
  const yearRow = (year: string) => [
    year,
    ...facts
      .filter((f) => yearOf(f.from) === year && monthOf(f.from) >= first)
      .filter((f) => f.cell === 'long' || (f.cell === 'sky' && monthOf(f.from) > end))
      .map((f) => written(f, year)),
  ]
  const running = [
    L(lang, `begun before ${first}`, `${first} 전에 시작한 것`),
    ...facts.filter((f) => monthOf(f.from) < first).map((f) => written(f)),
  ]
  const months = cells.length ? listOf(monthCount(first), monthCount(end)).map(monthAt) : []
  const rows = [
    running,
    ...listOf(Number(yearOf(first)), Number(yearOf(last))).flatMap((year) => [
      yearRow(`${year}`),
      ...months.filter((ym) => yearOf(ym) === `${year}`).map(monthRow),
    ]),
  ]
  return [
    ...head(raw, shown, { since, first, end, last: yearOf(last) }, lang),
    ...rows.filter((row) => row.length > 1).map((row) => row.join(' | ')),
  ]
}

interface Shown {
  saju: boolean
  ziwei: boolean
  sky: boolean
}
type Phrase = string | false | undefined
const said = (phrases: readonly Phrase[]): string[] => phrases.filter((p): p is string => !!p)

/** 달의 줄의 칸들 — 칸마다 무엇이 어떤 차례로 서는지. 세운과 만나는 것은 앞사람의 색인에만 있다. */
const columns = (
  { saju, ziwei, sky }: Shown,
  { lords, second }: RawPerson,
  lang: SheetLang
): string[] =>
  said([
    saju &&
      `${L(
        lang,
        'month pair, ten gods of stem/branch: what it meets in the birth chart',
        '월운 간지, 천간/지지의 십신: 원국과 만나는 것'
      )}${second ? '' : L(lang, '; what it meets in the year pair', '; 세운과 만나는 것')}`,
    ziwei &&
      L(
        lang,
        'palace of the Zi Wei month, birth palaces of its Lu, Quan, Ke, Ji (in brackets: Lu or Ji of birth, ten years or year in the same palace)',
        '유월의 궁, 록·권·과·기(화록·화권·화과·화기)가 있는 타고난 궁(괄호: 같은 궁에 있는 타고난·대한·유년의 록이나 기)'
      ),
    sky &&
      said([
        L(
          lang,
          'exact transit: moving planet, aspect, birth planet',
          '정확한 트랜짓: 지나는 행성-출생 행성 각도'
        ),
        lords.length > 0 && L(lang, '* ruler of the profection then', '* 그때 프로펙션의 주인'),
        L(lang, 'again = the same contact exact once more', '다시 = 앞의 같은 각이 또 정확해짐'),
      ]).join(', '),
  ])

/** 여기 싣지 않은 것 — 이 사람의 표에 있는 것만. */
function leftOut(raw: RawPerson, { saju, ziwei }: Shown, end: string, lang: SheetLang): string[] {
  const { view, lords } = raw
  const months = said([
    saju && L(lang, 'month pairs', '월운'),
    ziwei && L(lang, 'Zi Wei months', '유월'),
  ])
  const later = months.length > 0 && monthOf(raw.monthsEnd) > end
  return said([
    later &&
      L(
        lang,
        `${months.join(' and ')} beginning after ${end}`,
        `${end} 뒤에 시작하는 ${months.join('과 ')}`
      ),
    saju &&
      L(
        lang,
        'days, stages and twelve spirits, a birth pillar repeated, season trines, trines completed by two times together',
        '일진, 십이운성과 십이신살, 원국과 같은 간지(복음), 방합, 두 시기가 함께 이루는 삼합'
      ),
    ziwei && L(lang, 'the stars of the changes', '사화가 붙는 별'),
    ziwei && !!view.person.sex && L(lang, 'small periods', '소한'),
    lords.length > 0 &&
      L(
        lang,
        'houses of Jupiter and Saturn, solar returns',
        '목성과 토성이 지나는 하우스, 솔라 리턴'
      ),
    !!view.sky && L(lang, 'progressions', '프로그레션'),
  ])
}

function head(
  raw: RawPerson,
  shown: Shown,
  span: { since: string; first: string; end: string; last: string },
  lang: SheetLang
): string[] {
  const { view, lords, evidence, second } = raw
  const { saju, sky } = shown
  const { since, first, end, last } = span
  const counted = `${since}~${contactSpan(view.today, evidence).through}`
  const cells = columns(shown, raw, lang)
  const left = leftOut(raw, shown, end, lang)
  const range = `${first}~${last}`
  // 읽는 법은 두 사람에게 같다 — 앞사람의 머리에 한 번만. 칸과 빠진 것은 사람마다 다를 수 있어 저마다 적는다.
  const title = second
    ? L(
        lang,
        `[PERIOD INDEX, ${range}] Read it like the first person's${saju ? ". What month and year pairs meet in each other is the calendar's, the same for both: it stands only there" : ''}`,
        `[시기 색인, ${range}년] 읽는 법은 앞사람의 색인과 같음${saju ? '. 월운과 세운끼리 만나는 것은 달력의 일이라 두 사람에게 같음: 거기에만 적음' : ''}`
      )
    : L(
        lang,
        `[PERIOD INDEX, the facts of ${range} in the tables again, in the order in which they begin] Nothing new and no judgment; several systems at one time do not make a thing more certain. Year and month are only the place to look: each fact has its own first~last day (or its one day) and stands once, where it begins; a cell with only '-': nothing begins in that month`,
        `[시기 색인, ${range}년에 걸친 표의 사실을 시작하는 날의 차례로 다시 놓은 것] 새 사실도 판단도 없고, 여러 체계가 같은 때에 있다고 더 확실한 것이 아님. 해와 달은 찾는 자리일 뿐: 사실마다 자기 첫날~끝날(하루의 일은 그날)이 있고, 시작하는 줄에 한 번만 적음. '-'뿐인 칸은 그달에 시작하는 것이 없음`
      )
  return [
    title,
    ...(cells.length ? [`${L(lang, 'Month row', '달의 줄')}: ${cells.join(' | ')}`] : []),
    said([
      `${L(lang, 'Year row: the longer things beginning in it', '해의 줄: 그해에 시작하는 긴 것')}${sky ? L(lang, ` and the transits after ${end}`, `과 ${end} 뒤의 트랜짓`) : ''}`,
      sky && L(lang, `Transits counted only for ${counted}`, `트랜짓은 ${counted}만 셈`),
      saju &&
        !second &&
        L(
          lang,
          'A combination is a meeting only, its transformation is not checked',
          '합은 만남만 적음(합화 조건은 확인하지 않음)'
        ),
      left.length > 0 && `${L(lang, 'Only in the tables', '표에만 있음')}: ${left.join(', ')}`,
      view.person.birthTimeUnknown && unsure(shown, lang),
    ]).join('. '),
  ]
}

/** 태어난 시간을 모르면 날짜가 다를 수 있다 — 대운 표와 트랜짓 표의 머리와 같은 말. */
const unsure = ({ saju, sky }: Shown, lang: SheetLang) =>
  `${L(lang, 'Birth time unknown', '태어난 시간을 몰라')}${L(lang, ': ', ' ')}${[
    ...(saju ? [L(lang, 'cycles can differ by up to two months', '대운은 두 달까지')] : []),
    ...(sky ? [L(lang, 'transits by days or a few weeks', '트랜짓은 며칠에서 몇 주까지')] : []),
  ].join(', ')}${L(lang, '', ' 다를 수 있음')}`

export const timingRows = (raw: RawPerson, lang: SheetLang): Rows[] => [
  ['timing', () => timingTable(raw, lang)],
]
