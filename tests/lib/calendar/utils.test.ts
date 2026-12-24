// tests/lib/destiny-map/calendar/utils.test.ts
import { describe, it, expect } from 'vitest'
import { isCheoneulGwiin, normalizeElement } from '@/lib/calendar/utils'

describe('calendar utils', () => {
  describe('isCheoneulGwiin', () => {
    it('should return true for valid cheoneul gwiin combinations', () => {
      // 갑(甲)일간의 천을귀인은 축(丑)과 미(未)
      expect(isCheoneulGwiin('甲', '丑')).toBe(true)
      expect(isCheoneulGwiin('甲', '未')).toBe(true)
    })

    it('should return false for invalid combinations', () => {
      expect(isCheoneulGwiin('甲', '子')).toBe(false)
      expect(isCheoneulGwiin('甲', '寅')).toBe(false)
    })

    it('should return false for unknown stem', () => {
      expect(isCheoneulGwiin('X', '丑')).toBe(false)
    })
  })

  describe('normalizeElement', () => {
    it('should convert air to metal', () => {
      expect(normalizeElement('air')).toBe('metal')
    })

    it('should return other elements unchanged', () => {
      expect(normalizeElement('wood')).toBe('wood')
      expect(normalizeElement('fire')).toBe('fire')
      expect(normalizeElement('earth')).toBe('earth')
      expect(normalizeElement('metal')).toBe('metal')
      expect(normalizeElement('water')).toBe('water')
    })
  })
})
