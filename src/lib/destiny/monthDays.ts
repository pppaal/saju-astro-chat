/**
 * 질문이 짚은 달의 날마다(상담 데이터용) — 운명 상담사의 '## MONTH DAYS 2027-03' / '## 그 달의 날마다',
 * 궁합 상담사의 '## COUPLE MONTH DAYS'(coupleTimeline)가 함께 쓴다.
 *
 * 상담 데이터에는 오늘부터 14일(## DAILY)만 날 줄이 있다. 그래서 '2027년 3월에 좋은 날과 나쁜 날'을 물으면
 * 답할 재료가 없어 '그 달은 이렇다'로 끝났다. 질문이 달을 짚으면(lifeYearQuery.pickDetailMonths) 그 달의
 * 모든 날을 그 턴에만 계산해 싣는다 — 날 하나는
 *   · 일진과 그 사람 원국의 관계(periodFacts — DAILY 와 같은 칸, 날짜 산술이라 시간대와 무관)
 *   · 그날 정확해지는 하늘: 행성이 그 사람의 태양·달·수성·금성·화성·상승점·중천점과 이루는 각(skyScan —
 *     '시기'의 정확 날짜 목록과 같은 스캔), 행성의 정지, 삭과 보름달(일식·월식이면 그 이름)
 * 사실만 적는다. 좋은 날과 힘든 날은 상담 모델이 이 사실을 저울질해 고른다.
 *
 * 순수 — 시계를 읽지 않는다. 날짜는 모두 timeZone 의 민용 날짜.
 */
import { collectAstroFacts } from '@/lib/destiny/astroFacts'
import { getEclipsesBetween } from '@/lib/astrology/foundation/eclipses'
import { ZODIAC_SIGNS } from '@/lib/astrology/foundation/utils'
import { phaseBoundaries } from '@/lib/calendar-engine/lunations'
import { monthWindows } from '@/lib/calendar-engine/periodPillars'
import { timingLabels } from '@/lib/destiny/astroSlim'
import { skyTargetLabel } from '@/lib/destiny/counselorTiming'
import { eclipseKindLabel } from '@/lib/destiny/eclipseRows'
import { addDaysYmd, dayStartUtcMs, weekdayOf } from '@/lib/destiny/fullDate'
import { sajuFactsOf, type LifeMapPerson } from '@/lib/destiny/lifeMap'
import type { NamedMonth } from '@/lib/destiny/lifeYearQuery'
import { formatPeriodFacts, periodNatalOf, type PeriodNatal } from '@/lib/destiny/periodFacts'
import { tenGodsPair } from '@/lib/destiny/relationTokens'
import {
  bodyAt,
  FAST_BODIES,
  findExacts,
  findStations,
  keyTargets,
  msToJd,
  SLOW_PLANETS,
  STATION_BODIES,
  type NatalSkySide,
  type NatalTarget,
} from '@/lib/destiny/skyScan'
import { BRANCHES, STEMS } from '@/lib/saju/constants'
import { computeDayPillarIndices } from '@/lib/saju/dayPillar'

type Locale = 'ko' | 'en'

const DAY_MS = 86_400_000

// ─── 날 ───────────────────────────────────────────────────────────────────────────────

export interface MonthDay {
  ymd: string
  stem: string
  branch: string
}

/** 그 달의 모든 날과 일진. */
export function daysOfMonth({ year, month }: NamedMonth): MonthDay[] {
  const mm = String(month).padStart(2, '0')
  const n = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return Array.from({ length: n }, (_, i) => {
    const { stemIndex, branchIndex } = computeDayPillarIndices(year, month, i + 1)
    return {
      ymd: `${year}-${mm}-${String(i + 1).padStart(2, '0')}`,
      stem: STEMS[stemIndex].name,
      branch: BRANCHES[branchIndex].name,
    }
  })
}

/** 오늘이 든 달의 남은 날이 모두 through 까지에 드나 — 그러면 ## DAILY 가 이미 그 달의 답이다. */
export function monthLeftBy(month: NamedMonth, today: string, through: string): boolean {
  const days = daysOfMonth(month)
  const last = days[days.length - 1].ymd
  return days[0].ymd <= today && today <= last && last <= through
}

/** 그 달과 겹치는 월주 — 절입에 바뀌어 한 달에 둘이 든다. 달의 날은 저마다 그 월주 안에 있다. */
export const pillarsOfMonth = (days: readonly MonthDay[], timeZone: string) =>
  monthWindows({ start: days[0].ymd, end: days[days.length - 1].ymd }, timeZone).sort((a, b) =>
    a.startDate.localeCompare(b.startDate)
  )

