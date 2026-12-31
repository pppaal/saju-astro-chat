/**
 * 묻는 때(wantedTables)에 글에 적힌 때(writtenTimes)를 더한다 — 근거 구성만. 표에 없는 것만 더하고, 자미두수도 같은 때의
 * 줄을 갖는다: 세 체계가 같은 때를 말해야 견줄 수 있다. 순수: 시계 없음.
 */
import { monthWindows, type PeriodWindow } from '@/lib/calendar-engine/periodPillars'
import { merged, outside, type DayRange } from '@/lib/destiny/askedSpan'
import type { ShownTables, WantedTables } from '@/lib/destiny/rawTables/extras'
import { contactSpan } from '@/lib/destiny/rawTables/load'
import { ZIWEI_YEARS } from '@/lib/destiny/rawTables/ziwei'
import { datesOf, monthRange, type AskedTimes } from '@/lib/destiny/sheetExtras'
import type { SheetOptions } from '@/lib/destiny/sheetRows'
import type { WrittenTimes } from '@/lib/destiny/writtenTimes'
import { lunarToSolar } from '@/lib/saju/lunarDate'

/** 글에 적힌 때를 몇이나 더 싣나 — 날짜를 길게 늘어놓아도 요청이 커지지 않게. 넘친 것은 이름을 적는다(left). */
export const MOST_WRITTEN = { days: 62, months: 12, years: 3, contactSpans: 3 } as const
/** 날의 줄은 모두 해서 두 달까지 — 그보다 많으면(날짜 마흔 개와 그 둘레) 둘레는 빼고 적힌 날만 싣는다. */
export const MOST_DAY_ROWS = 62

const oneDay = (d: string): DayRange => ({ from: d, through: d })
const windowDays = (w: PeriodWindow): DayRange => ({ from: w.startDate, through: w.endDate })
const holds = (r: DayRange, d: string) => d >= r.from && d <= r.through
const holdsAll = (r: DayRange, x: DayRange) => holds(r, x.from) && holds(r, x.through)
const monthOf = (d: string): DayRange =>
  monthRange({ year: Number(d.slice(0, 4)), month: Number(d.slice(5, 7)) })
const cut = <T>(xs: readonly T[], most: number) => [xs.slice(0, most), xs.slice(most)] as const

/** 긴 구간에서 날의 줄이 없는 동안 — '2027-04-01~2027-07-31'. 있는 줄 사이에서만 고르지 않게 적어 둔다. */
const withoutRows = (long: readonly DayRange[], has: (d: string) => boolean): string[] =>
  merged(
    long.flatMap((r) =>
      datesOf(r)
        .filter((d) => !has(d))
        .map(oneDay)
    )
  ).map((r) => (r.from === r.through ? r.from : `${r.from}~${r.through}`))

/** 그날이 든 음력 해 — 설 앞이면 지난해다. */
const lunarYearOf = (ymd: string): number => {
  const year = Number(ymd.slice(0, 4))
  const first = lunarToSolar(year, 1, 1)
  if (!first.ok) return year
  const { month, day } = first.solar
  return Number(ymd.slice(5, 7)) * 100 + Number(ymd.slice(8)) < month * 100 + day ? year - 1 : year
}
/** 해마다 표의 해 — 사주의 해는 2월 초에 바뀐다. */
const tableYearOf = (ymd: string, saju: boolean): number =>
  Number(ymd.slice(0, 4)) - (saju && ymd.slice(5, 7) === '01' ? 1 : 0)

/** 늘 가는 표에 없는 유년과 유월 — 물은 해, 적힌 해, 덧붙는 월운의 동안. */
function ziweiWanted(
  ranges: readonly DayRange[],
  years: readonly number[],
  today: string
): NonNullable<WantedTables['ziwei']> {
  const first = lunarYearOf(today)
  const months = merged(ranges)
  const all = [...years, ...months.flatMap((r) => [lunarYearOf(r.from), lunarYearOf(r.through)])]
  return {
    years: [...new Set(all)]
      .filter((y) => y < first || y >= first + ZIWEI_YEARS)
      .sort((a, b) => a - b)
      .slice(0, ZIWEI_YEARS),
    months,
  }
}

