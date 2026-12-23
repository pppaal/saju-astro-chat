/**
 * 오늘 만 18세가 안 된 사람인가 — 두 사람 풀이를 친구 · 가족용으로 바꾸는 판단은 모두 여기서 한다.
 *
 * 생일을 모르거나 달력에 없는 날짜면 나이도 모른다(null). 모르는 나이를 어리다고 하지 않는다.
 * 오늘이 며칠인지는 시간대마다 다르다 — 보는 사람의 시간대를 알면 넘긴다.
 *
 * 달력(calendar-engine/minorSafe, 19세 미만)과 통합 리포트(14세 미만)의 기준은 따로 있다.
 */
import { currentManAge } from '@/lib/datetime/currentAge'
import { normalizeTimeZone } from '@/lib/datetime/timezone'

export const ADULT_AGE = 18

type BirthDate = string | null | undefined

interface TodayOptions {
  now?: Date
  /** 보는 사람의 시간대(IANA). 없거나 쓸 수 없는 값이면 UTC. */
  timeZone?: string | null
}

/** 만 나이. 아직 태어나지 않았으면 0, 날짜를 모르면 null. */
export function ageToday(birthDate: BirthDate, opts: TodayOptions = {}): number | null {
  const [, y, m, d] = (birthDate ?? '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T|$)/)?.map(Number) ?? []
  const date = new Date(Date.UTC(y, m - 1, d))
  if (!y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return currentManAge({
    birthYear: y,
    birthMonth: m,
    birthDate: d,
    birthTimeZone: normalizeTimeZone(opts.timeZone, 'UTC'),
    now: opts.now,
  })
}

export function isUnder18(birthDate: BirthDate, opts?: TodayOptions): boolean {
  const age = ageToday(birthDate, opts)
  return age !== null && age < ADULT_AGE
}

/** 두 사람 가운데 한 명이라도 만 18세가 안 됐는가. */
export function anyUnder18(birthDates: readonly BirthDate[], opts?: TodayOptions): boolean {
  return birthDates.some((birthDate) => isUnder18(birthDate, opts))
}
