// tests/lib/saju/hyeongchung.test.ts
//
// analyzeHyeongchung — 지지 육합 작용 분석을 커버(결정적).

import { describe, it, expect } from 'vitest'
import { analyzeHyeongchung } from '@/lib/saju/hyeongchung'

const pillars = (year: string, month: string, day: string, hour?: string) => ({
  year: { stem: '甲', branch: year },
  month: { stem: '丙', branch: month },
  day: { stem: '戊', branch: day },
  ...(hour ? { hour: { stem: '庚', branch: hour } } : {}),
})

describe('analyzeHyeongchung', () => {
  it('분석 결과는 interactions·summary·warnings 형태', () => {
    const r = analyzeHyeongchung(pillars('子', '丑', '午', '未') as never) // 子丑·午未 육합
    expect(Array.isArray(r.interactions)).toBe(true)
    expect(r.summary).toHaveProperty('netEffect')
    expect(Array.isArray(r.warnings)).toBe(true)
  })

  it('hour 없이도 동작(3주)', () => {
    const r = analyzeHyeongchung(pillars('寅', '卯', '辰') as never)
    expect(r.summary).toHaveProperty('totalPositive')
  })
})
