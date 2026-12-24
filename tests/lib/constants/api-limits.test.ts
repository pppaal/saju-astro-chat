/**
 * API Limits Constants Tests
 *
 * Tests for API request/response limits
 */

import { BODY_LIMITS } from '@/lib/constants/api-limits'

describe('BODY_LIMITS', () => {
  it('has DEFAULT set to 64KB', () => {
    expect(BODY_LIMITS.DEFAULT).toBe(64 * 1024)
  })

  it('has LARGE set to 96KB', () => {
    expect(BODY_LIMITS.LARGE).toBe(96 * 1024)
  })

  it('has SMALL set to 32KB', () => {
    expect(BODY_LIMITS.SMALL).toBe(32 * 1024)
  })

  it('has STREAM set to 64KB', () => {
    expect(BODY_LIMITS.STREAM).toBe(64 * 1024)
  })

  it('maintains size hierarchy SMALL < DEFAULT < LARGE', () => {
    expect(BODY_LIMITS.SMALL).toBeLessThan(BODY_LIMITS.DEFAULT)
    expect(BODY_LIMITS.DEFAULT).toBeLessThan(BODY_LIMITS.LARGE)
  })
})
