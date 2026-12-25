/**
 * 실패한 출생 주소 기억(사이트 점검 FX-15) — 오류 화면이 적고, BirthStart 가 읽는다.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  BIRTH_ROUTE_FAILURE_TTL_MS,
  birthInfoFromQuery,
  birthQueryKey,
  birthRouteFailedRecently,
  clearBirthRouteFailure,
  markBirthRouteFailed,
  sameBirthQuery,
} from '@/components/birth/birthRouteFailure'
import { buildReportBirthQuery, type StoredBirthInfo } from '@/app/(main)/birthInfoStorage'

const NY: StoredBirthInfo = {
  birthDate: '1990-05-15',
  birthTime: '14:30',
  birthTimeUnknown: false,
  gender: 'female',
  city: 'New York, United States',
  latitude: 40.7128,
  longitude: -74.006,
  timeZone: 'America/New_York',
  name: 'Sample',
  savedAt: '2026-12-01T00:00:00.000Z',
}
const Q = buildReportBirthQuery(NY, 'en')

beforeEach(() => {
  sessionStorage.clear()
})

describe('birthQueryKey · sameBirthQuery', () => {
  it('출생 필드만 본다 — lang · name · place · 순서는 무시', () => {
    const shuffled = `?lang=ko&utm_source=x&gender=female&date=1990-05-15&tz=America/New_York&lng=-74.006&lat=40.7128&tu=0&time=14:30&name=Other`
    expect(sameBirthQuery(Q, shuffled)).toBe(true)
    expect(sameBirthQuery(Q, Q.replace('14%3A30', '14%3A31'))).toBe(false)
  })

  it('날짜가 없으면 출생 주소가 아니다', () => {
    expect(birthQueryKey('?lang=en')).toBeNull()
    expect(birthQueryKey('')).toBeNull()
    expect(sameBirthQuery('?lang=en', '?lang=en')).toBe(false)
  })
})

describe('mark → recently → clear', () => {
  it('같은 페이지 · 같은 출생 주소만, 30분 동안', () => {
    const t0 = 1_800_000_000_000
    markBirthRouteFailed('/calendar', `?${Q}`, t0)
    expect(birthRouteFailedRecently('/calendar', Q, t0 + 1000)).toBe(true)
    expect(birthRouteFailedRecently('/destiny', Q, t0 + 1000)).toBe(false)
    expect(birthRouteFailedRecently('/calendar', '?date=2000-01-01&gender=male', t0)).toBe(false)
    expect(birthRouteFailedRecently('/calendar', Q, t0 + BIRTH_ROUTE_FAILURE_TTL_MS)).toBe(false)
    clearBirthRouteFailure()
    expect(birthRouteFailedRecently('/calendar', Q, t0 + 1000)).toBe(false)
  })

  it('출생 주소가 아니면 적지 않는다', () => {
    markBirthRouteFailed('/calendar', '?lang=en')
    expect(sessionStorage.length).toBe(0)
  })

  it('저장소가 막혀도 던지지 않는다(예전 동작)', () => {
    const blocked = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => markBirthRouteFailed('/calendar', Q)).not.toThrow()
    expect(birthRouteFailedRecently('/calendar', Q)).toBe(false)
    expect(() => clearBirthRouteFailure()).not.toThrow()
    blocked.mockRestore()
    sessionStorage.setItem('dp_birth_page_failed', '{not json')
    expect(birthRouteFailedRecently('/calendar', Q)).toBe(false)
  })
})

describe('birthInfoFromQuery — 주소 → 폼 값', () => {
  it('buildReportBirthQuery 의 반대 방향', () => {
    expect(birthInfoFromQuery(Q)).toMatchObject({
      birthDate: '1990-05-15',
      birthTime: '14:30',
      birthTimeUnknown: false,
      gender: 'female',
      latitude: 40.7128,
      longitude: -74.006,
      timeZone: 'America/New_York',
      city: 'New York, United States',
      name: 'Sample',
    })
  })

  it('시간 모름 · 레거시 자정은 정오 앵커', () => {
    expect(birthInfoFromQuery('?date=1990-05-15&gender=male&tu=1')).toMatchObject({
      birthTimeUnknown: true,
      birthTime: '12:00',
    })
    expect(birthInfoFromQuery('?date=1990-05-15&gender=male&time=00:00')).toMatchObject({
      birthTimeUnknown: true,
    })
    expect(birthInfoFromQuery('?date=1990-05-15&gender=male&time=00:00&tu=0')).toMatchObject({
      birthTimeUnknown: false,
      birthTime: '00:00',
    })
  })

  it('날짜나 성별이 없거나 이상하면 null', () => {
    expect(birthInfoFromQuery('?gender=male')).toBeNull()
    expect(birthInfoFromQuery('?date=1990-5-1&gender=male')).toBeNull()
    expect(birthInfoFromQuery('?date=1990-05-15')).toBeNull()
  })
})
