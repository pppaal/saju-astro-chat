/**
 * 쉬운 달력 화면 도우미 — 서버가 렌더한 PlainMonth 들을 날짜로 찾고, 오늘에 따라 달라지는
 * 말(시제 · '다음 좋은 날')과 그려지는 표시(drawnState)만 붙인다. 순수 함수(오늘은 서버가 정한
 * todayIso 를 받는다). 판정은 하나도 하지 않는다 — 표시는 PlainDay.k 와 PlainMonth.best 에서만.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type {
  DayKind,
  PlainDay,
  PlainMonth,
  PurposeDay,
  PurposeId,
} from '@/lib/calendar-engine/plain/plainTypes'
import { undateText } from '@/lib/calendar-engine/derivers/datedText'
import { longestSpan } from '@/lib/calendar-engine/plain/hourSpan'
import {
  addDays,
  dowOf,
  drawnState,
  drawnTitle,
  say,
  ui,
  type DrawnMark,
} from '@/lib/calendar-engine/plain/plainWords'
import styles from './FortuneCalendar.module.css'

export { drawnState, drawnTitle, type DrawnMark }

export const isGood = (d: PlainDay | undefined): boolean =>
  !!d && (d.k === 'good' || d.k === 'best')

/** 오늘이 아닌 날의 문장 — 'today' → 'that day'(엔진 공용 규칙 undateText). */
export function tense(text: string, isToday: boolean, locale: AppLocale): string {
  return isToday ? text : undateText(text, locale === 'ko')
}

export interface DayIndex {
  byIso: Map<string, PlainDay>
  isos: string[]
}

export function indexMonths(months: Record<string, PlainMonth>): DayIndex {
  const byIso = new Map<string, PlainDay>()
  for (const m of Object.values(months)) for (const d of m.days) byIso.set(d.iso, d)
  return { byIso, isos: [...byIso.keys()].sort() }
}

/** 그날 다음의 좋은 날 — 지난 날을 열었으면 오늘부터(clarity D14). 받아 둔 달 안에서만. */
export function nextGoodIso(idx: DayIndex, afterIso: string, todayIso: string): string | null {
  const from = afterIso < todayIso ? todayIso : addDays(afterIso, 1)
  return idx.isos.find((iso) => iso >= from && isGood(idx.byIso.get(iso))) ?? null
}

/**
 * 이 달이 오늘 기준 지난 달 · 이번 달 · 앞 달 중 어디인지.
 * 'YYYY-MM' 문자열 비교 — todayIso 는 서버가 정한 보는 사람 기준 날짜.
 */
export function monthPhase(ym: string, todayIso: string): 'past' | 'now' | 'future' {
  const todayYm = todayIso.slice(0, 7)
  return ym < todayYm ? 'past' : ym > todayYm ? 'future' : 'now'
}

/** 데이터 절약 모드 · 2G 면 한가할 때 미리 받지 않는다(Network Information API — 없으면 받는다). */
export function shouldIdlePrefetch(nav: Navigator | undefined): boolean {
  const conn = (
    nav as (Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }) | undefined
  )?.connection
  if (!conn) return true
  if (conn.saveData) return false
  return !/(^|-)2g$/.test(conn.effectiveType ?? '')
}

const MARK_CLASS: Record<DrawnMark, string | undefined> = {
  good: styles.mGood,
  best: styles.mBest,
  easy: styles.mEasy,
  none: styles.mNone,
}
/** 그려지는 표시의 칠 — 칸 · 날짜 칩 · 열쇠 줄이 같은 클래스를 쓴다. */
export const markClass = (mark: DrawnMark): string => MARK_CLASS[mark] ?? ''
const ICON_CLASS: Record<DrawnMark, string | undefined> = {
  good: styles.icGood,
  best: styles.icBest,
  easy: styles.icEasy,
  none: undefined,
}
/** 표시 아이콘의 색(해 · 별 · 구름) — 지난 날 칸은 CSS 가 회색으로 덮는다. */
export const iconClass = (mark: DrawnMark): string => ICON_CLASS[mark] ?? ''
/** 엔진 종류 → 그려지는 표시의 칠(mixed · ordinary 는 칠 없음). */
export const kindClass = (k: DayKind): string => markClass(drawnState(k))

export function cx(...xs: Array<string | false | null | undefined>): string {
  return xs.filter(Boolean).join(' ')
}

/**
 * 그날의 이름 — 공휴일 · 누구나 아는 날(칸에는 쓰지 않는다: 회색 줄 · 읽기 이름에만). 칸에 맞춰 자른 이름
 * ('Presidents\'')이 아니라 온 이름을 쓴다. 'MLK Day' 처럼 짧은 이름이 온 이름만큼 알려진 것은 그대로.
 */
