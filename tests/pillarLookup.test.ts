/**
 * Pillar Lookup 테스트
 * - 60갑자 조회
 * - 납음오행
 * - 일주론
 * - 공망 계산
 */

import { SIXTY_PILLARS, getGongmang, STEM_KOREAN, BRANCH_KOREAN } from '@/lib/saju/pillarLookup'

describe('SIXTY_PILLARS constant', () => {
  it('has exactly 60 elements', () => {
    expect(SIXTY_PILLARS).toHaveLength(60)
  })

  it('starts with 甲子', () => {
    expect(SIXTY_PILLARS[0]).toBe('甲子')
  })

  it('ends with 癸亥', () => {
    expect(SIXTY_PILLARS[59]).toBe('癸亥')
  })

  it('has no duplicates', () => {
    const unique = new Set(SIXTY_PILLARS)
    expect(unique.size).toBe(60)
  })

  it('all elements are 2 characters', () => {
    SIXTY_PILLARS.forEach((pillar) => {
      expect(pillar).toHaveLength(2)
    })
  })
})

describe('getGongmang', () => {
  it('returns two branches for valid pillar', () => {
    const gongmang = getGongmang('甲子')
    expect(gongmang).toHaveLength(2)
  })

  it('returns correct gongmang for 甲子~癸酉 group', () => {
    // First group uses 子~酉, so 戌, 亥 are gongmang
    const gongmang = getGongmang('甲子')
    expect(gongmang).toContain('戌')
    expect(gongmang).toContain('亥')
  })

  it('returns null for invalid pillar', () => {
    expect(getGongmang('XX')).toBeNull()
  })

  it('same group shares gongmang', () => {
    const g1 = getGongmang('甲子')
    const g2 = getGongmang('乙丑')
    expect(g1).toEqual(g2)
  })

  it('different groups have different gongmang', () => {
    const g1 = getGongmang('甲子') // First group
    const g2 = getGongmang('甲戌') // Second group
    expect(g1).not.toEqual(g2)
  })
})

describe('STEM_KOREAN / BRANCH_KOREAN', () => {
  it('has all 10 stems', () => {
    expect(Object.keys(STEM_KOREAN)).toHaveLength(10)
  })

  it('has all 12 branches', () => {
    expect(Object.keys(BRANCH_KOREAN)).toHaveLength(12)
  })

  it('maps correctly', () => {
    expect(STEM_KOREAN['甲']).toBe('갑')
    expect(STEM_KOREAN['癸']).toBe('계')
    expect(BRANCH_KOREAN['子']).toBe('자')
    expect(BRANCH_KOREAN['亥']).toBe('해')
  })
})
