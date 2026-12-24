// src/lib/Saju/patternMatcher.ts
// 사주 패턴 매칭 엔진 (500% 급 모듈)

import { FiveElement, SajuPillars } from './types'
import {
  SIX_HARMONY,
  BRANCH_CLASH,
  STEM_COMBINE,
  THREE_HARMONY,
  toBidiRecord,
} from './relationTables'

// 관계 도그마는 relationTables.ts(SSOT)에서 파생. 로컬 복제 금지.
const PM_YUKHAP_MAP: Record<string, string> = toBidiRecord(SIX_HARMONY.map((h) => h.pair))
const PM_CHUNG_MAP: Record<string, string> = toBidiRecord(BRANCH_CLASH)
const PM_STEM_HAP: Record<string, string> = toBidiRecord(STEM_COMBINE.map((s) => s.pair))
// 삼합 그룹 — 표시 순서(화·금·수·목) 보존.
const PM_SAMHAP_GROUPS: string[][] = (['화', '금', '수', '목'] as const).map((el) => [
  ...THREE_HARMONY.find((x) => x.element === el)!.members,
])
import { getStemElement, getBranchElement, getStemYinYang } from './stemBranchUtils'

// ============================================================
// 타입 정의
// ============================================================

/** 패턴 카테고리 */
export type PatternCategory =
  | 'special_structure' // 특수 구조 (종격, 화격 등)
  | 'element_balance' // 오행 균형
  | 'interaction' // 합충형파해
  | 'sibsin' // 십성 패턴
  | 'celebrity' // 유명인 패턴
  | 'fortune' // 운세 패턴
  | 'compatibility' // 궁합 패턴

/** 패턴 매치 결과 */
export interface PatternMatch {
  patternId: string
  patternName: string
  category: PatternCategory
  matchScore: number // 0-100
  description: string
  interpretation: string
  keywords: string[]
  rarity: 'common' | 'uncommon' | 'rare' | 'very_rare' | 'legendary'
}

/** 패턴 정의 */
export interface PatternDefinition {
  id: string
  name: string
  category: PatternCategory
  description: string
  rarity: PatternMatch['rarity']
  matchFunction: (pillars: SajuPillars) => { matched: boolean; score: number; details?: string }
  interpretation: string
  keywords: string[]
}

// ============================================================
// 패턴 정의
// ============================================================