/** ' (오늘)' / ' (지난 날)' — 보는 사람의 오늘 기준. 앞날은 표시하지 않는다. */
export function dayTag(ymd: string, today: string, locale: Locale): string {
  if (ymd === today) return locale === 'ko' ? ' (오늘)' : ' (today)'
  if (ymd < today) return locale === 'ko' ? ' (지난 날)' : ' (past)'
  return ''
}

// ─── 하늘 ──────────────────────────────────────────────────────────────────────────────

export interface DayEvent {
  ymd: string
  ms: number
  text: string
}

const span = (days: readonly MonthDay[], timeZone: string): [number, number] => [
  dayStartUtcMs(days[0].ymd, timeZone),
  dayStartUtcMs(addDaysYmd(days[days.length - 1].ymd, 1), timeZone),
]

/** 그날 정확해지는 각 — 'Venus [trine] Sun'(빠른 행성과 느린 행성; 교점은 방향이라 뺀다). */
export function contactEvents(
  targets: NatalTarget[],
  days: readonly MonthDay[],
  timeZone: string,
  locale: Locale
): DayEvent[] {
  const [t0, t1] = span(days, timeZone)
  return [...FAST_BODIES, ...SLOW_PLANETS]
    .flatMap((body) => findExacts(body, targets, t0, t1, timeZone))
    .map((h) => ({
      ymd: h.ymd,
      ms: h.instantMs,
      text: `${timingLabels.point(h.body, locale)} ${skyTargetLabel(h.target, h.varies, h.aspect, locale)}${h.retro ? ' R' : ''}`,
    }))
}

/** 누구에게나 같은 그날의 하늘 — 행성의 정지, 삭과 보름달(식이면 그 이름). */
export function commonEvents(
  days: readonly MonthDay[],
  timeZone: string,
  locale: Locale
): DayEvent[] {
  const ko = locale === 'ko'
  const [t0, t1] = span(days, timeZone)
  const stations = STATION_BODIES.flatMap((b) => findStations(b, t0, t1, timeZone)).map((s) => {
    const body = timingLabels.point(s.body, locale)
    const text = ko
      ? `${body} ${s.kind === 'R' ? '역행' : '순행'} 시작`
      : `${body} turns ${s.kind === 'R' ? 'retrograde' : 'direct'}`
    return { ymd: s.ymd, ms: s.instantMs, text }
  })
  const eclipses = getEclipsesBetween(new Date(t0 - DAY_MS), new Date(t1 + DAY_MS))
  const moons = phaseBoundaries(t0, t1, timeZone).flatMap((b): DayEvent[] => {
    const isNew = b.phase === 'new_moon'
    if (!isNew && b.phase !== 'full_moon') return []
    const lon = bodyAt('Moon', msToJd(b.atMs))?.lon
    if (lon === undefined) return []
    const eclipse = eclipses.find(
      (e) =>
        e.type === (isNew ? 'solar' : 'lunar') &&
        !!e.peakUtc &&
        Math.abs(Date.parse(e.peakUtc) - b.atMs) < DAY_MS / 2
    )
    const plain = isNew ? (ko ? '삭(새달)' : 'new moon') : ko ? '보름달' : 'full moon'
    const what = eclipse
      ? ko
        ? eclipseKindLabel(eclipse, locale)
        : `${eclipseKindLabel(eclipse, locale)} eclipse (${plain})`
      : plain
    const sign = timingLabels.sign(ZODIAC_SIGNS[Math.floor(lon / 30)], locale)
    return [{ ymd: b.date, ms: b.atMs, text: ko ? `${sign}자리 ${what}` : `${what} in ${sign}` }]
  })
  return [...stations, ...moons]
}

/** 그날의 일을 순간 순서로 — 'Venus [trine] Sun, full moon in Virgo'. 없으면 ''. */
export const eventsOn = (events: readonly DayEvent[], ymd: string): string =>
  events
    .filter((e) => e.ymd === ymd)
    .sort((a, b) => a.ms - b.ms)
    .map((e) => e.text)
    .join(', ')

/** 머리줄의 하늘 풀이 — 실제로 본 본명 점만 적는다(시각 미상이면 달·상승점·중천점이 없다). */
export function skyLegendOfDays(targets: readonly NatalTarget[], locale: Locale): string {
  const points = targets.map((t) => timingLabels.point(t.name, locale))
  return locale === 'ko'
    ? `그날 정확해지는 것: 행성이 타고난 ${points.join('·')}과 이루는 각(R = 거꾸로 가며), 행성의 역행·순행 시작, 삭과 보름달`
    : `what is exact that day: a planet to the natal ${points.join(', ')} (R = moving backward), a planet turning retrograde or direct, the new and full moon`
}

