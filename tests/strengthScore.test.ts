/**
 * Saju StrengthScore 테스트
 * - 오행 점수 계산
 * - 신강/신약 점수 계산
 * - 격국 점수 계산
 * - 용신 적합도 계산
 * - 종합 점수 계산
 */

import { calculateStrengthScore } from '@/lib/saju/strengthScore'
import type { SajuPillars } from '@/lib/saju/types'

// 테스트용 헬퍼 - SajuPillars 생성
function createTestPillars(
  year: [string, string],
  month: [string, string],
  day: [string, string],
  time: [string, string]
): SajuPillars {
  return {
    year: {
      heavenlyStem: { name: year[0] },
      earthlyBranch: { name: year[1] },
    },
    month: {
      heavenlyStem: { name: month[0] },
      earthlyBranch: { name: month[1] },
    },
    day: {
      heavenlyStem: { name: day[0] },
      earthlyBranch: { name: day[1] },
    },
    time: {
      heavenlyStem: { name: time[0] },
      earthlyBranch: { name: time[1] },
    },
  } as SajuPillars
}

describe('calculateStrengthScore', () => {
  it('returns valid strength score structure', () => {
    const pillars = createTestPillars(['甲', '子'], ['乙', '丑'], ['丙', '寅'], ['丁', '卯'])

    const strength = calculateStrengthScore(pillars)

    expect(strength.total).toBeGreaterThanOrEqual(0)
    expect(strength.total).toBeLessThanOrEqual(100)
    expect(['극신강', '신강', '중화', '신약', '극신약']).toContain(strength.level)
    expect(strength.supportScore).toBeGreaterThanOrEqual(0)
    expect(strength.resistScore).toBeGreaterThanOrEqual(0)
    expect(strength.items).toBeInstanceOf(Array)
  })

  it('identifies 극신강/신강 level for very strong day master', () => {
    // 丙 일간 + 巳午 화월 + 목 지원
    const pillars = createTestPillars(
      ['甲', '寅'], // 목 인성
      ['丙', '午'], // 화월 득령
      ['丙', '巳'], // 일주
      ['甲', '寅'] // 목 인성
    )

    const strength = calculateStrengthScore(pillars)

    // Should be strong or very strong
    expect(['극신강', '신강']).toContain(strength.level)
  })

  it('identifies 신약 or 극신약 level for weak day master', () => {
    // 甲 일간 in 금월 with 금 overwhelming
    const pillars = createTestPillars(
      ['庚', '申'], // 금금
      ['辛', '酉'], // 금금
      ['甲', '戌'], // 목토
      ['庚', '申'] // 금금
    )

    const strength = calculateStrengthScore(pillars)

    // Should be weak due to 극받는관계
    expect(['신약', '극신약']).toContain(strength.level)
  })

  it('calculates balance correctly', () => {
    const pillars = createTestPillars(['甲', '子'], ['乙', '丑'], ['丙', '寅'], ['丁', '卯'])

    const strength = calculateStrengthScore(pillars)

    expect(strength.balance).toBe(strength.supportScore - strength.resistScore)
  })

  it('includes 득령 item in calculation', () => {
    const pillars = createTestPillars(
      ['甲', '子'],
      ['乙', '寅'], // 목월
      ['甲', '辰'], // 甲 일간
      ['丁', '卯']
    )

    const strength = calculateStrengthScore(pillars)
    const deukryeongItem = strength.items.find((i) => i.category === '득령')

    expect(deukryeongItem).toBeDefined()
    expect(deukryeongItem!.score).toBeGreaterThanOrEqual(0)
  })

  it('includes 통근 item in calculation', () => {
    const pillars = createTestPillars(['甲', '寅'], ['乙', '卯'], ['甲', '辰'], ['丁', '巳'])

    const strength = calculateStrengthScore(pillars)
    const tonggeunItem = strength.items.find((i) => i.category === '통근')

    expect(tonggeunItem).toBeDefined()
  })

  it('respects custom monthBranch parameter', () => {
    const pillars = createTestPillars(['甲', '子'], ['乙', '丑'], ['甲', '辰'], ['丁', '卯'])

    const strengthWithDefault = calculateStrengthScore(pillars)
    const strengthWithCustom = calculateStrengthScore(pillars, '寅')

    // Different month branch should potentially give different scores
    expect(strengthWithDefault.items[0].name).not.toBe(strengthWithCustom.items[0].name)
  })

  it('total is clamped between 0 and 100', () => {
    // Even extreme cases should be within bounds
    const strongPillars = createTestPillars(['甲', '寅'], ['甲', '寅'], ['甲', '寅'], ['甲', '寅'])

    const weakPillars = createTestPillars(['庚', '申'], ['庚', '申'], ['甲', '酉'], ['庚', '申'])

    const strongScore = calculateStrengthScore(strongPillars)
    const weakScore = calculateStrengthScore(weakPillars)

    expect(strongScore.total).toBeLessThanOrEqual(100)
    expect(weakScore.total).toBeGreaterThanOrEqual(0)
  })
})

describe('Strength level determination', () => {
  it('maps total score to correct level', () => {
    // Level thresholds — CONVENTIONS §10 5단계 (strengthBandOf):
    // >= 80: 극신강 · >= 60: 신강 · >= 40: 중화 · > 20: 신약 · <= 20: 극신약

    const pillars = createTestPillars(['甲', '子'], ['乙', '丑'], ['丙', '寅'], ['丁', '卯'])

    const strength = calculateStrengthScore(pillars)
    const total = strength.total
    const level = strength.level

    if (total >= 80) expect(level).toBe('극신강')
    else if (total >= 60) expect(level).toBe('신강')
    else if (total >= 40) expect(level).toBe('중화')
    else if (total > 20) expect(level).toBe('신약')
    else expect(level).toBe('극신약')
  })
})
