import { describe, it, expect } from 'vitest'
import { isCheoneulGwiin } from '@/lib/calendar/utils'
import { BRANCH_NAMES as BRANCHES, STEM_NAMES as STEMS } from '@/lib/saju/constants'

describe('calendar/utils - mega comprehensive tests', () => {
  describe('isCheoneulGwiin - all stem combinations', () => {
    STEMS.forEach((stem) => {
      BRANCHES.forEach((branch) => {
        it(`should have boolean result for ${stem}-${branch}`, () => {
          const result = isCheoneulGwiin(stem, branch)
          expect(typeof result).toBe('boolean')
        })
      })
    })
    // 10 stems * 12 branches = 120 tests
  })

  describe('Edge cases for all functions', () => {
    it('isCheoneulGwiin with invalid stem', () => {
      expect(isCheoneulGwiin('invalid', '子')).toBe(false)
    })
  })
})
