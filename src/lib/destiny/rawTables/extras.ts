/**
 * 질문에 따라 덧붙는 계산 원본 표 — 표에 없는 해, 달, 날만, 표와 같은 꼴로. 저장하지 않는다: 질문마다 다르다.
 *
 * 어떤 때를 부르는 질문인지는 sheetExtras.askedTimes 가 읽는다. 해를 부르면 그해의 달마다와 그해
 * 생일부터의 하우스와 솔라 리턴을, 달을 부르면 그 달의 하루하루를, 날을 부르면 그날을 싣는다. 느린 행성의 정확한
 * 날은 표의 세 해 밖을 부를 때, 빠른 행성의 날은 날 표가 없는 점성술만의 상담에서만. 두 사람 표도 쓴다.
 */
import { monthWindows, type PeriodWindow } from '@/lib/calendar-engine/periodPillars'
import { merged, outside, type DayRange } from '@/lib/destiny/askedSpan'
import type { MissingTable } from '@/lib/destiny/counselorSheet'
import type { EvidenceLevel } from '@/lib/config/counselorVariant'
import { addDaysYmd, weekdayOf, ymdInTz } from '@/lib/destiny/fullDate'
import { withoutBirthDates, type AgePeople, type TimeText } from '@/lib/destiny/lifeYearQuery'
import {
  calendarSpans,
  clockOf,
  contactsIn,
  contactSpan,
  loadRawBase,
  lordsAt,
  otherBirthdays,
  solarReturnsOf,
  wholeLife,
  type RawBase,
  type RawPersonOptions,
} from '@/lib/destiny/rawTables/load'
import { extraNeeds } from '@/lib/destiny/rawTables/manifest'
import { calendarTables, yearsTable } from '@/lib/destiny/rawTables/person'
import {
  contactTable,
  eclipseTable,
  lordsTable,
  solarReturnTable,
} from '@/lib/destiny/rawTables/sky'
import { wholeExtras } from '@/lib/destiny/rawTables/whole'
import { withWritten } from '@/lib/destiny/rawTables/writtenExtras'
import {
  hasZiweiYear,
  ziweiMonthsIn,
  ziweiMonthTable,
  ziweiYearTable,
} from '@/lib/destiny/rawTables/ziwei'
import {
  askedTimes,
  datesOf,
  extrasBlock,
  fastExactsOn,
  monthRange,
  SOON_DAYS,
  yearRange,
  type AskedTimes,
} from '@/lib/destiny/sheetExtras'
import type { SheetOptions, SheetPerson } from '@/lib/destiny/sheetRows'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { asksAboutEclipses } from '@/lib/destiny/turnNeeds'
import { withListedDates, writtenTimes, type CountedTime } from '@/lib/destiny/writtenTimes'
import { logger } from '@/lib/logger'
import { ziweiYear } from '@/lib/ziwei'

/** 표가 이미 싣는 것 — 그 밖의 때만 덧붙인다. */
export interface ShownTables {
  today: string
  timeZone: string
  /** 해마다 표의 첫 해와 마지막 해. */
  years: { from: number; through: number }
  months: DayRange
  days: DayRange
  /** 정확한 날의 표가 싣는 동안 — 비우면 오늘부터의 것(contactSpan). */
  contacts?: DayRange
}
export interface WantedTables {
  years: number[]
  months: PeriodWindow[]
  dates: string[]
  /** 느린 행성의 정확한 날을 셀 동안. */
  contacts: DayRange[]
  /** 그해 생일부터 한 해를 적을 해. */
  birthdays: number[]
  /** 빠른 행성의 정확한 날을 셀 동안 — 점성술만 볼 때. */
  fast: DayRange[]
  eclipses: boolean
  /** 코드가 센 날 — '50일 뒤', 'Chuseok'. 표 앞에 날짜를 한 줄로 적는다. */
  counted: CountedTime[]
  /** 표에 없는 유년의 음력 해와 유월의 동안 — 근거 구성만. */
  ziwei?: { years: number[]; months: DayRange[] }
  /** 글에 적혔지만 너무 많아 싣지 않은 때 — 근거 구성만. */
  left?: string[]
  /** 글에 적혔지만 태어나기 전이라 셀 것이 없는 때(근거 구성만). */
  unborn?: string[]
}

