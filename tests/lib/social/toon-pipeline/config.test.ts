import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { shiftDate, toonDay, toonMode, toonStart } from '@/lib/social/toon/pipeline/config'

describe('the switch SOCIAL_TOONS', () => {
  beforeEach(() => {
    vi.stubEnv('SOCIAL_TOONS', '')
    vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', '2027-01-04')
  })
  afterEach(() => vi.unstubAllEnvs())

  it.each(['off', 'OFF', 'no', 'true', '1', 'on', 'holdd'])('%j is off', (v) => {
    vi.stubEnv('SOCIAL_TOONS', v)
    expect(toonMode()).toBeNull()
    expect(toonDay('2027-01-04')).toBeNull()
  })

  it('without any setting the comics are on from 2 January 2027, held for a tap after the first week', () => {
    vi.stubEnv('SOCIAL_TOONS', undefined)
    vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', undefined)
    expect(toonDay('2027-01-01')).toBeNull()
    expect(toonDay('2027-01-02')).toEqual({ mode: 'hold', day: 1 })
  })

  it('the older name of the date, SOCIAL_TOONS_START, no longer moves the first day', () => {
    vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', undefined)
    vi.stubEnv('SOCIAL_TOONS_START', '2027-01-04')
    expect(toonStart()).toBe('2027-01-02')
  })

  it.each([
    ['', 'hold'],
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
    'something like %j does not move the first day',
    (v) => {
      vi.stubEnv('SOCIAL_TOONS_FIRST_DAY', v)
      expect(toonStart()).toBe('2027-01-02')
    }
  )

  it('moves dates by calendar days', () => {
    expect(shiftDate('2027-01-01', -2)).toBe('2026-12-30')
    expect(shiftDate('2027-02-28', 1)).toBe('2027-03-01')
  })
})
