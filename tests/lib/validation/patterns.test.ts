import { LIMITS } from '@/lib/validation/patterns'

describe('LIMITS', () => {
  it('has expected values', () => {
    expect(LIMITS.NAME).toBe(80)
    expect(LIMITS.MESSAGE).toBe(8000)
    expect(LIMITS.MAX_MESSAGES).toBe(20)
    expect(LIMITS.LATITUDE.min).toBe(-90)
    expect(LIMITS.LATITUDE.max).toBe(90)
    expect(LIMITS.LONGITUDE.min).toBe(-180)
    expect(LIMITS.LONGITUDE.max).toBe(180)
  })
})
