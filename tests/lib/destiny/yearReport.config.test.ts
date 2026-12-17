/**
 * 신년 리포트 설정 — 판매 플래그는 기본 켜짐('off' 킬 스위치), 가격은 CREDIT_COSTS 한 줄에서만 온다.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  isYearReportEnabled,
  YEAR_REPORT_LENGTH,
  YEAR_REPORT_PRICE_CREDITS,
  YEAR_REPORT_TARGET_YEAR,
  yearReportLengthLabel,
} from '@/lib/destiny/yearReport/config'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { buildYearReportSystemPrompt } from '@/lib/prompts/yearReportPrompt'

describe('year report config', () => {
  it('is on by default; only off / 0 / false close sales (kill switch)', () => {
    expect(isYearReportEnabled({})).toBe(true)
    for (const v of ['', 'on', ' ON ', '1', 'yes', 'true', 'TRUE', 'offf']) {
      expect(isYearReportEnabled({ YEAR_REPORT_2027: v }), v).toBe(true)
    }
    for (const v of ['off', 'OFF', ' off ', '0', 'false', 'False']) {
      expect(isYearReportEnabled({ YEAR_REPORT_2027: v }), v).toBe(false)
    }
    // 예전 이름은 아무것도 바꾸지 않는다.
    expect(isYearReportEnabled({ YEAR_REPORT_ENABLED: 'false' })).toBe(true)
  })

  it('reads the price from the credit-cost SSOT (owner approved at 25)', () => {
    expect(YEAR_REPORT_PRICE_CREDITS).toBe(CREDIT_COSTS.yearReport)
    expect(CREDIT_COSTS.yearReport).toBe(25)
    expect(Number.isInteger(YEAR_REPORT_PRICE_CREDITS)).toBe(true)
    expect(YEAR_REPORT_PRICE_CREDITS).toBeGreaterThan(0)
  })

  it('targets the 2027 saju year', () => {
    expect(YEAR_REPORT_TARGET_YEAR).toBe(2027)
  })

  it('one length target feeds the prompt and the purchase copy (no drifting numbers)', () => {
    expect(YEAR_REPORT_LENGTH.en).toMatchObject({ max: 400, unit: 'words' })
    expect(YEAR_REPORT_LENGTH.ko).toMatchObject({ max: 1100, unit: 'chars' })
    expect(yearReportLengthLabel('en')).toBe('400')
    expect(yearReportLengthLabel('ko')).toBe('1,100')
    expect(buildYearReportSystemPrompt('en')).toContain(
      `about ${yearReportLengthLabel('en')} words`
    )
    expect(buildYearReportSystemPrompt('ko')).toContain(`약 ${yearReportLengthLabel('ko')}자`)
    const cta = readFileSync(join(process.cwd(), 'src/app/2027/UnlockYearReport.tsx'), 'utf-8')
    expect(cta).not.toMatch(/2,500|1,300|1,600/)
  })

  it('the paid route ships the Swiss Ephemeris addon and ephe files (output tracing)', async () => {
    // 키는 '/app' 없이 — '/app/api/year-report' 는 Turbopack 빌드에서 어떤 라우트에도 안 맞아
    // swisseph.node 가 빠졌다(2026-12 장애). 전 라우트 커버리지는 tests/config/engineTraceIncludes.
    const { default: cfg } = await import('../../../next.config')
    const includes = (cfg as { outputFileTracingIncludes?: Record<string, string[]> })
      .outputFileTracingIncludes
    const files = includes?.['/year-report'] ?? []
    expect(files.join(' ')).toContain('swisseph/build/Release')
    expect(files.join(' ')).toContain('public/ephe')
  })
})