export function holidayOf(month: PlainMonth, d: number): string | null {
  const e =
    month.events.find((x) => x.d === d && x.kind === 'holiday') ??
    month.events.find((x) => x.d === d && x.kind === 'day')
  if (!e) return null
  return / Day$/.test(e.label) ? e.label.replace(/\u00AD/g, '') : e.text.split(' · ')[0]
}

/**
 * The longest stretch of the day's smoother hours in the fewest letters: '3:00 pm – 11:00 pm' → '3–11 pm'.
 * The whole list stays under 'More about this day'. null: nothing to show, or a form we don't know.
 */
export function shortHours(hours: string | null, locale: AppLocale): string | null {
  const s = longestSpan(hours)
  if (!s) return null
  const pm = (t: number) => t % 1440 >= 720
  const special = (t: number) => t % 720 === 0
  const half = (t: number) => t % 60 !== 0
  const h12 = (t: number) => Math.floor(t / 60) % 12 || 12
  if (locale === 'ko') {
    const word = (t: number) => (t % 1440 === 0 ? '밤' : t === 720 ? '낮' : pm(t) ? '오후' : '오전')
    const clock = (t: number) => `${h12(t)}시${half(t) ? ' 반' : ''}`
    const same = word(s.from) === word(s.to)
    return `${word(s.from)} ${same && !half(s.from) ? h12(s.from) : clock(s.from)}–${same ? '' : `${word(s.to)} `}${clock(s.to)}`
  }
  const clock = (t: number) =>
    special(t) ? (pm(t) ? 'noon' : 'midnight') : `${h12(t)}${half(t) ? ':30' : ''}`
  const half12 = (t: number) => (special(t) ? '' : pm(t) ? ' pm' : ' am')
  const same = pm(s.from) === pm(s.to) && !special(s.from) && !special(s.to)
  return `${clock(s.from)}${same ? '' : half12(s.from)}–${clock(s.to)}${half12(s.to)}`
}

/** A row never ends inside a time: '6:30 / pm', '오후 / 6:30'. */
export const wholeTimes = (text: string): string =>
  text.replace(/\d (?=[ap]m\b)|오[전후] (?=\d)/gi, (s) => `${s.trimEnd()}\u00a0`)

/** 'Good day for family' · 'Friend plans: another day' · 'Take it easy' (old rows): the name a day carries. */
export const dayTitle = (d: PlainDay, locale: AppLocale): string =>
  d.acts?.title ?? drawnTitle(d.k, locale)

/** The good days of a month that are still to come. */
export const goodsLeft = (m: PlainMonth, todayIso: string): PlainDay[] =>
  m.days.filter((d) => isGood(d) && d.iso >= todayIso)

/**
 * The month the line, the share button and the calendar-file button talk about: the one on the page, or
 * the next one when this month has no good day left. Near the end of a month nobody needs its past days.
 */
export function monthAhead(
  m: PlainMonth,
  next: PlainMonth | undefined,
  todayIso: string
): PlainMonth {
  const now = monthPhase(m.ym, todayIso) === 'now'
  return now && next && goodsLeft(m, todayIso).length === 0 ? next : m
}

/**
 * The plan of a month: its best day still to come, and how many days to take it easy are still to come. The
 * best day comes with the very line it has, but for today (its line stands on the card above) and for a day
 * with a picture: its name says enough, the rest stands under the picture.
 */
export function monthPlan(
  m: PlainMonth,
  todayIso: string,
  locale: AppLocale,
  named = false
): string {
  const left = goodsLeft(m, todayIso).sort((a, b) => b.score - a.score)
  // Today's card stands right above the month: only the best day of all is worth naming there again.
  const best = left.find((d) => d.d === m.best) ?? left.find((d) => d.iso !== todayIso) ?? left[0]
  return say.monthPlan(
    {
      best: best && {
        iso: best.iso,
        title: best.acts?.title,
        line: best.iso === todayIso || best.acts?.kind ? undefined : best.acts?.do?.text,
        top: best.k === 'best',
        today: best.iso === todayIso,
      },
      rest: m.days.filter((d) => d.k === 'easy' && d.iso > todayIso).map((d) => d.iso),
      begun: m.days[0].iso <= todayIso,
    },
    named ? m.name : null,
    locale
  )
}

/** Which date it is: the first pick, one that fits as well, one to stay away from. */
export type PurposeWord = 'purposeBest' | 'purposeAlso' | 'purposeNot'
/** A date the row under the month names, with the words it shows there. */
export interface PurposeDate {
  day: PlainDay
  word: PurposeWord
  why: string
  /** The whole reason, for the window of the day: there no other date stands above it. */
  full: string
}
/** What the row 'What do you need a day for?' answers for one thing. */
export interface PurposeAnswer {
  /** The one that fits best first, the others in the order of the calendar. Three at most. */
  days: PurposeDate[]
  not: PurposeDate | null
  /** No pick in the month on the page: the first pick of the next one, when it is loaded. */
  next: PurposeDate | null
}
/** The date somebody opened from that row: the window says first what it was opened for. */
export interface PurposePick extends PurposeDate {
  /** 'A first date' */
  label: string
}

