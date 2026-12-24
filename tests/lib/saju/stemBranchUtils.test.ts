import {
  normalizeStem,
  normalizeBranch,
  getStemInfo,
  getBranchInfo,
  getStemElement,
  getBranchElement,
  getStemYinYang,
} from '@/lib/saju/stemBranchUtils'

describe('stemBranchUtils', () => {
  describe('normalizeStem', () => {
    it('converts Korean stem names to Chinese characters', () => {
      expect(normalizeStem('갑')).toBe('甲')
      expect(normalizeStem('을')).toBe('乙')
      expect(normalizeStem('병')).toBe('丙')
      expect(normalizeStem('정')).toBe('丁')
      expect(normalizeStem('무')).toBe('戊')
      expect(normalizeStem('기')).toBe('己')
      expect(normalizeStem('경')).toBe('庚')
      expect(normalizeStem('신')).toBe('辛')
      expect(normalizeStem('임')).toBe('壬')
      expect(normalizeStem('계')).toBe('癸')
    })

    it('returns Chinese characters as-is', () => {
      expect(normalizeStem('甲')).toBe('甲')
      expect(normalizeStem('乙')).toBe('乙')
    })

    it('handles empty and null values', () => {
      expect(normalizeStem('')).toBe('')
      // @ts-expect-error testing null handling
      expect(normalizeStem(null)).toBe('')
      // @ts-expect-error testing undefined handling
      expect(normalizeStem(undefined)).toBe('')
    })

    it('trims whitespace', () => {
      expect(normalizeStem(' 갑 ')).toBe('甲')
      expect(normalizeStem('  甲  ')).toBe('甲')
    })
  })

  describe('normalizeBranch', () => {
    it('converts Korean branch names to Chinese characters', () => {
      expect(normalizeBranch('자')).toBe('子')
      expect(normalizeBranch('축')).toBe('丑')
      expect(normalizeBranch('인')).toBe('寅')
      expect(normalizeBranch('묘')).toBe('卯')
      expect(normalizeBranch('진')).toBe('辰')
      expect(normalizeBranch('사')).toBe('巳')
      expect(normalizeBranch('오')).toBe('午')
      expect(normalizeBranch('미')).toBe('未')
      expect(normalizeBranch('신')).toBe('申')
      expect(normalizeBranch('유')).toBe('酉')
      expect(normalizeBranch('술')).toBe('戌')
      expect(normalizeBranch('해')).toBe('亥')
    })

    it('returns Chinese characters as-is', () => {
      expect(normalizeBranch('子')).toBe('子')
      expect(normalizeBranch('丑')).toBe('丑')
    })
  })

  describe('getStemInfo', () => {
    it('returns stem info for valid stems', () => {
      const info = getStemInfo('甲')
      expect(info).toBeDefined()
      expect(info?.name).toBe('甲')
      expect(info?.element).toBe('목')
      expect(info?.yin_yang).toBe('양')
    })

    it('accepts Korean stem names', () => {
      const info = getStemInfo('갑')
      expect(info).toBeDefined()
      expect(info?.name).toBe('甲')
    })

    it('returns undefined for invalid stems', () => {
      expect(getStemInfo('invalid')).toBeUndefined()
      expect(getStemInfo('X')).toBeUndefined()
    })
  })

  describe('getBranchInfo', () => {
    it('returns branch info for valid branches', () => {
      const info = getBranchInfo('子')
      expect(info).toBeDefined()
      expect(info?.name).toBe('子')
    })

    it('accepts Korean branch names', () => {
      const info = getBranchInfo('자')
      expect(info).toBeDefined()
      expect(info?.name).toBe('子')
    })

    it('returns undefined for invalid branches', () => {
      expect(getBranchInfo('invalid')).toBeUndefined()
    })
  })

  describe('getStemElement', () => {
    it('returns correct element for each stem', () => {
      expect(getStemElement('甲')).toBe('목')
      expect(getStemElement('乙')).toBe('목')
      expect(getStemElement('丙')).toBe('화')
      expect(getStemElement('丁')).toBe('화')
      expect(getStemElement('戊')).toBe('토')
      expect(getStemElement('己')).toBe('토')
      expect(getStemElement('庚')).toBe('금')
      expect(getStemElement('辛')).toBe('금')
      expect(getStemElement('壬')).toBe('수')
      expect(getStemElement('癸')).toBe('수')
    })

    it('accepts Korean stem names', () => {
      expect(getStemElement('갑')).toBe('목')
      expect(getStemElement('병')).toBe('화')
    })

    it("returns default '토' for invalid stems", () => {
      expect(getStemElement('invalid')).toBe('토')
    })
  })

  describe('getBranchElement', () => {
    it('returns correct element for branches', () => {
      expect(getBranchElement('寅')).toBe('목')
      expect(getBranchElement('卯')).toBe('목')
      expect(getBranchElement('巳')).toBe('화')
      expect(getBranchElement('午')).toBe('화')
      expect(getBranchElement('申')).toBe('금')
      expect(getBranchElement('酉')).toBe('금')
      expect(getBranchElement('子')).toBe('수')
      expect(getBranchElement('亥')).toBe('수')
    })

    it('accepts Korean branch names', () => {
      expect(getBranchElement('인')).toBe('목')
      expect(getBranchElement('사')).toBe('화')
    })

    it("returns default '토' for invalid branches", () => {
      expect(getBranchElement('invalid')).toBe('토')
    })
  })

  describe('getStemYinYang', () => {
    it("returns '양' for yang stems (甲丙戊庚壬)", () => {
      expect(getStemYinYang('甲')).toBe('양')
      expect(getStemYinYang('丙')).toBe('양')
      expect(getStemYinYang('戊')).toBe('양')
      expect(getStemYinYang('庚')).toBe('양')
      expect(getStemYinYang('壬')).toBe('양')
    })

    it("returns '음' for yin stems (乙丁己辛癸)", () => {
      expect(getStemYinYang('乙')).toBe('음')
      expect(getStemYinYang('丁')).toBe('음')
      expect(getStemYinYang('己')).toBe('음')
      expect(getStemYinYang('辛')).toBe('음')
      expect(getStemYinYang('癸')).toBe('음')
    })

    it("returns default '양' for invalid stems", () => {
      expect(getStemYinYang('invalid')).toBe('양')
    })
  })
})
