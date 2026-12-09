/**
 * 감사 consistency-03 · ui-run-06 — 출생 도시를 비우면 캘린더는 Asia/Seoul·서울 좌표,
 * 상담사는 기기 tz 로 서로 다른 명식을 지었고, 상단 줄은 'Seoul' 이라고 했다.
 * 이제 링크가 상담사와 같은 폴백(기기 tz)을 싣고, 장소는 '출생지 모름'.
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/saju/timezone', async (importOriginal) => {
  const orig = await importOriginal<typeof import('@/lib/saju/timezone')>()
  return { ...orig, getUserTimezone: () => 'America/New_York' }
})

import { buildReportBirthQuery, type StoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { parseBirthOverrideQuery, placeFallbackLabel } from '@/app/calendar/loadTierData'
import { resolveBirthTimezoneOnDevice } from '@/lib/datetime/resolveTimezone'
import { defaultLatitudeFor, defaultLongitudeFor, getUserTimezone } from '@/lib/saju/timezone'

const NO_CITY: StoredBirthInfo = {
  name: 'Synth',
  birthDate: '1995-03-10',
  birthTime: '09:15',
  birthTimeUnknown: false,
  gender: 'male',
  city: '',
  latitude: null,
  longitude: null,
  timeZone: null,
  savedAt: '2026-12-01T00:00:00.000Z',
} as unknown as StoredBirthInfo

describe('no birth city: calendar link = counselor fallback (consistency-03)', () => {
  it('the link carries the device tz, and the calendar parses the same tz and coordinates', () => {
    const sp = Object.fromEntries(new URLSearchParams(buildReportBirthQuery(NO_CITY, 'en')))
    expect(sp.tz).toBe('America/New_York')
    expect(sp.lat).toBeUndefined()
    const q = parseBirthOverrideQuery(sp, new Date('2026-12-09T20:00:00Z'))
    expect(q.kind).toBe('ok')
    if (q.kind !== 'ok') return
    // 상담사(useCounselorData) 와 같은 규칙: 기기 tz → 그 tz 의 기준점 좌표, 도시 미상.
    const counselorTz = resolveBirthTimezoneOnDevice({}, getUserTimezone())
    expect(q.override.timeZone).toBe(counselorTz)
    expect(q.override.latitude).toBe(defaultLatitudeFor(counselorTz))
    expect(q.override.longitude).toBe(defaultLongitudeFor(counselorTz))
    expect(q.override.cityUnknown).toBe(true)
  })

  it('a saved tz or city coordinates are left as they are', () => {
    const withTz = { ...NO_CITY, timeZone: 'Asia/Seoul' } as StoredBirthInfo
    expect(new URLSearchParams(buildReportBirthQuery(withTz, 'en')).get('tz')).toBe('Asia/Seoul')
    const withCoords = { ...NO_CITY, latitude: 34.05, longitude: -118.24 } as StoredBirthInfo
    expect(new URLSearchParams(buildReportBirthQuery(withCoords, 'en')).get('tz')).toBeNull()
  })

  it('the place label never invents Seoul', () => {
    const nyc = { latitude: 40.7128, longitude: -74.006 }
    expect(placeFallbackLabel(true, nyc, 'en')).toBe('Place unknown')
    expect(placeFallbackLabel(true, { latitude: 37.5665, longitude: 126.978 }, 'ko')).toBe(
      '출생지 모름'
    )
    expect(placeFallbackLabel(false, null, 'en')).toBe('Place unknown')
  })

  it('coordinates without a place name show the coordinates, never the tz city (review 5)', () => {
    // 샌디에이고 좌표(tz America/Los_Angeles) — 예전엔 'Los Angeles' 라고 출생지처럼 적었다.
    const sanDiego = { latitude: 32.7157, longitude: -117.1611, timeZone: 'America/Los_Angeles' }
    expect(placeFallbackLabel(false, sanDiego, 'en')).toBe('32.72°N, 117.16°W')
    // 보스턴(tz America/New_York) → 'New York' 아님. 남반구·동경도.
    expect(placeFallbackLabel(false, { latitude: 42.3601, longitude: -71.0589 }, 'en')).toBe(
      '42.36°N, 71.06°W'
    )
    expect(placeFallbackLabel(false, { latitude: -33.8688, longitude: 151.2093 }, 'ko')).toBe(
      '33.87°S, 151.21°E'
    )
    for (const label of [
      placeFallbackLabel(false, sanDiego, 'en'),
      placeFallbackLabel(false, { latitude: 10, longitude: -75 }, 'en'),
    ])
      expect(label).not.toMatch(/Los Angeles|New York|GMT/)
    expect(placeFallbackLabel(false, { latitude: Number.NaN, longitude: 1 }, 'en')).toBe(
      'Place unknown'
    )
  })

  it('a coordinates-only link puts the coordinates in the top line, not the tz city', () => {
    const q = parseBirthOverrideQuery(
      {
        date: '1995-03-10',
        time: '09:15',
        gender: 'male',
        lat: '32.7157',
        lng: '-117.1611',
        tz: 'America/Los_Angeles',
      },
      new Date('2026-12-09T20:00:00Z')
    )
    expect(q.kind).toBe('ok')
    if (q.kind !== 'ok') return
    expect(q.override.place).toBeFalsy()
    expect(q.override.cityUnknown).not.toBe(true)
    expect(placeFallbackLabel(q.override.cityUnknown === true, q.override, 'en')).toBe(
      '32.72°N, 117.16°W'
    )
  })
})
