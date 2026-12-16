/**
 * 쉬운 달력 화면 도우미 — 서버가 렌더한 PlainMonth 들을 날짜로 찾고, 오늘에 따라 달라지는
 * 말(시제 · '다음 좋은 날')만 붙인다. 순수 함수(오늘은 서버가 정한 todayIso 를 받는다).
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { DayKind, PlainDay, PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'
import { undateText } from '@/lib/calendar-engine/derivers/datedText'
import { addDays } from '@/lib/calendar-engine/plain/plainWords'
import styles from './FortuneCalendar.module.css'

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

/** 그날 뒤 7일(받아 둔 날만). */
export function nextDays(idx: DayIndex, fromIso: string, n = 7): PlainDay[] {
  const out: PlainDay[] = []
  for (let i = 1; i <= n; i++) {
    const d = idx.byIso.get(addDays(fromIso, i))
    if (!d) break
    out.push(d)
  }
  return out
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

const KIND_CLASS: Record<DayKind, string | undefined> = {
  best: styles.kBest,
  good: styles.kGood,
  mixed: styles.kMixed,
  ordinary: styles.kOrdinary,
  easy: styles.kEasy,
}
export const kindClass = (k: DayKind): string => KIND_CLASS[k] ?? ''

export function cx(...xs: Array<string | false | null | undefined>): string {
  return xs.filter(Boolean).join(' ')
}