const L = (lang: SheetLang, en: string, ko: string) => (lang === 'ko' ? ko : en)

/** 날마다의 줄은 많아야 두 달 — 달을 셋 넘게 짚으면 달의 줄이 답이다. */
const MOST_DAY_MONTHS = 2
/** 질문이 부른 때 가운데 표에 없는 것. */
function wantedTables(
  asked: AskedTimes,
  shown: ShownTables,
  opts: { sources: SheetOptions['sources']; eclipses: boolean }
): WantedTables {
  const { today, timeZone } = shown
  const { saju, astro } = opts.sources
  const thisYear = Number(today.slice(0, 4))
  // 올해나 이번 달을 통째로 물으면 지난 날은 답이 아니다 — 지난 일을 물으면 거꾸로 지난 날만 답이다.
  const part = (r: DayRange): DayRange =>
    r.from < today && r.through >= today
      ? asked.over
        ? { ...r, through: addDaysYmd(today, -1) }
        : { ...r, from: today }
      : r
  const named = asked.months.map(monthRange).map(part)
  const spans = merged([...asked.yearMonths.map(yearRange).map(part), ...named])
  const windows = (r: DayRange) => monthWindows({ start: r.from, end: r.through }, timeZone)
  const has = new Set(windows(shown.months).map((w) => w.startDate))
  const months = new Map(
    spans.flatMap(windows).flatMap((w) => (has.has(w.startDate) ? [] : [[w.startDate, w] as const]))
  )
  const inShown = (d: string) => d >= shown.days.from && d <= shown.days.through
  // 물은 날이 있으면 그날들만, 아니면 짚은 달의 하루하루. 짚은 날이 모두 표에 있으면 그 둘레는 필요 없다.
  const days = asked.dates.length
    ? asked.named.length && asked.named.every(inShown)
      ? asked.dates.filter(inShown)
      : asked.dates
    : named.length <= MOST_DAY_MONTHS
      ? named.flatMap(datesOf)
      : []
  const soon = asked.soon ? datesOf({ from: today, through: addDaysYmd(today, SOON_DAYS - 1) }) : []
  return {
    years: [
      ...new Set([
        ...asked.stretch,
        ...asked.yearMonths,
        // 사주의 해는 2월 초에 바뀐다.
        ...asked.months.map((m) => (saju && m.month === 1 ? m.year - 1 : m.year)),
      ]),
    ]
      .filter((y) => y < shown.years.from || y > shown.years.through)
      .sort((a, b) => a - b),
    months: saju ? [...months.values()] : [],
    dates: saju ? [...new Set(days)].filter((d) => !inShown(d)).sort() : [],
    contacts: astro ? spans.flatMap((r) => outside(r, shown.contacts ?? contactSpan(today))) : [],
    // 내년 생일까지는 표에 있다.
    birthdays: astro ? asked.yearMonths.filter((y) => y < thisYear || y > thisYear + 1) : [],
    // 토요일만 물었어도 그 사이의 날까지 — 표의 머리가 말하는 동안을 다 센다.
    fast:
      astro && !saju
        ? merged(
            [...soon, ...days].map((d) => ({ from: d, through: d })),
            7
          )
        : [],
    eclipses: astro && opts.eclipses,
    counted: asked.counted,
  }
}

/** 셀 표가 없나 — 날짜를 알리는 줄만 있거나 아무것도 없다. */
export const wantsNoTable = ({
  eclipses,
  counted: _,
  left: __,
  unborn: ___,
  ziwei,
  ...lists
}: WantedTables): boolean =>
  !eclipses &&
  !ziwei?.years.length &&
  !ziwei?.months.length &&
  Object.values(lists).every((x) => !x.length)

