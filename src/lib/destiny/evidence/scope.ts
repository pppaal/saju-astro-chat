/**
 * 자료의 범위 — 무엇을 계산했고, 없는 것은 왜 없는지. 없는 까닭마다 정해진 말로 줄을 연다: 표 밖의 달을 아무 일 없는
 * 달로, '-' 를 계산하지 않은 것으로 읽지 않게. 풀이도 좋고 나쁨도 없다.
 *
 * 기간은 표를 만든 재료에서 읽는다 — 상수를 따로 적으면 표가 바뀔 때 어긋난다. 어느 시계로 세었는지는 말하지만 곳과
 * 시간대의 이름은 적지 않는다. 말하지 않는 것(정책)은 지시문에 한 번만 있다: 여기서 다시 적거나 늘리지 않는다.
 */
import { contactSpan, hasHouses, type RawPerson } from '@/lib/destiny/rawTables/load'
import { L } from '@/lib/destiny/rawTables/words'
import { ziweiYearsFrom } from '@/lib/destiny/rawTables/ziwei'
import type { SheetLang } from '@/lib/destiny/sheetWords'

type Pair = readonly [en: string, ko: string]
type Raw = Pick<RawPerson, 'view' | 'months' | 'days' | 'ziwei' | 'evidence' | 'second'> &
  Pick<RawPerson, 'monthsFrom' | 'monthsEnd'>

const list = (xs: readonly Pair[], lang: SheetLang) =>
  xs.map(([en, ko]) => L(lang, en, ko)).join(', ')
/** 표마다의 기간 — 달까지만 적는다: 하루까지의 끝은 그 표의 머리와 줄에 있다. */
function spans(raw: Raw): Pair[] {
  const { view: v, days, ziwei, monthsFrom, monthsEnd } = raw
  const years = v.map?.years ?? []
  const contacts = contactSpan(v.today, raw.evidence)
  const lunar = ziwei ? ziweiYearsFrom(ziwei, v.today).map((l) => l.lunarYear) : []
  const between = (from?: string | number, through?: string | number) => `${from}~${through}`
  const life = between(years[0]?.year, years.at(-1)?.year)
  const months = between(monthsFrom.slice(0, 7), monthsEnd.slice(0, 7))
  const transits = between(contacts.from.slice(0, 7), contacts.through.slice(0, 7))
  const pairs: ReadonlyArray<false | Pair> = [
    // 점성술만 보면 하우스가 있을 때만 해마다의 표가 있다.
    v.saju
      ? [`saju years ${life}`, `세운 ${life}`]
      : hasHouses(v) && [`years ${life}`, `해 ${life}`],
    !!v.saju &&
      (ziwei
        ? [`saju and Zi Wei months ${months}`, `월운과 유월 ${months}`]
        : [`months ${months}`, `월운 ${months}`]),
    !!v.saju && [`days ${between(days[0], days.at(-1))}`, `일진 ${between(days[0], days.at(-1))}`],
    !!lunar.length && [
      `Zi Wei years ${between(lunar[0], lunar.at(-1))}`,
      `유년 ${between(lunar[0], lunar.at(-1))}`,
    ],
    !!v.sky && [`transits ${transits}`, `트랜짓 ${transits}`],
  ]
  return pairs.filter((x): x is Pair => !!x)
}

/** 이 사람에게 없는 것 — 무엇이 없는지는 출생 자료의 줄(unknownLines)에 한 번만 적고, 여기서는 그 줄을 가리킨다. */
function missingRows({ view: v, ziwei }: Raw, lang: SheetLang): string[] {
  const { birthTimeUnknown: noTime, birthCityUnknown: noPlace, sex } = v.person
  const chart = ziwei === undefined ? '' : L(lang, ', and Zi Wei', '과 자미두수')
  const lacking = [
    ...(!noTime && noPlace && v.sky ? [L(lang, "'Birth place unknown'", "'태어난 곳 모름'")] : []),
    ...(!sex && v.saju ? [L(lang, "'Sex not given'", "'성별 모름'")] : []),
  ].join(', ')
  return [
    noTime &&
      L(
        lang,
        `Cannot be used, birth time unknown: what the line 'Birth time unknown' lists${chart}`,
        `생시 불명으로 사용할 수 없음: '태어난 시간 모름' 줄에 적힌 것${chart}`
      ),
    lacking &&
      L(
        lang,
        `Not enough information: what is listed after ${lacking}`,
        `정보 부족: ${lacking} 줄에 적힌 것`
      ),
  ].filter((x): x is string => !!x)
}

/** 두 사람이면 말의 뜻은 앞사람의 것에 한 번만 적고(second), 뒷사람은 저의 기간과 없는 것만 적는다. */
export function scopeRows(raw: Raw, lang: SheetLang): string[] {
  const { view: v, ziwei, second } = raw
  const calculated = L(lang, 'Calculated', '계산 결과 있음')
  if (second)
    return [
      L(lang, '[WHAT IS HERE AND WHAT IS NOT]', '[자료의 범위]'),
      `${calculated}: ${list(spans(raw), lang)}`,
      ...missingRows(raw, lang),
    ]
  const never: ReadonlyArray<false | Pair> = [
    ["the chart of anyone who isn't here", '여기 없는 사람의 차트'],
    ['times of day', '하루 중의 시각'],
    !!ziwei && ['Zi Wei days', '자미두수의 날'],
    !!v.sky && ['transits that never become exact', '정확히 닿지 않는 트랜짓'],
    !!v.sky && [
      'fast-planet transits and eclipses unless just before the question',
      '질문 앞에 없으면 빠른 행성의 트랜짓, 일식, 월식',
    ],
  ]
  return [
    L(
      lang,
      "[WHAT IS HERE AND WHAT IS NOT] never work out what isn't here",
      '[자료의 범위] 없는 것은 스스로 세지 않음'
    ),
    `${calculated}: ${list([...spans(raw), ['tables just before the question', '질문 앞의 표']], lang)}`,
    L(
      lang,
      "No such signal: '-' or 'none'. Checked, and there was none",
      "해당하는 신호 없음: '-'나 '없음'. 세었는데 없었음"
    ),
    L(lang, 'Outside the range: any other time', '기간 범위 밖: 위 기간을 벗어난 때'),
    `${L(lang, 'Not calculated', '계산하지 않음')}: ${list(
      never.filter((x): x is Pair => !!x),
      lang
    )}`,
    L(
      lang,
      "Calculation failed: whatever is listed as 'Could not be calculated this time'",
      "계산 실패: '이번에 계산하지 못한 자료'로 적힌 것"
    ),
    ...missingRows(raw, lang),
    L(
      lang,
      'Limited by policy: what your instructions rule out',
      '정책상 사용 제한: 지시에서 말하지 않기로 한 것'
    ),
    L(
      lang,
      'Dates follow the place where the person asking is now, births the place of birth',
      '날짜는 묻는 사람이 지금 있는 곳, 출생은 태어난 곳의 시계'
    ),
  ]
}
