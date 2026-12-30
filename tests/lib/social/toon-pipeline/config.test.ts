import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const warn = vi.hoisted(() => vi.fn())
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn, error: vi.fn(), debug: vi.fn() },
}))

import {
  resetToonWarningsForTests,
  shiftDate,
  toonDay,
  toonMode,
  toonStart,
} from '@/lib/social/toon/pipeline/config'

describe('the switch SOCIAL_TOONS', () => {
  beforeEach(() => {
    warn.mockReset()
    resetToonWarningsForTests()
    vi.stubEnv('SOCIAL_TOONS', '')
    vi.stubEnv('SOCIAL_TOONS_START', '2027-01-04')
  })
  afterEach(() => vi.unstubAllEnvs())

  it.each(['', 'off', 'no', 'true', '1', 'on', 'holdd'])('%j is off', (v) => {
    vi.stubEnv('SOCIAL_TOONS', v)
    expect(toonMode()).toBeNull()
    expect(toonDay('2027-01-04')).toBeNull()
  })

  it.each([
    ['hold', 'hold'],
    [' HOLD ', 'hold'],
    ['Auto', 'auto'],
  ])('%j is on', (v, mode) => {
    vi.stubEnv('SOCIAL_TOONS', v)
    expect(toonDay('2027-01-04')).toEqual({ mode, day: 1 })
  })

  it('counts the days from the start date, over the end of a month and the clock change', () => {
    vi.stubEnv('SOCIAL_TOONS', 'auto')
    expect(toonDay('2027-01-03')).toBeNull()
    expect(toonDay('2027-01-10')?.day).toBe(7)
    expect(toonDay('2027-02-01')?.day).toBe(29)
    expect(toonDay('2027-03-15')?.day).toBe(71)
  })

  it.each(['', '04.01.2027', '2027-02-30', '2027-1-4'])(
    'a start date like %j keeps the old posts and says so once',
    (v) => {
      vi.stubEnv('SOCIAL_TOONS', 'auto')
      vi.stubEnv('SOCIAL_TOONS_START', v)
      expect(toonStart()).toBeNull()
      expect(toonDay('2027-01-04')).toBeNull()
      expect(toonDay('2027-01-05')).toBeNull()
      expect(warn).toHaveBeenCalledTimes(1)
    }
  )

  it('moves dates by calendar days', () => {
    expect(shiftDate('2027-01-01', -2)).toBe('2026-12-30')
    expect(shiftDate('2027-02-28', 1)).toBe('2027-03-01')
  })
})
