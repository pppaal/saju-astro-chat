// tests/lib/saju/patternMatcher.test.ts
// 패턴 매칭 엔진 테스트

import { matchAllPatterns } from '@/lib/saju/patternMatcher'
import type { SajuPillars, PillarData } from '@/lib/saju/types'

// 테스트 헬퍼 함수
function createPillarData(stemName: string, branchName: string, sibsin?: string): PillarData {
  const stemElementMap: Record<string, '목' | '화' | '토' | '금' | '수'> = {
    甲: '목',
    乙: '목',
    丙: '화',
    丁: '화',
    戊: '토',
    己: '토',
    庚: '금',
    辛: '금',
    壬: '수',
    癸: '수',
  }
  const branchElementMap: Record<string, '목' | '화' | '토' | '금' | '수'> = {
    子: '수',
    丑: '토',
    寅: '목',
    卯: '목',
    辰: '토',
    巳: '화',
    午: '화',
    未: '토',
    申: '금',
    酉: '금',
    戌: '토',
    亥: '수',
  }
  const stemYinYangMap: Record<string, '양' | '음'> = {
    甲: '양',
    乙: '음',
    丙: '양',
    丁: '음',
    戊: '양',
    己: '음',
    庚: '양',
    辛: '음',
    壬: '양',
    癸: '음',
  }

  return {
    heavenlyStem: {
      name: stemName,
      element: stemElementMap[stemName] || '토',
      yin_yang: stemYinYangMap[stemName] || '양',
      sibsin: sibsin || '비견',
    },
    earthlyBranch: {
      name: branchName,
      element: branchElementMap[branchName] || '토',
      yin_yang: '양',
      sibsin: sibsin || '비견',
    },
    jijanggan: {},
  }
}

function createTestPillars(
  year: [string, string, string?],
  month: [string, string, string?],
  day: [string, string, string?],
  time: [string, string, string?]
): SajuPillars {
  return {
    year: createPillarData(year[0], year[1], year[2]),
    month: createPillarData(month[0], month[1], month[2]),
    day: createPillarData(day[0], day[1], day[2]),
    time: createPillarData(time[0], time[1], time[2]),
  }
}

describe('patternMatcher', () => {
  describe('matchAllPatterns', () => {
    it('should return array of matched patterns', () => {
      const pillars = createTestPillars(['甲', '子'], ['乙', '丑'], ['丙', '寅'], ['丁', '卯'])

      const matches = matchAllPatterns(pillars)

      expect(Array.isArray(matches)).toBe(true)
    })

    it('should return patterns sorted by score descending', () => {
      const pillars = createTestPillars(['甲', '子'], ['乙', '丑'], ['丙', '寅'], ['丁', '卯'])

      const matches = matchAllPatterns(pillars)

      for (let i = 0; i < matches.length - 1; i++) {
        expect(matches[i].matchScore).toBeGreaterThanOrEqual(matches[i + 1].matchScore)
      }
    })

    it('should return patterns with all required fields', () => {
      const pillars = createTestPillars(['甲', '子'], ['乙', '丑'], ['丙', '寅'], ['丁', '卯'])

      const matches = matchAllPatterns(pillars)

      for (const match of matches) {
        expect(match.patternId).toBeTruthy()
        expect(match.patternName).toBeTruthy()
        expect(match.category).toBeTruthy()
        expect(match.matchScore).toBeGreaterThanOrEqual(0)
        expect(match.description).toBeTruthy()
        expect(match.interpretation).toBeTruthy()
        expect(Array.isArray(match.keywords)).toBe(true)
        expect(['common', 'uncommon', 'rare', 'very_rare', 'legendary']).toContain(match.rarity)
      }
    })

    it('should detect all_stems_different pattern when stems are unique', () => {
      const pillars = createTestPillars(['甲', '子'], ['乙', '丑'], ['丙', '寅'], ['丁', '卯'])

      const matches = matchAllPatterns(pillars)

      expect(matches.some((m) => m.patternId === 'all_stems_different')).toBe(true)
    })

    it('should detect pure_element pattern when one element is dominant', () => {
      // 목이 매우 강한 사주
      const pillars = createTestPillars(['甲', '寅'], ['甲', '卯'], ['甲', '寅'], ['乙', '卯'])

      const matches = matchAllPatterns(pillars)

      expect(matches.some((m) => m.patternId === 'pure_element')).toBe(true)
    })

    it('should detect samhap_formation pattern', () => {
      // 寅午戌 삼합
      const pillars = createTestPillars(['甲', '寅'], ['丙', '午'], ['戊', '戌'], ['庚', '子'])

      const matches = matchAllPatterns(pillars)

      expect(matches.some((m) => m.patternId === 'samhap_formation')).toBe(true)
    })

    it('should detect yang_dominant pattern when all stems are yang', () => {
      const pillars = createTestPillars(['甲', '子'], ['丙', '寅'], ['戊', '辰'], ['庚', '午'])

      const matches = matchAllPatterns(pillars)

      expect(matches.some((m) => m.patternId === 'yang_dominant')).toBe(true)
    })

    it('should detect yin_dominant pattern when all stems are yin', () => {
      const pillars = createTestPillars(['乙', '丑'], ['丁', '卯'], ['己', '巳'], ['辛', '未'])

      const matches = matchAllPatterns(pillars)

      expect(matches.some((m) => m.patternId === 'yin_dominant')).toBe(true)
    })
  })
})