/** 센 때를 글로 — 날은 요일까지, 달과 해는 어림('18개월 뒤 = 2028-06쯤'). */
const countedAs = ({ name, ymd }: CountedTime, lang: SheetLang): string =>
  ymd.length === 10
    ? `${name[lang]} = ${ymd} (${weekdayOf(ymd, lang)})`
    : `${name[lang]} = ${L(lang, `about ${ymd}`, `${ymd}쯤`)}`
/** 'Dates in the question: in 50 days = 2027-02-14 (Sun)' — 코드가 센 날은 상담사가 다시 세지 않는다. */
export const countedLines = (
  { counted, left, unborn }: WantedTables,
  lang: SheetLang
): string[] => {
  const days = counted.map((c) => countedAs(c, lang))
  return [
    ...(days.length
      ? [`${L(lang, 'Dates in the question:', '질문이 말한 날:')} ${[...new Set(days)].join('; ')}`]
      : []),
    // 없는 까닭은 자료의 범위(evidence/scope)와 같은 말로 연다.
    ...(left?.length
      ? [
          `${L(lang, 'Not calculated', '계산하지 않음')}: ${left.join(', ')} ${L(lang, '(more dates in the question than fit this time)', '(질문에 적힌 때가 많아 이번에는 뺌)')}`,
        ]
      : []),
    ...(unborn?.length
      ? [
          `${L(lang, 'Outside the range', '기간 범위 밖')}: ${unborn.join(', ')} ${L(lang, '(before birth)', '(태어나기 전)')}`,
        ]
      : []),
  ]
}

/** 한 사람의 덧붙는 표들 — 한 부분이 실패해도 나머지는 간다. */
export async function extraTables(
  raw: RawBase,
  wanted: WantedTables,
  lang: SheetLang
): Promise<string[]> {
  const { view: v, timeZone, age } = raw
  const { ages, returns } = otherBirthdays(v.person, age, v.today, wanted.birthdays)
  const parts: ReadonlyArray<
    readonly [name: string, make: () => readonly string[] | Promise<readonly string[]>]
  > = [
    [
      'years',
      () => {
        const years = (v.map?.years ?? []).filter((y) => wanted.years.includes(y.year))
        return yearsTable(v, years, lang)
      },
    ],
    ...calendarTables({ view: v, months: wanted.months, days: wanted.dates }, lang),
    ...wanted.contacts.map(
      (r) => ['transits', () => contactTable(raw, contactsIn(raw, r), r, lang)] as const
    ),
    ...wanted.fast.map(
      (r) =>
        [
          'fast planets',
          () => contactTable(raw, fastExactsOn(v, datesOf(r), timeZone), r, lang, true),
        ] as const
    ),
    ['yearly house', () => lordsTable({ lords: lordsAt(v, ages) }, lang)],
    ['solar return', async () => solarReturnTable(await solarReturnsOf(v, returns), lang)],
    ['eclipses', () => (wanted.eclipses ? eclipseTable(raw, lang) : [])],
    ...ziweiExtras(raw, wanted, lang),
  ]
  const out: string[] = []
  for (const [name, make] of parts) {
    try {
      const rows = await make()
      if (rows.length) out.push(rows.join('\n'))
    } catch (err) {
      logger.warn(`[rawTables] extra ${name} failed`, {
        err: err instanceof Error ? err.message : String(err),
      })
    }
  }
  return out
}

/** 늘 가는 표에 없는 때의 자미두수 — 그 사람이 태어난 뒤의 음력 해만. */
function ziweiExtras(
  { view, ziwei }: RawBase,
  wanted: WantedTables,
  lang: SheetLang
): Array<readonly [string, () => string[]]> {
  if (!ziwei || !wanted.ziwei) return []
  const { person, who } = view
  const years = wanted.ziwei.years.filter((y) => hasZiweiYear(ziwei, y))
  const months = wanted.ziwei.months.flatMap((r) => ziweiMonthsIn(ziwei, r.from, r.through))
  const layers = () => years.map((y) => ziweiYear(ziwei, y))
  return [
    ...(years.length
      ? [['ziwei years', () => ziweiYearTable(layers(), person, lang, who.love)] as const]
      : []),
    ...(months.length
      ? [['ziwei months', () => ziweiMonthTable(months, lang, who.love)] as const]
      : []),
  ]
}