/** 이 동안에 드는 월운 가운데 늘 가는 표에도, 이미 부른 것에도 없는 것. */
function newWindows(
  ranges: readonly DayRange[],
  known: readonly PeriodWindow[],
  shown: ShownTables
): PeriodWindow[] {
  const has = new Set(known.map((w) => w.startDate))
  return ranges
    .flatMap((r) => monthWindows({ start: r.from, end: r.through }, shown.timeZone))
    .filter((w) => w.endDate < shown.months.from || w.startDate > shown.months.through)
    .filter((w) => !has.has(w.startDate) && has.add(w.startDate))
}

/**
 * 적힌 날은 그날의 줄 하나, 그날이 표 밖의 달이면 그 달의 줄과 정확한 날도. 적힌 해는 그해의 줄 하나다: 열두 달은 그해를
 * 물을 때만(wantedTables).
 */
export function withWritten(
  wanted: WantedTables,
  written: WrittenTimes,
  asked: AskedTimes,
  shown: ShownTables,
  { saju, astro }: SheetOptions['sources']
): WantedTables {
  const contactsShown = shown.contacts ?? contactSpan(shown.today)
  const around = wanted.dates.length > MOST_DAY_ROWS ? [] : wanted.dates
  const [days, moreDays] = cut(
    written.days.filter(
      (d) => !holds(shown.days, d) && !around.includes(d) && !wanted.fast.some((r) => holds(r, d))
    ),
    MOST_WRITTEN.days
  )
  const [months, moreMonths] = cut(
    written.months.map(monthRange).filter((r) => !holdsAll(shown.months, r)),
    MOST_WRITTEN.months
  )
  const ranges = [...days.map(oneDay), ...months]
  const [years, moreYears] = cut(
    [...new Set([...written.years, ...ranges.map((r) => tableYearOf(r.from, saju))])].filter(
      (y) => (y < shown.years.from || y > shown.years.through) && !wanted.years.includes(y)
    ),
    MOST_WRITTEN.years
  )
  const away = ranges.filter((r) => !holdsAll(shown.months, r))
  const contacts = merged(ranges.flatMap((r) => outside(monthOf(r.from), contactsShown)))
  const names = new Set(wanted.counted.map((c) => c.name.ko))
  const left = [
    ...withoutRows(
      written.long,
      (d) => holds(shown.days, d) || around.includes(d) || days.includes(d)
    ),
    ...moreDays,
    ...moreMonths.map((r) => r.from.slice(0, 7)),
    ...moreYears.map(String),
  ]
  return {
    ...wanted,
    years: [...wanted.years, ...years].sort((a, b) => a - b),
    months: saju
      ? [...wanted.months, ...newWindows(away, wanted.months, shown)].sort((a, b) =>
          a.startDate.localeCompare(b.startDate)
        )
      : [],
    dates: saju ? [...around, ...days].sort() : [],
    contacts: astro
      ? merged([...wanted.contacts, ...contacts.slice(0, MOST_WRITTEN.contactSpans)])
      : [],
    fast: astro && !saju ? merged([...wanted.fast, ...days.map(oneDay)], 7) : wanted.fast,
    counted: [...wanted.counted, ...written.counted.filter((c) => !names.has(c.name.ko))],
    ...(saju && astro
      ? {
          ziwei: ziweiWanted(
            [...wanted.months.map(windowDays), ...away],
            [...asked.stretch, ...asked.yearMonths, ...written.years],
            shown.today
          ),
        }
      : {}),
    ...(left.length ? { left } : {}),
    ...(written.unborn.length ? { unborn: written.unborn } : {}),
  }
}
