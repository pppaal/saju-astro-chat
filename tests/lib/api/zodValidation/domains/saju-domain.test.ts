/**
 * Saju Domain Schema Tests
 * Comprehensive testing for domains/saju-domain.ts validation schemas
 */
import { describe, it, expect } from 'vitest'
import {
  fiveElementSchema,
  yinYangSchema,
  sibsinKindSchema,
  stemBranchInfoSchema,
  ganjiSchema,
  pillarGanjiDataSchema,
  jijangganDataSchema,
  pillarDataSchema,
  fiveElementsDistributionSchema,
  sajuChatContextSchema,
} from '@/lib/api/zodValidation/domains/saju-domain'

describe('Core Enum Schema Tests', () => {
  describe('fiveElementSchema', () => {
    it('should accept all Korean five elements', () => {
      const elements = ['목', '화', '토', '금', '수']
      elements.forEach((element) => {
        expect(fiveElementSchema.safeParse(element).success).toBe(true)
      })
    })

    it('should reject invalid elements', () => {
      expect(fiveElementSchema.safeParse('wood').success).toBe(false)
      expect(fiveElementSchema.safeParse('fire').success).toBe(false)
    })
  })

  describe('yinYangSchema', () => {
    it('should accept yin and yang', () => {
      expect(yinYangSchema.safeParse('양').success).toBe(true)
      expect(yinYangSchema.safeParse('음').success).toBe(true)
    })

    it('should reject invalid values', () => {
      expect(yinYangSchema.safeParse('yin').success).toBe(false)
    })
  })

  describe('sibsinKindSchema', () => {
    it('should accept all sibsin types', () => {
      const sibsins = [
        '비견',
        '겁재',
        '식신',
        '상관',
        '편재',
        '정재',
        '편관',
        '정관',
        '편인',
        '정인',
      ]
      sibsins.forEach((sibsin) => {
        expect(sibsinKindSchema.safeParse(sibsin).success).toBe(true)
      })
    })
  })
})

describe('Core Data Structure Tests', () => {
  describe('stemBranchInfoSchema', () => {
    it('should accept valid stem branch info', () => {
      expect(
        stemBranchInfoSchema.safeParse({
          name: '갑',
          element: '목',
          yin_yang: '양',
        }).success
      ).toBe(true)
    })

    it('should accept with optional yinYang', () => {
      expect(
        stemBranchInfoSchema.safeParse({
          name: '을',
          element: '목',
          yin_yang: '음',
          yinYang: '음',
        }).success
      ).toBe(true)
    })
  })

  describe('ganjiSchema', () => {
    it('should accept valid ganji', () => {
      expect(
        ganjiSchema.safeParse({
          stem: '갑',
          branch: '자',
        }).success
      ).toBe(true)
    })

    it('should reject empty values', () => {
      expect(ganjiSchema.safeParse({ stem: '', branch: '자' }).success).toBe(false)
      expect(ganjiSchema.safeParse({ stem: '갑', branch: '' }).success).toBe(false)
    })
  })

  describe('pillarGanjiDataSchema', () => {
    it('should accept valid pillar data', () => {
      expect(
        pillarGanjiDataSchema.safeParse({
          name: '갑',
          element: '목',
          yin_yang: '양',
          sibsin: '비견',
        }).success
      ).toBe(true)
    })

    it('should accept string sibsin', () => {
      expect(
        pillarGanjiDataSchema.safeParse({
          name: '을',
          element: '목',
          yin_yang: '음',
          sibsin: 'custom-sibsin',
        }).success
      ).toBe(true)
    })
  })

  describe('jijangganDataSchema', () => {
    it('should accept valid jijanggan', () => {
      expect(
        jijangganDataSchema.safeParse({
          chogi: { name: '갑', sibsin: '비견' },
          junggi: { name: '을', sibsin: '겁재' },
          jeonggi: { name: '병', sibsin: '식신' },
        }).success
      ).toBe(true)
    })

    it('should accept partial jijanggan', () => {
      expect(
        jijangganDataSchema.safeParse({
          jeonggi: { name: '정', sibsin: '정관' },
        }).success
      ).toBe(true)
    })
  })

  describe('pillarDataSchema', () => {
    const validPillar = {
      heavenlyStem: { name: '갑', element: '목', yin_yang: '양', sibsin: '비견' },
      earthlyBranch: { name: '자', element: '수', yin_yang: '양', sibsin: '편인' },
      jijanggan: { jeonggi: { name: '계', sibsin: '정인' } },
    }

    it('should accept valid pillar', () => {
      expect(pillarDataSchema.safeParse(validPillar).success).toBe(true)
    })
  })
})

describe('Five Elements Distribution Tests', () => {
  describe('fiveElementsDistributionSchema', () => {
    it('should accept valid distribution', () => {
      expect(
        fiveElementsDistributionSchema.safeParse({
          wood: 30,
          fire: 20,
          earth: 20,
          metal: 15,
          water: 15,
        }).success
      ).toBe(true)
    })

    it('should reject negative values', () => {
      expect(
        fiveElementsDistributionSchema.safeParse({
          wood: -10,
          fire: 20,
          earth: 20,
          metal: 20,
          water: 50,
        }).success
      ).toBe(false)
    })
  })
})

describe('Chat Context Schema Tests', () => {
  describe('sajuChatContextSchema', () => {
    it('should accept valid chat context', () => {
      expect(
        sajuChatContextSchema.safeParse({
          dayMaster: '갑',
          dayMasterElement: '목',
          pillars: {
            year: { stem: '갑', branch: '자' },
            month: { stem: '을', branch: '축' },
          },
          yongsin: { primary: '수' },
          geokguk: '건록격',
        }).success
      ).toBe(true)
    })

    it('should accept minimal context', () => {
      expect(
        sajuChatContextSchema.safeParse({
          dayMaster: '갑',
        }).success
      ).toBe(true)
    })
  })
})
