/**
 * 크레딧 유효기간 SSOT (owner decision 23, O4) — 값과 날짜 계산 규칙을 고정한다.
 *
 * 만료 계산은 서버 로컬 달력 기준 `setMonth` 다(O4 이전 3개월 계산과 같은 방식). 테스트는 실행 TZ 에
 * 묶이지 않도록 로컬 생성자 `new Date(y, m, d, h)` 와 로컬 getter 로만 비교한다.
 */
import { describe, expect, it } from 'vitest'
import {
  BONUS_GRANT_VALIDITY_MONTHS,
  FREE_CREDIT_VALIDITY_DAYS,
  LEGACY_PURCHASED_CREDIT_VALIDITY_MONTHS,
  PURCHASED_CREDIT_VALIDITY_MONTHS,
  PURCHASED_CREDIT_VALIDITY_SINCE,
  addCalendarMonths,
  creditExpiresAt,
} from '@/lib/config/creditValidity'

/** 로컬 'YYYY-MM-DD HH:mm' — 비교용. */
function local(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

describe('credit validity constants', () => {
  it('purchased credits last 12 months, free credits 90 days, other grants keep 3 months', () => {
    expect(PURCHASED_CREDIT_VALIDITY_MONTHS).toBe(12)
    expect(FREE_CREDIT_VALIDITY_DAYS).toBe(90)
    expect(BONUS_GRANT_VALIDITY_MONTHS).toBe(3)
  })

  // 전환 문구(약관·환불 정책)용 — O4 이전 구매 팩은 3개월 만료를 그대로 갖는다(소급 없음).
  it('transition copy constants: legacy purchased validity 3 months, ISO switch-over date', () => {
    expect(LEGACY_PURCHASED_CREDIT_VALIDITY_MONTHS).toBe(3)
    expect(PURCHASED_CREDIT_VALIDITY_SINCE).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(Number.isNaN(Date.parse(PURCHASED_CREDIT_VALIDITY_SINCE))).toBe(false)
  })
})

describe('addCalendarMonths', () => {
  it('does not mutate its input', () => {
    const from = new Date(2027, 0, 31, 10, 30)
    const before = from.getTime()
    addCalendarMonths(from, 12)
    expect(from.getTime()).toBe(before)
  })

  it('keeps day and wall-clock time across a plain 12-month step', () => {
    expect(local(addCalendarMonths(new Date(2027, 2, 15, 9, 5), 12))).toBe('2028-03-15 09:05')
  })

  // 말일 경계 — JS Date 의 setMonth 규칙 그대로(새 날짜가 없으면 다음 달로 굴러감).
  it('2027-01-31 + 12 months = 2028-01-31 (same month next year always has the day)', () => {
    expect(local(addCalendarMonths(new Date(2027, 0, 31, 10, 0), 12))).toBe('2028-01-31 10:00')
  })

  it('2028-02-29 + 12 months rolls over to 2029-03-01 (no Feb 29 in 2029)', () => {
    expect(local(addCalendarMonths(new Date(2028, 1, 29, 10, 0), 12))).toBe('2029-03-01 10:00')
  })

  it('2027-12-31 + 12 months = 2028-12-31 (year boundary)', () => {
    expect(local(addCalendarMonths(new Date(2027, 11, 31, 23, 59), 12))).toBe('2028-12-31 23:59')
  })

  // 3개월 경로(추천·어드민 지급)는 O4 이전과 같은 넘침을 그대로 가진다 — 기록용.
  it('3-month grants keep the legacy month-end rollover (2027-11-30 + 3 = 2028-03-01)', () => {
    expect(local(addCalendarMonths(new Date(2027, 10, 30, 10, 0), 3))).toBe('2028-03-01 10:00')
  })
})

describe('creditExpiresAt', () => {
  const now = new Date(2027, 0, 31, 10, 0)

  it('purchase → now + 12 calendar months', () => {
    expect(local(creditExpiresAt('purchase', now))).toBe('2028-01-31 10:00')
    expect(creditExpiresAt('purchase', now).getTime()).toBe(
      addCalendarMonths(now, PURCHASED_CREDIT_VALIDITY_MONTHS).getTime()
    )
  })

  it('signup → now + exactly 90 × 24h (fixed days, not calendar months)', () => {
    expect(creditExpiresAt('signup', now).getTime() - now.getTime()).toBe(90 * 86_400_000)
  })

  it.each(['referral', 'promotion', 'gift'] as const)('%s → now + 3 calendar months', (source) => {
    expect(creditExpiresAt(source, now).getTime()).toBe(addCalendarMonths(now, 3).getTime())
    // 2027-01-31 + 3개월 = 4월 31일 없음 → 5월 1일 (O4 이전과 같은 계산).
    expect(local(creditExpiresAt(source, now))).toBe('2027-05-01 10:00')
  })
})