const PATTERN_DEFINITIONS: PatternDefinition[] = [
  // === 특수 구조 패턴 ===
  {
    id: 'pure_element',
    name: '일행득기격 (一行得氣格)',
    category: 'special_structure',
    description: '한 오행이 압도적으로 강한 구조',
    rarity: 'rare',
    matchFunction: (pillars) => {
      const counts = countElements(pillars)
      const max = Math.max(...Object.values(counts))
      const total = Object.values(counts).reduce((a, b) => a + b, 0)
      const ratio = max / total
      return {
        matched: ratio >= 0.6,
        score: Math.round(ratio * 100),
        details: `최대 오행 비율: ${(ratio * 100).toFixed(1)}%`,
      }
    },
    interpretation: '한 방향으로 집중된 에너지를 가져 해당 분야에서 특출한 능력을 발휘합니다.',
    keywords: ['집중', '전문성', '특화'],
  },
  {
    id: 'balanced_elements',
    name: '중화격 (中和格)',
    category: 'element_balance',
    description: '오행이 골고루 분포된 균형 구조',
    rarity: 'uncommon',
    matchFunction: (pillars) => {
      const counts = countElements(pillars)
      const values = Object.values(counts)
      const avg = values.reduce((a, b) => a + b, 0) / 5
      const variance = values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / 5
      const balanced = variance < 2
      return {
        matched: balanced,
        score: Math.round(100 - variance * 20),
        details: `분산: ${variance.toFixed(2)}`,
      }
    },
    interpretation: '균형 잡힌 오행으로 다방면에서 안정적으로 활동할 수 있습니다.',
    keywords: ['균형', '안정', '다재다능'],
  },
  {
    id: 'all_stems_different',
    name: '사주독립격',
    category: 'special_structure',
    description: '천간 4개가 모두 다른 구조',
    rarity: 'common',
    matchFunction: (pillars) => {
      const stems = [
        pillars.year.heavenlyStem.name,
        pillars.month.heavenlyStem.name,
        pillars.day.heavenlyStem.name,
        pillars.time.heavenlyStem.name,
      ]
      const unique = new Set(stems).size
      return { matched: unique === 4, score: unique * 25, details: `고유 천간 수: ${unique}` }
    },
    interpretation: '독립적이고 개성적인 성격으로, 자기만의 길을 개척합니다.',
    keywords: ['독립', '개성', '창의'],
  },
  // === 합 패턴 ===
  {
    id: 'double_yukhap',
    name: '쌍육합격',
    category: 'interaction',
    description: '지지에 육합이 2개 이상 있는 구조',
    rarity: 'rare',
    matchFunction: (pillars) => {
      const branches = [
        pillars.year.earthlyBranch.name,
        pillars.month.earthlyBranch.name,
        pillars.day.earthlyBranch.name,
        pillars.time.earthlyBranch.name,
      ]
      const YUKHAP_MAP = PM_YUKHAP_MAP
      let hapCount = 0
      for (let i = 0; i < branches.length; i++) {
        for (let j = i + 1; j < branches.length; j++) {
          if (YUKHAP_MAP[branches[i]] === branches[j]) {
            hapCount++
          }
        }
      }
      return { matched: hapCount >= 2, score: hapCount * 40, details: `육합 수: ${hapCount}` }
    },
    interpretation: '인복이 많고 대인관계가 원만합니다. 협력을 통해 성공합니다.',
    keywords: ['인복', '화합', '협력'],
  },
  {
    id: 'samhap_formation',
    name: '삼합격',
    category: 'interaction',
    description: '삼합이 완성된 구조',
    rarity: 'uncommon',
    matchFunction: (pillars) => {
      const branches = [
        pillars.year.earthlyBranch.name,
        pillars.month.earthlyBranch.name,
        pillars.day.earthlyBranch.name,
        pillars.time.earthlyBranch.name,
      ]
      const SAMHAP_GROUPS = PM_SAMHAP_GROUPS
      for (const group of SAMHAP_GROUPS) {
        const matches = group.filter((b) => branches.includes(b)).length
        if (matches === 3) {
          return { matched: true, score: 90, details: `${group.join('')} 삼합 완성` }
        }
      }
      return { matched: false, score: 0 }
    },
    interpretation: '강력한 합의 에너지로 큰 일을 이룰 수 있는 잠재력이 있습니다.',
    keywords: ['대성', '잠재력', '통합'],
  },
  // === 충 패턴 ===
  {
    id: 'double_chung',
    name: '쌍충격',
    category: 'interaction',
    description: '충이 2개 이상 있는 구조',
    rarity: 'uncommon',
    matchFunction: (pillars) => {
      const branches = [
        pillars.year.earthlyBranch.name,
        pillars.month.earthlyBranch.name,
        pillars.day.earthlyBranch.name,
        pillars.time.earthlyBranch.name,
      ]
      const CHUNG_MAP = PM_CHUNG_MAP
      let chungCount = 0
      for (let i = 0; i < branches.length; i++) {
        for (let j = i + 1; j < branches.length; j++) {
          if (CHUNG_MAP[branches[i]] === branches[j]) {
            chungCount++
          }
        }
      }
      return { matched: chungCount >= 2, score: chungCount * 35, details: `충 수: ${chungCount}` }
    },
    interpretation: '변화가 많은 인생으로 역동적인 삶을 살게 됩니다. 적응력이 필요합니다.',
    keywords: ['변화', '역동', '적응'],
  },
  // === 십성 패턴 ===
  {
    id: 'gwansal_heavy',
    name: '관살혼잡격',
    category: 'sibsin',
    description: '편관과 정관이 함께 있는 구조',
    rarity: 'uncommon',
    matchFunction: (pillars) => {
      const sibsinList = getAllSibsin(pillars)
      const hasGwan = sibsinList.includes('정관')
      const hasSal = sibsinList.includes('편관')
      return { matched: hasGwan && hasSal, score: 70, details: '정관과 편관 동시 존재' }
    },
    interpretation: '권력과 책임이 따르지만 복잡한 상황에 처할 수 있습니다.',
    keywords: ['권력', '책임', '복잡'],
  },
  {
    id: 'siksang_prominent',
    name: '식상격',
    category: 'sibsin',
    description: '식신이나 상관이 강한 구조',
    rarity: 'common',
    matchFunction: (pillars) => {
      const sibsinList = getAllSibsin(pillars)
      const count = sibsinList.filter((s) => s === '식신' || s === '상관').length
      return { matched: count >= 2, score: count * 30, details: `식상 수: ${count}` }
    },
    interpretation: '표현력이 뛰어나고 창의적입니다. 예술이나 기획 분야에 적합합니다.',
    keywords: ['창의', '표현', '예술'],
  },
  {
    id: 'insung_strong',
    name: '인수격',
    category: 'sibsin',
    description: '인성이 강한 구조',
    rarity: 'common',
    matchFunction: (pillars) => {
      const sibsinList = getAllSibsin(pillars)
      const count = sibsinList.filter((s) => s === '정인' || s === '편인').length
      return { matched: count >= 2, score: count * 30, details: `인성 수: ${count}` }
    },
    interpretation: '학문과 지식을 좋아하며 선생님, 연구자 등에 적합합니다.',
    keywords: ['학문', '지혜', '교육'],
  },
  {
    id: 'jaesung_strong',
    name: '재성격',
    category: 'sibsin',
    description: '재성이 강한 구조',
    rarity: 'common',
    matchFunction: (pillars) => {
      const sibsinList = getAllSibsin(pillars)
      const count = sibsinList.filter((s) => s === '정재' || s === '편재').length
      return { matched: count >= 2, score: count * 30, details: `재성 수: ${count}` }
    },
    interpretation: '재물 복이 있고 사업 수완이 좋습니다.',
    keywords: ['재물', '사업', '실용'],
  },
  // === 특수 조합 ===
  {
    id: 'day_time_harmony',
    name: '일시합격',
    category: 'special_structure',
    description: '일주와 시주가 천간합 또는 지지합을 이루는 구조',
    rarity: 'uncommon',
    matchFunction: (pillars) => {
      const dayStem = pillars.day.heavenlyStem.name
      const timeStem = pillars.time.heavenlyStem.name
      const dayBranch = pillars.day.earthlyBranch.name
      const timeBranch = pillars.time.earthlyBranch.name

      const STEM_HAP = PM_STEM_HAP
      const YUKHAP_MAP = PM_YUKHAP_MAP

      const stemHap = STEM_HAP[dayStem] === timeStem
      const branchHap = YUKHAP_MAP[dayBranch] === timeBranch

      if (stemHap && branchHap) {
        return { matched: true, score: 95, details: '천간합 + 지지합' }
      } else if (stemHap || branchHap) {
        return { matched: true, score: 70, details: stemHap ? '천간합' : '지지합' }
      }
      return { matched: false, score: 0 }
    },
    interpretation: '말년이 평안하고 자녀복이 있습니다. 내면의 조화가 좋습니다.',
    keywords: ['말년복', '자녀', '조화'],
  },
  {
    id: 'yang_dominant',
    name: '순양격',
    category: 'element_balance',
    description: '양의 기운이 압도적인 구조',
    rarity: 'rare',
    matchFunction: (pillars) => {
      const stems = [
        pillars.year.heavenlyStem.name,
        pillars.month.heavenlyStem.name,
        pillars.day.heavenlyStem.name,
        pillars.time.heavenlyStem.name,
      ]
      const yangCount = stems.filter((s) => getStemYinYang(s) === '양').length
      return { matched: yangCount >= 4, score: yangCount * 25, details: `양 천간 수: ${yangCount}` }
    },
    interpretation: '활동적이고 진취적입니다. 리더십이 강하고 추진력이 있습니다.',
    keywords: ['활동', '리더십', '추진력'],
  },
  {
    id: 'yin_dominant',
    name: '순음격',
    category: 'element_balance',
    description: '음의 기운이 압도적인 구조',
    rarity: 'rare',
    matchFunction: (pillars) => {
      const stems = [
        pillars.year.heavenlyStem.name,
        pillars.month.heavenlyStem.name,
        pillars.day.heavenlyStem.name,
        pillars.time.heavenlyStem.name,
      ]
      const yinCount = stems.filter((s) => getStemYinYang(s) === '음').length
      return { matched: yinCount >= 4, score: yinCount * 25, details: `음 천간 수: ${yinCount}` }
    },
    interpretation: '섬세하고 신중합니다. 내면의 힘이 강하고 지혜롭습니다.',
    keywords: ['섬세', '신중', '지혜'],
  },
]

