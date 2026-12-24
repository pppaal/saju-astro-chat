// 도그마 표 교차 일치 + 골든 (관계표 외 나머지 두더지 방지용).
//
// 같은 진실이 여러 곳에 복제돼 드리프트하던 패턴을 잠근다:
//  - 천을귀인 표준값
//  - 별자리 지배행성(SIGN_RULERS) 표준값 (4곳 복제 → dignities SSOT 통합)

import { describe, it, expect } from 'vitest'
import { CHEONEUL_GWIIN_MAP } from '@/lib/saju/constants'
import { SIGN_RULERS_BY_SIGN } from '@/lib/astrology/foundation/dignities'

describe('천을귀인(天乙貴人) 표준값', () => {
  it('일간별 천을귀인 2지지 (set)', () => {
    const expected: Record<string, string[]> = {
      甲: ['丑', '未'],
      戊: ['丑', '未'],
      庚: ['丑', '未'],
      乙: ['子', '申'],
      己: ['子', '申'],
      丙: ['亥', '酉'],
      丁: ['亥', '酉'],
      壬: ['卯', '巳'],
      癸: ['卯', '巳'],
      辛: ['寅', '午'],
    }
    for (const [stem, branches] of Object.entries(expected)) {
      expect(new Set(CHEONEUL_GWIIN_MAP[stem])).toEqual(new Set(branches))
    }
  })
})

describe('별자리 지배행성(SIGN_RULERS) 표준값 — dignities SSOT', () => {
  it('헬레니즘 전통 12 지배행성', () => {
    const expected: Record<string, string> = {
      Aries: 'Mars',
      Taurus: 'Venus',
      Gemini: 'Mercury',
      Cancer: 'Moon',
      Leo: 'Sun',
      Virgo: 'Mercury',
      Libra: 'Venus',
      Scorpio: 'Mars',
      Sagittarius: 'Jupiter',
      Capricorn: 'Saturn',
      Aquarius: 'Saturn',
      Pisces: 'Jupiter',
    }
    expect(SIGN_RULERS_BY_SIGN).toEqual(expected)
  })
})
