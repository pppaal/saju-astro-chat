/**
 * 쉬운 달력 화면 도우미 — 서버가 렌더한 PlainMonth 들을 날짜로 찾고, 오늘에 따라 달라지는
 * 말(시제 · '다음 좋은 날')과 그려지는 표시(drawnState)만 붙인다. 순수 함수(오늘은 서버가 정한
 * todayIso 를 받는다). 판정은 하나도 하지 않는다 — 표시는 PlainDay.k 와 PlainMonth.best 에서만.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { DayKind, PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { undateText } from '@/lib/calendar-engine/derivers/datedText'
import {
  addDays,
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

/** 그날의 공휴일 이름(칸에는 쓰지 않는다 — 등급 줄 앞 · 읽기 이름에만). soft hyphen 은 뺀다. */
export function holidayOf(month: PlainMonth, d: number): string | null {
  const e = month.events.find((x) => x.d === d && x.kind === 'holiday')
  return e ? e.label.replace(/\u00AD/g, '') : null
}

/** 엔진 등급 문장의 머리('Graded on a curve: ' · '이달 다른 날과 비교한 등급이에요: ' …). */
const GRADE_HEAD = /^[^:]{0,60}:\s*/

/**
 * 등급 줄(G1 · S1) — 표시가 있는 날은 엔진 등급의 첫 문장에서 머리('Graded on a curve:')를 뺀 것
 * ('One of your better days in December.'), 표시 없는 날은 'Between your good and take-it-easy
 * days in December.'. mixed 는 엔진 판정의 꼬리를 'The day can swing.' 으로 붙인다(S1). 공휴일이면
 * 앞에 'Christmas. '. 새 판단이 아니다 — 엔진 문장 · 종류에서만.
 */
export function gradeLine(day: PlainDay, month: PlainMonth, locale: AppLocale): string {
  let base: string
  if (drawnState(day.k) === 'none') {
    base = say.gradeBetween(month.name, locale)
  } else {
    const raw = (day.why.grade[0] ?? '').replace(GRADE_HEAD, '')
    const first = raw.split(/(?<=[.!?])\s/)[0] ?? ''
    base = first ? first.charAt(0).toUpperCase() + first.slice(1) : ''
  }
  if (day.k === 'mixed') base = `${base} ${ui('canSwing', locale)}`
  const hol = holidayOf(month, day.d)
  return hol ? `${hol}. ${base}` : base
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
