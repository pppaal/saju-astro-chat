/**
 * Mega comprehensive tests for stemBranchUtils.ts
 * Testing all stem-branch utility functions with all combinations
 */
import { describe, it, expect } from 'vitest'
import {
  normalizeStem,
  normalizeBranch,
  getStemInfo,
  getBranchInfo,
  getStemElement,
  getBranchElement,
  getStemYinYang,
} from '@/lib/saju/stemBranchUtils'

describe('stemBranchUtils - comprehensive tests', () => {
  const koreanStems = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계']
  const chineseStems = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']
  const koreanBranches = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해']
  const chineseBranches = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']
  const allElements = ['목', '화', '토', '금', '수']
  const yinYangValues = ['음', '양']

  describe('normalizeStem - Korean to Chinese', () => {
    koreanStems.forEach((korean, idx) => {
      it(`should normalize ${korean} to ${chineseStems[idx]}`, () => {
        expect(normalizeStem(korean)).toBe(chineseStems[idx])
      })
    })
  })

  describe('normalizeStem - Chinese unchanged', () => {
    chineseStems.forEach((chinese) => {
      it(`should keep ${chinese} unchanged`, () => {
        expect(normalizeStem(chinese)).toBe(chinese)
      })
    })
  })

  describe('normalizeStem - edge cases', () => {
    it('should handle empty string', () => {
      expect(normalizeStem('')).toBe('')
    })

    it('should handle whitespace', () => {
      expect(normalizeStem('  갑  ')).toBe('甲')
    })

    it('should handle invalid stem', () => {
      expect(normalizeStem('invalid')).toBe('invalid')
    })

    it('should handle null', () => {
      expect(normalizeStem(null as any)).toBe('')
    })

    it('should handle undefined', () => {
      expect(normalizeStem(undefined as any)).toBe('')
    })
  })

  describe('normalizeBranch - Korean to Chinese', () => {
    koreanBranches.forEach((korean, idx) => {
      it(`should normalize ${korean} to ${chineseBranches[idx]}`, () => {
        expect(normalizeBranch(korean)).toBe(chineseBranches[idx])
      })
    })
  })

  describe('normalizeBranch - Chinese unchanged', () => {
    chineseBranches.forEach((chinese) => {
      it(`should keep ${chinese} unchanged`, () => {
        expect(normalizeBranch(chinese)).toBe(chinese)
      })
    })
  })

  describe('normalizeBranch - edge cases', () => {
    it('should handle empty string', () => {
      expect(normalizeBranch('')).toBe('')
    })

    it('should handle whitespace', () => {
      expect(normalizeBranch('  자  ')).toBe('子')
    })

    it('should handle invalid branch', () => {
      expect(normalizeBranch('invalid')).toBe('invalid')
    })

    it('should handle null', () => {
      expect(normalizeBranch(null as any)).toBe('')
    })

    it('should handle undefined', () => {
      expect(normalizeBranch(undefined as any)).toBe('')
    })
  })

  describe('getStemInfo - Korean stems', () => {
    koreanStems.forEach((stem) => {
      it(`should return info for Korean stem ${stem}`, () => {
        const info = getStemInfo(stem)
        expect(info).toBeDefined()
        expect(info?.name).toBeDefined()
      })
    })
  })

  describe('getStemInfo - Chinese stems', () => {
    chineseStems.forEach((stem) => {
      it(`should return info for Chinese stem ${stem}`, () => {
        const info = getStemInfo(stem)
        expect(info).toBeDefined()
        expect(info?.name).toBe(stem)
      })
    })
  })

  describe('getStemInfo - invalid stems', () => {
    it('should return undefined for invalid stem', () => {
      expect(getStemInfo('invalid')).toBeUndefined()
    })

    it('should return undefined for empty string', () => {
      expect(getStemInfo('')).toBeUndefined()
    })
  })

  describe('getBranchInfo - Korean branches', () => {
    koreanBranches.forEach((branch) => {
      it(`should return info for Korean branch ${branch}`, () => {
        const info = getBranchInfo(branch)
        expect(info).toBeDefined()
        expect(info?.name).toBeDefined()
      })
    })
  })

  describe('getBranchInfo - Chinese branches', () => {
    chineseBranches.forEach((branch) => {
      it(`should return info for Chinese branch ${branch}`, () => {
        const info = getBranchInfo(branch)
        expect(info).toBeDefined()
        expect(info?.name).toBe(branch)
      })
    })
  })

  describe('getBranchInfo - invalid branches', () => {
    it('should return undefined for invalid branch', () => {
      expect(getBranchInfo('invalid')).toBeUndefined()
    })

    it('should return undefined for empty string', () => {
      expect(getBranchInfo('')).toBeUndefined()
    })
  })

  describe('getStemElement - all stems', () => {
    ;[...koreanStems, ...chineseStems].forEach((stem) => {
      it(`should return element for ${stem}`, () => {
        const element = getStemElement(stem)
        expect(allElements).toContain(element)
      })
    })
  })

  describe('getStemElement - invalid stems', () => {
    it('should return default 토 for invalid stem', () => {
      expect(getStemElement('invalid')).toBe('토')
    })

    it('should return default 토 for empty string', () => {
      expect(getStemElement('')).toBe('토')
    })
  })

  describe('getBranchElement - all branches', () => {
    ;[...koreanBranches, ...chineseBranches].forEach((branch) => {
      it(`should return element for ${branch}`, () => {
        const element = getBranchElement(branch)
        expect(allElements).toContain(element)
      })
    })
  })

  describe('getBranchElement - invalid branches', () => {
    it('should return default 토 for invalid branch', () => {
      expect(getBranchElement('invalid')).toBe('토')
    })

    it('should return default 토 for empty string', () => {
      expect(getBranchElement('')).toBe('토')
    })
  })

  describe('getStemYinYang - all stems', () => {
    ;[...koreanStems, ...chineseStems].forEach((stem) => {
      it(`should return yin/yang for ${stem}`, () => {
        const yinyang = getStemYinYang(stem)
        expect(yinYangValues).toContain(yinyang)
      })
    })
  })

  describe('getStemYinYang - invalid stems', () => {
    it('should return default 양 for invalid stem', () => {
      expect(getStemYinYang('invalid')).toBe('양')
    })

    it('should return default 양 for empty string', () => {
      expect(getStemYinYang('')).toBe('양')
    })
  })

  describe('Element consistency', () => {
    koreanStems.forEach((korean, idx) => {
      const chinese = chineseStems[idx]
      it(`should have same element for ${korean} and ${chinese}`, () => {
        expect(getStemElement(korean)).toBe(getStemElement(chinese))
      })
    })

    koreanBranches.forEach((korean, idx) => {
      const chinese = chineseBranches[idx]
      it(`should have same element for ${korean} and ${chinese}`, () => {
        expect(getBranchElement(korean)).toBe(getBranchElement(chinese))
      })
    })
  })

  describe('YinYang consistency', () => {
    koreanStems.forEach((korean, idx) => {
      const chinese = chineseStems[idx]
      it(`should have same yin/yang for ${korean} and ${chinese}`, () => {
        expect(getStemYinYang(korean)).toBe(getStemYinYang(chinese))
      })
    })
  })

  describe('Whitespace handling', () => {
    it('should trim leading whitespace in stems', () => {
      expect(normalizeStem('  갑')).toBe('甲')
    })

    it('should trim trailing whitespace in stems', () => {
      expect(normalizeStem('갑  ')).toBe('甲')
    })

    it('should trim both sides whitespace in stems', () => {
      expect(normalizeStem('  갑  ')).toBe('甲')
    })

    it('should trim leading whitespace in branches', () => {
      expect(normalizeBranch('  자')).toBe('子')
    })

    it('should trim trailing whitespace in branches', () => {
      expect(normalizeBranch('자  ')).toBe('子')
    })

    it('should trim both sides whitespace in branches', () => {
      expect(normalizeBranch('  자  ')).toBe('子')
    })
  })

  describe('Info object structure', () => {
    chineseStems.forEach((stem) => {
      it(`should have complete info for stem ${stem}`, () => {
        const info = getStemInfo(stem)
        expect(info).toBeDefined()
        expect(info?.name).toBeDefined()
        expect(info?.element).toBeDefined()
        expect(info?.yin_yang).toBeDefined()
      })
    })

    chineseBranches.forEach((branch) => {
      it(`should have complete info for branch ${branch}`, () => {
        const info = getBranchInfo(branch)
        expect(info).toBeDefined()
        expect(info?.name).toBeDefined()
        expect(info?.element).toBeDefined()
        expect(info?.yin_yang).toBeDefined()
      })
    })
  })
})