/** 질문에 덧붙는 글(없으면 '')과, 부른 때 가운데 만들지 못한 것. */
export interface RawExtras {
  text: string
  missing: MissingTable[]
}
export const NO_EXTRAS: RawExtras = { text: '', missing: [] }

export interface RawExtrasOptions extends Omit<RawPersonOptions, 'love' | 'years'> {
  /** 이번 질문과 앞 대화(timeTexts). */
  texts: readonly TimeText[]
  lang: SheetLang
}

/** 이 사람들의 덧붙는 표 — 해마다의 줄이 필요할 때만 그 해들까지 센다. */
export const loadForExtras = (
  person: SheetPerson,
  opts: RawPersonOptions,
  wanted: WantedTables,
  today: string
): Promise<RawBase> => {
  const away = wanted.years.map((y) => y - Number(today.slice(0, 4)))
  return loadRawBase(person, {
    ...opts,
    years: { back: Math.max(0, ...away.map((n) => -n)), ahead: Math.max(0, ...away) },
    monthsThrough: 0,
    days: 1,
    // 단계를 지우기 전에 시계를 정한다 — 아니면 덧붙는 날짜만 태어난 곳의 날짜가 된다.
    timeZone: clockOf(person, opts),
    evidence: undefined,
    ...(wanted.ziwei ? { ziwei: true } : {}),
  })
}

/** 무엇이 덧붙나 — 하나도 없으면 null(계산하지 않는다). */
export function wantedFor(
  texts: readonly TimeText[],
  shown: ShownTables,
  opts: {
    birthYear: number
    names?: ReadonlyArray<string | null | undefined>
    ages?: AgePeople
    sources: SheetOptions['sources']
    /** 근거 구성이면 묻는 때만이 아니라 글에 적힌 때를 모두 싣는다. */
    evidence?: EvidenceLevel
  }
): WantedTables | null {
  const { today, timeZone } = shown
  const { birthYear, names, ages, sources, evidence } = opts
  const read =
    evidence === undefined
      ? texts
      : texts.map((t) => withoutBirthDates(withListedDates(t), { birthYear, today }))
  const asked = askedTimes(read, {
    ...{ birthYear, today, timeZone, names, ages },
    ...(evidence === undefined ? {} : { toldYears: true as const }),
  })
  const eclipses = asksAboutEclipses(texts.slice(0, 1))
  const own = wantedTables(asked, shown, { sources, eclipses })
  const wanted =
    evidence === undefined
      ? own
      : withWritten(
          own,
          writtenTimes(read, { birthYear, today, names, ages }),
          asked,
          shown,
          sources
        )
  return wantsNoTable(wanted) && !countedLines(wanted, 'en').length ? null : wanted
}

/** 이번 질문에 덧붙는 표. */
export async function buildRawExtras(
  person: SheetPerson,
  opts: RawExtrasOptions
): Promise<RawExtras> {
  const { texts, lang, ...load } = opts
  const { sources } = opts
  const today = ymdInTz(opts.now, opts.viewerTimeZone ?? person.timeZone)
  const { back, ahead } = wholeLife(person, today)
  const thisYear = Number(today.slice(0, 4))
  const wanted = wantedFor(
    texts,
    {
      today,
      timeZone: clockOf(person, opts),
      years: { from: thisYear - back, through: thisYear + ahead },
      ...calendarSpans(today, opts),
      contacts: contactSpan(today, opts.evidence),
    },
    { birthYear: thisYear - back, sources, evidence: opts.evidence }
  )
  if (!wanted) return NO_EXTRAS
  const counted = countedLines(wanted, lang)
  if (wantsNoTable(wanted)) return { text: extrasBlock(counted, lang), missing: [] }
  const { tables, missing } = await wholeExtras({
    people: [person],
    lang,
    sources,
    needs: extraNeeds(person, wanted, { lang, sources, today }),
    make: async () => extraTables(await loadForExtras(person, load, wanted, today), wanted, lang),
  })
  return { text: extrasBlock([...counted, ...(tables ? [tables] : [])], lang), missing }
}
