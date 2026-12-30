import { describe, expect, it } from 'vitest'
import { counselorCheck } from '@/lib/config/counselorCheck'

describe('COUNSELOR_CHECK', () => {
  it('counts unless the value is exactly "off" or "repair"', () => {
    for (const value of [undefined, '', 'count', 'COUNT', 'on', 'true', '0', 'repairs', 'offf'])
      expect(counselorCheck({ COUNSELOR_CHECK: value })).toBe('count')
    for (const value of ['off', ' Off ', 'OFF'])
      expect(counselorCheck({ COUNSELOR_CHECK: value })).toBe('off')
    for (const value of ['repair', ' Repair ', 'REPAIR'])
      expect(counselorCheck({ COUNSELOR_CHECK: value })).toBe('repair')
  })
})
