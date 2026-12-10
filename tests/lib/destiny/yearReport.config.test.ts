/**
 * 신년 리포트 설정 — 기능 플래그는 기본 꺼짐, 가격은 CREDIT_COSTS 한 줄에서만 온다.
 */
import { describe, it, expect } from 'vitest'
import {
  isYearReportEnabled,
  YEAR_REPORT_PRICE_CREDITS,
  YEAR_REPORT_TARGET_YEAR,
} from '@/lib/destiny/yearReport/config'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'

describe('year report config', () => {
  it('is off unless YEAR_REPORT_2027 is "on"', () => {
    expect(isYearReportEnabled({})).toBe(false)
    for (const v of ['', 'off', 'false', '1', 'yes', 'true', 'TRUE', 'onn']) {
      expect(isYearReportEnabled({ YEAR_REPORT_2027: v }), v).toBe(false)
    }
    // 예전 이름은 더 이상 켜지 않는다.
    expect(isYearReportEnabled({ YEAR_REPORT_ENABLED: 'true' })).toBe(false)
    expect(isYearReportEnabled({ YEAR_REPORT_2027: 'on' })).toBe(true)
    expect(isYearReportEnabled({ YEAR_REPORT_2027: ' ON ' })).toBe(true)
  })

  it('reads the price from the credit-cost SSOT (recommended, not yet approved)', () => {
    expect(YEAR_REPORT_PRICE_CREDITS).toBe(CREDIT_COSTS.yearReport)
    expect(CREDIT_COSTS.yearReport).toBe(25)
    expect(Number.isInteger(YEAR_REPORT_PRICE_CREDITS)).toBe(true)
    expect(YEAR_REPORT_PRICE_CREDITS).toBeGreaterThan(0)
  })

  it('targets the 2027 saju year', () => {
    expect(YEAR_REPORT_TARGET_YEAR).toBe(2027)
  })
})