// ─── 운명 상담사의 블록 ──────────────────────────────────────────────────────────────────

export interface MonthDaysInput {
  month: NamedMonth
  /** 줄의 시계 — 출생 tz(## DAILY·## MONTHS AHEAD 와 같은 축). */
  timeZone: string
  /** 보는 사람의 오늘 — (오늘)·(지난 날) 표시. */
  today: string
  /** 태어난 날 — 그 전날까지는 싣지 않는다. */
  birthDate: string
  /** 사주를 안 쓰거나 못 만들었으면 null. */
  natal: PeriodNatal | null
  /** 점성을 안 쓰거나 못 만들었으면 null. */
  sky: NatalSkySide | null
}

/**
 * '## MONTH DAYS 2027-03' — 그 달에 걸친 월주 두 줄(날은 그 달 안에서 읽는다)과 날마다 한 줄. 점성만이면
 * 간지가 없어, 하늘에 정확해지는 일이 있는 날만 적는다.
 */
export function formatMonthDays(input: MonthDaysInput, locale: Locale): string {
  const { natal: n, sky, timeZone: tz } = input
  const ko = locale === 'ko'
  const days = daysOfMonth(input.month).filter((d) => d.ymd >= input.birthDate)
  if (!days.length || (!n && !sky)) return ''
  const targets = sky ? keyTargets(sky) : []
  const events = sky
    ? [...contactEvents(targets, days, tz, locale), ...commonEvents(days, tz, locale)]
    : []
  const legend = sky ? skyLegendOfDays(targets, locale) : ''
  const name = `${ko ? '## 그 달의 날마다' : '## MONTH DAYS'} ${days[0].ymd.slice(0, 7)}`
  if (!n) {
    const rows = days.flatMap((d) => {
      const text = eventsOn(events, d.ymd)
      const day = `${d.ymd} ${weekdayOf(d.ymd, locale)}${dayTag(d.ymd, input.today, locale)}`
      return text ? [`${day}: ${text}`] : []
    })
    if (!rows.length) return ''
    const head = ko
      ? `${name} (${legend}; 적히지 않은 날은 없음)`
      : `${name} (${legend}; a day not listed has none)`
    return [head, ...rows].join('\n')
  }
  const gods = (stem: string, branch: string) => tenGodsPair(n.dayStem, stem, branch, locale)
  const head = ko
    ? `${name} (그 달의 모든 날; 칸은 일진과 같음${legend ? `; 행성 = ${legend}` : ''})`
    : `${name} (every day of the month; columns as in DAILY${legend ? `; planets = ${legend}` : ''})`
  const months = pillarsOfMonth(days, tz).map(
    (w) =>
      `${ko ? '월주' : 'month'} ${w.startDate}~${w.endDate} ${w.stem}${w.branch} (${gods(w.stem, w.branch)}): ${formatPeriodFacts(n, w.stem, w.branch, locale, { brief: true })}`
  )
  const rows = days.map((d) => {
    const text = eventsOn(events, d.ymd)
    const facts = formatPeriodFacts(n, d.stem, d.branch, locale, { brief: true, love: false })
    return (
      `${d.ymd} ${weekdayOf(d.ymd, locale)}${dayTag(d.ymd, input.today, locale)} ` +
      `${d.stem}${d.branch} (${gods(d.stem, d.branch)}): ${facts}` +
      (text ? ` · ${ko ? '행성' : 'planets'} ${text}` : '')
    )
  })
  return [head, ...months, ...rows].join('\n')
}

/**
 * 한 사람의 '그 달의 날마다' — 달마다 한 블록. 점성 재료를 못 만들면 사주 칸만 싣는다. 출생 정규화
 * (정오 앵커·출생 tz·좌표)는 호출자가 끝낸 값이다.
 */
export async function buildMonthDays(
  person: LifeMapPerson,
  months: readonly NamedMonth[],
  locale: Locale,
  opts: { now: Date; today: string; sources: { saju: boolean; astro: boolean } }
): Promise<string> {
  const natal = opts.sources.saju
    ? periodNatalOf(sajuFactsOf(person, opts.now), person.gender)
    : null
  const astro = opts.sources.astro
    ? await collectAstroFacts({ ...person, timezone: person.timeZone }, opts.now)
    : null
  const sky = astro && {
    chart: astro._chart,
    placeUnreliable: astro.natal.placeUnreliable === true,
    timeUnknown: person.birthTimeUnknown === true,
  }
  return months
    .map((month) =>
      formatMonthDays(
        {
          month,
          timeZone: person.timeZone,
          today: opts.today,
          birthDate: person.birthDate,
          natal,
          sky,
        },
        locale
      )
    )
    .filter(Boolean)
    .join('\n\n')
}
