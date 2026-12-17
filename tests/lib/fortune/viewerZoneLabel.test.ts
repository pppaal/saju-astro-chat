/**
 * "Dates follow ___ time" 라벨의 존(labelZone) — 화면의 날짜가 기기의 오늘과 같으면 기기 존의 도시,
 * 다르면 서버 존(그때는 FortuneZoneSync 가 새로 받는다). 기준 순간을 주입해 시계와 무관하게 본다.
 *   2026-12-17 15:00 UTC = 시카고 09:00(17일) · 런던 15:00(17일) · 로스앤젤레스 07:00(17일) · 도쿄 00:00(18일)
 */
import { describe, it, expect } from 'vitest'
import { labelZone, zoneCityLabel, zoneDate } from '@/lib/fortune/viewerZone'

const NOW = new Date('2026-12-17T15:00:00Z')
const CHICAGO = 'America/Chicago'

describe('zoneDate', () => {
  it('is the calendar date in that zone', () => {
    expect(zoneDate(CHICAGO, NOW)).toBe('2026-12-17')
    expect(zoneDate('Asia/Tokyo', NOW)).toBe('2026-12-18')
    expect(zoneDate('Not/AZone', NOW)).toBeNull()
  })
})

describe('labelZone', () => {
  it('same date → the device city (London / Los Angeles visitor no longer told “Chicago”)', () => {
    expect(zoneCityLabel(labelZone(CHICAGO, '2026-12-17', 'Europe/London', NOW))).toBe('London')
    expect(zoneCityLabel(labelZone(CHICAGO, '2026-12-17', 'America/Los_Angeles', NOW))).toBe(
      'Los Angeles'
    )
  })

  it('different date → keeps the server zone (the date-differs refresh fixes both)', () => {
    expect(labelZone(CHICAGO, '2026-12-17', 'Asia/Tokyo', NOW)).toBe(CHICAGO)
  })

  it('no device zone, same zone, or a non-city zone → server zone', () => {
    expect(labelZone(CHICAGO, '2026-12-17', null, NOW)).toBe(CHICAGO)
    expect(labelZone(CHICAGO, '2026-12-17', CHICAGO, NOW)).toBe(CHICAGO)
    expect(labelZone(CHICAGO, '2026-12-17', 'UTC', NOW)).toBe(CHICAGO)
    expect(labelZone(CHICAGO, '2026-12-17', 'Etc/GMT+6', NOW)).toBe(CHICAGO)
  })

  it('three-part zones keep the city', () => {
    expect(
      zoneCityLabel(labelZone(CHICAGO, '2026-12-17', 'America/Argentina/Buenos_Aires', NOW))
    ).toBe('Buenos Aires')
  })
})