/** How many dates one thing gets. The server keeps the same number for every day of the month (dayPurpose.DATES). */
export const PURPOSE_DATES = 3

const isWeekend = (iso: string) => dowOf(iso) % 6 === 0

/**
 * The dates of one thing that are still to come. The list of the month is sorted by how well a day fits, so
 * the first ones left are the ones. A date with the same reason as one above it says what is different about
 * it (weekend, mark, hours, or else the other system); a date that differs in nothing is left out, unless the
 * calendar itself calls the day by the thing. One reason a row: what the other system adds stands in the window
 * of the day. null: the month has no such list (an example, or an old saved month).
 */
export function purposeAnswer(
  m: PlainMonth,
  next: PlainMonth | undefined,
  id: PurposeId,
  todayIso: string,
  locale: AppLocale
): PurposeAnswer | null {
  const found = (month?: PlainMonth) => month?.purposes?.find((p) => p.id === id)
  const p = found(m)
  if (!p) return null
  const ahead = (month: PlainMonth, list: readonly PurposeDay[]) =>
    list.flatMap((x) => {
      const day = month.days[x.d - 1]
      return day && day.iso >= todayIso ? [{ x, day }] : []
    })
  const date = ({ x, day }: { x: PurposeDay; day: PlainDay }, word: PurposeWord): PurposeDate => ({
    day,
    word,
    why: x.why,
    full: x.more ? `${x.why} ${x.more}` : x.why,
  })
  const [best, ...rest] = ahead(m, p.days).slice(0, PURPOSE_DATES)
  const first = new Map<string, PlainDay>()
  const days = (best ? [best, ...rest.sort((a, b) => a.x.d - b.x.d)] : []).flatMap((o, i) => {
    const { x, day } = o
    const out = date(o, i ? 'purposeAlso' : 'purposeBest')
    const above = first.get(x.why)
    if (!above) {
      first.set(x.why, day)
      return [out]
    }
    const hours = isGood(day) && isGood(above) ? shortHours(day.hours, locale) : null
    const differs = {
      weekend: isWeekend(day.iso) === isWeekend(above.iso) ? undefined : isWeekend(day.iso),
      noMark: isGood(above) && !isGood(day),
      hours: hours && hours !== shortHours(above.hours, locale) ? hours : null,
    }
    const same = differs.weekend === undefined && !differs.noMark && !differs.hours
    const more = same ? x.more : undefined
    if (same && !more && !x.own) return []
    return [{ ...out, why: say.purposeAgain(x.again ?? x.why, { ...differs, more }, locale) }]
  })
  const not = ahead(m, p.not)[0]
  const later = next && ahead(next, found(next)?.days ?? [])[0]
  return {
    days,
    not: not ? date(not, 'purposeNot') : null,
    next: !best && later ? date(later, 'purposeBest') : null,
  }
}

/**
 * The grey words under a day's name, one after the other with a dot between them: the name of the day
 * ('Christmas Eve') and, on a good day, its best hours. In the window a day that is over starts with 'Past
 * day'; its hours are gone, because nobody can use them any more.
 */
export function dayNote(
  day: PlainDay,
  month: PlainMonth,
  locale: AppLocale,
  /** `hours: false`: the hours have a line of their own there. */
  where: { window: boolean; todayIso: string; hours?: boolean }
): string[] {
  const past = day.iso < where.todayIso
  const hours = past || !isGood(day) || where.hours === false ? null : shortHours(day.hours, locale)
  return [
    past && where.window && ui('pastDay', locale),
    holidayOf(month, day.d),
    hours && say.bestHours(hours, locale),
  ].filter((x): x is string => !!x)
}

/**
 * 머리 오른쪽 출생 줄 — 서버가 만든 model.who('Mar 14, 1992 · 8:30 AM · Austin, United States',
 * 예시는 앞에 'Sample · ')를 날짜 · 시각 · 곳으로 나눈다. 시각은 'H:MM' 이 든 조각(출생시각 미상이면
 * 없다). 곳은 맨 앞 도시만('Austin').
 */
export function whoParts(
  who: string,
  sample: boolean
): { date: string; time: string | null; city: string | null } {
  const parts = who.split(' · ').filter(Boolean)
  if (sample) parts.shift()
  const date = parts.shift() ?? ''
  const time = parts.find((p) => /\d{1,2}:\d{2}/.test(p)) ?? null
  const place = parts.find((p) => p !== time) ?? null
  return { date, time, city: place ? (place.split(', ')[0] ?? place) : null }
}
