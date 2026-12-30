import { describe, expect, it } from 'vitest'
import { counselorMemory } from '@/lib/config/counselorMemory'

describe('COUNSELOR_MEMORY', () => {
  it('is off unless the value is exactly "on"', () => {
    for (const value of [undefined, '', 'off', 'true', '1', 'yes', 'onn', 'on,'])
      expect(counselorMemory({ COUNSELOR_MEMORY: value })).toBe(false)
    for (const value of ['on', ' On ', 'ON'])
      expect(counselorMemory({ COUNSELOR_MEMORY: value })).toBe(true)
  })
})
