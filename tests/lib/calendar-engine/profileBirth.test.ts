/**
 * 계정에 저장된 생일 → 캘린더 본명. 손님이 쓰는 주소(?date=…)와 같은 규칙으로 읽는다:
 * 시간 모름 → 정오 앵커 + 미상, 도시 모름 → 존 기준점 + 도시 미상, 존도 모르면 묻는다.
 */
import { describe, it, expect } from 'vitest'
import { parseBirthOverrideQuery } from '@/app/calendar/loadTierData'
import { profileToCalendarBirth, type CalendarProfileRow } from '@/lib/calendar-engine/profileBirth'
import { defaultLatitudeFor, defaultLongitudeFor } from '@/lib/saju/timezone'

const FULL: CalendarProfileRow = {
  birthDate: '1990-05-15',
  birthTime: '14:30',
  birthTimeUnknown: false,
  gender: 'female',
  latitude: 39.7392,
  longitude: -104.9903,
  tzId: 'America/Denver',
}

/** 같은 사람의 주소(손님 길) → 본명. */
function viaAddress(q: Record<string, string>) {
  const r = parseBirthOverrideQuery(q, new Date('2026-12-20T12:00:00Z'))
  if (r.kind !== 'ok') throw new Error(`address not ok: ${r.kind}`)
  const o = r.override
  return {
    birthDate: o.birthDate,
    birthTime: o.birthTime,
    gender: o.gender,
    latitude: o.latitude,
    longitude: o.longitude,
    timeZone: o.timeZone,
    birthTimeUnknown: o.timeUnknown,
    birthCityUnknown: o.cityUnknown === true,
  }
}
const viaAccount = (row: Partial<CalendarProfileRow>) => {
  const b = profileToCalendarBirth({ ...FULL, ...row })
  return b && { ...b, birthCityUnknown: b.birthCityUnknown === true }
}

describe('profileToCalendarBirth', () => {
  it('a complete profile stays exactly as it was', () => {
    expect(profileToCalendarBirth(FULL)).toEqual({
      birthDate: '1990-05-15',
      birthTime: '14:30',
      gender: 'female',
      latitude: 39.7392,
      longitude: -104.9903,
      timeZone: 'America/Denver',
      birthTimeUnknown: false,
    })
    expect(profileToCalendarBirth({ ...FULL, birthTime: '00:00', birthTimeUnknown: null })).toEqual(
      {
        birthDate: '1990-05-15',
        birthTime: '12:00',
        gender: 'female',
        latitude: 39.7392,
        longitude: -104.9903,
        timeZone: 'America/Denver',
        birthTimeUnknown: true,
      }
    )
  })

  it('no birth time (the form stores NULL for "I don\'t know my time") opens like the address does', () => {
    const address = viaAddress({
      date: '1990-05-15',
      tu: '1',
      lat: '39.7392',
      lng: '-104.9903',
      tz: 'America/Denver',
      gender: 'female',
    })
    expect(address).toMatchObject({ birthTime: '12:00', birthTimeUnknown: true })
    expect(viaAccount({ birthTime: null, birthTimeUnknown: true })).toEqual(address)
    expect(viaAccount({ birthTime: null, birthTimeUnknown: null })).toEqual(address)
  })

  it('midnight with the "known" mark is a real midnight, never "unknown"', () => {
    expect(viaAccount({ birthTime: '00:00', birthTimeUnknown: false })).toMatchObject({
      birthTime: '00:00',
      birthTimeUnknown: false,
    })
  })

  it('no city → the reference point of the zone, marked as unknown, like the address does', () => {
    const address = viaAddress({
      date: '1990-05-15',
      time: '14:30',
      tu: '0',
      tz: 'America/Denver',
      gender: 'female',
    })
    expect(viaAccount({ latitude: null, longitude: null })).toEqual(address)
    expect(address).toMatchObject({
      latitude: defaultLatitudeFor('America/Denver'),
      longitude: defaultLongitudeFor('America/Denver'),
      birthCityUnknown: true,
    })
  })

  it('no zone → the zone of the coordinates; neither → ask', () => {
    expect(viaAccount({ tzId: null })).toMatchObject({
      timeZone: 'America/Denver',
      birthCityUnknown: false,
    })
    expect(profileToCalendarBirth({ ...FULL, tzId: null, latitude: null, longitude: null })).toBe(
      null
    )
    expect(profileToCalendarBirth({ ...FULL, birthDate: null })).toBe(null)
    expect(profileToCalendarBirth(null)).toBe(null)
  })

  it('a missing sex: who opens today keeps opening, who is asked today is not silently read as male', () => {
    expect(viaAccount({ gender: null })).toMatchObject({ gender: 'male' })
    expect(profileToCalendarBirth({ ...FULL, gender: null, birthTime: null })).toBe(null)
    expect(profileToCalendarBirth({ ...FULL, gender: null, latitude: null, longitude: null })).toBe(
      null
    )
    // 옛 한 글자 표기는 아는 성별이다.
    expect(viaAccount({ gender: 'F', birthTime: null })).toMatchObject({ gender: 'female' })
    expect(viaAccount({ gender: 'M', latitude: null, longitude: null })).toMatchObject({
      gender: 'male',
    })
  })
})
