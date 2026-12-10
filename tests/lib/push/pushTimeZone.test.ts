import { describe, it, expect } from 'vitest'
import {
  pushLocalTimeZone,
  PUSH_DEFAULT_TIME_ZONE_EN,
  PUSH_DEFAULT_TIME_ZONE_KO,
} from '@/lib/push/pushTimeZone'

describe('pushLocalTimeZone', () => {
  it('uses the stored timezone when it is a valid IANA zone', () => {
    expect(pushLocalTimeZone('America/Los_Angeles', 'en')).toBe('America/Los_Angeles')
    expect(pushLocalTimeZone('Asia/Seoul', 'en')).toBe('Asia/Seoul')
  })

  it('falls back to America/New_York for EN when no timezone is stored', () => {
    expect(PUSH_DEFAULT_TIME_ZONE_EN).toBe('America/New_York')
    expect(pushLocalTimeZone(null, 'en')).toBe('America/New_York')
    expect(pushLocalTimeZone(undefined, 'en')).toBe('America/New_York')
    expect(pushLocalTimeZone('', 'en')).toBe('America/New_York')
  })

  it('falls back to the locale default when the stored value is junk', () => {
    expect(pushLocalTimeZone('Not/AZone', 'en')).toBe('America/New_York')
    expect(pushLocalTimeZone('Not/AZone', 'ko')).toBe(PUSH_DEFAULT_TIME_ZONE_KO)
  })

  it('keeps Asia/Seoul as the KO default (KO comes back by flipping the switch)', () => {
    expect(pushLocalTimeZone(null, 'ko')).toBe('Asia/Seoul')
  })
})