// ============================================================
// 유틸리티 함수
// ============================================================

function countElements(pillars: SajuPillars): Record<FiveElement, number> {
  const counts: Record<FiveElement, number> = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 }
  const allPillars = [pillars.year, pillars.month, pillars.day, pillars.time]

  for (const pillar of allPillars) {
    counts[getStemElement(pillar.heavenlyStem.name)]++
    counts[getBranchElement(pillar.earthlyBranch.name)]++
  }

  return counts
}

function getAllSibsin(pillars: SajuPillars): string[] {
  const result: string[] = []
  const allPillars = [pillars.year, pillars.month, pillars.day, pillars.time]

  for (const pillar of allPillars) {
    if (pillar.heavenlyStem.sibsin) {
      result.push(pillar.heavenlyStem.sibsin as string)
    }
    if (pillar.earthlyBranch.sibsin) {
      result.push(pillar.earthlyBranch.sibsin as string)
    }
  }

  return result
}

// ============================================================
// 패턴 매칭 함수
// ============================================================

/**
 * 모든 패턴 매칭
 */
export function matchAllPatterns(pillars: SajuPillars): PatternMatch[] {
  const matches: PatternMatch[] = []

  for (const pattern of PATTERN_DEFINITIONS) {
    const result = pattern.matchFunction(pillars)
    if (result.matched) {
      matches.push({
        patternId: pattern.id,
        patternName: pattern.name,
        category: pattern.category,
        matchScore: result.score,
        description: pattern.description + (result.details ? ` (${result.details})` : ''),
        interpretation: pattern.interpretation,
        keywords: pattern.keywords,
        rarity: pattern.rarity,
      })
    }
  }

  // 점수 순 정렬
  return matches.sort((a, b) => b.matchScore - a.matchScore)
}
