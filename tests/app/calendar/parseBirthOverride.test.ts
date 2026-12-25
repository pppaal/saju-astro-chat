import { describe, it, expect } from 'vitest'
import {
  isFutureBirthDate,
  parseBirthOverride,
  parseBirthOverrideQuery,
} from '@/app/calendar/loadTierData'
import { buildReportBirthQuery, type StoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { collectSajuFacts } from '@/lib/destiny/sajuFacts'

// 표시용 텍스트 상한(loadTierData 안 상수와 같은 값 — 이름 64 · 출생지 120 코드 포인트).
const BIRTH_NAME_MAX = 64
const BIRTH_PLACE_MAX = 120

describe('parseBirthOverride — 쿼리파라미터 → 생일 override (로그인 없이 캘린더/인생흐름)', () => {
  it('date 가 없으면 null (세션/샘플 경로로)', () => {
    expect(parseBirthOverride({})).toBeNull()
    expect(parseBirthOverride({ time: '06:40', gender: 'female' })).toBeNull()
  })

  it('잘못된 date 형식이면 null', () => {
    expect(parseBirthOverride({ date: '1995/02/09' })).toBeNull()
    expect(parseBirthOverride({ date: 'nope' })).toBeNull()
  })

  it('date 만 있으면 나머지는 안전 기본값(정오·서울·남) + 시간·출생지 미상 플래그', () => {
    const o = parseBirthOverride({ date: '1995-02-09' })
    expect(o).toEqual({
      birthDate: '1995-02-09',
      birthTime: '12:00',
      timeUnknown: true,
      // 좌표가 없으면 서울 기본값 — 캘린더가 ASC·하우스 의존 신호를 막도록 표시(E7).
      cityUnknown: true,
      gender: 'male',
      latitude: 37.5665,
      longitude: 126.978,
      timeZone: 'Asia/Seoul',
      place: undefined,
      name: undefined,
    })
  })

  it('레거시 링크의 time=00:00(저장 규약상 미상)도 정오 앵커로 — 자정 앵커는 진태양시 보정으로 일주가 전날로 밀린다', () => {
    const o = parseBirthOverride({ date: '1995-02-09', time: '00:00' })
    expect(o?.birthTime).toBe('12:00')
    expect(o?.timeUnknown).toBe(true)
  })

  it('tu=0 명시 플래그면 time=00:00 을 실제 자정 출생으로 신뢰 (tri-state)', () => {
    const o = parseBirthOverride({ date: '1995-02-09', time: '00:00', tu: '0' })
    expect(o?.birthTime).toBe('00:00')
    expect(o?.timeUnknown).toBe(false)
  })

  it('tu=1 명시 미상이면 실제 시각이 있어도 정오 앵커 + 미상', () => {
    const o = parseBirthOverride({ date: '1995-02-09', time: '08:30', tu: '1' })
    expect(o?.birthTime).toBe('12:00')
    expect(o?.timeUnknown).toBe(true)
  })

  it('전체 파라미터를 그대로 싣는다 (female/좌표/타임존/이름/장소)', () => {
    const o = parseBirthOverride({
      date: '1988-12-01',
      time: '23:15',
      gender: 'female',
      lat: '40.7128',
      lng: '-74.006',
      tz: 'America/New_York',
      name: 'Sam',
      place: 'New York',
    })
    expect(o).toMatchObject({
      birthDate: '1988-12-01',
      birthTime: '23:15',
      timeUnknown: false,
      gender: 'female',
      latitude: 40.7128,
      longitude: -74.006,
      timeZone: 'America/New_York',
      name: 'Sam',
      place: 'New York',
      cityUnknown: false,
    })
  })

  it('빈 좌표는 출생지 미상 — 서울 기본으로 폴백', () => {
    const o = parseBirthOverride({ date: '2000-01-01', lat: '', lng: '' })
    expect(o?.latitude).toBe(37.5665)
    expect(o?.longitude).toBe(126.978)
    expect(o?.cityUnknown).toBe(true)
    // 한쪽만 있어도 미상(좌표는 쌍으로만 쓴다).
    expect(parseBirthOverride({ date: '2000-01-01', lat: '40.7' })?.cityUnknown).toBe(true)
  })

  it('검사에 걸린 override 는 null — 페이지는 세션/입력 게이트로(크래시 없음, QA PMS-4)', () => {
    // 공용 zod 스키마: 1900..올해 · 위도 ±90 · 경도 ±180 · IANA tz · HH:MM · 길이 제한.
    expect(parseBirthOverride({ date: '1850-01-01' })).toBeNull()
    expect(parseBirthOverride({ date: '1995-02-30' })).toBeNull()
    expect(parseBirthOverride({ date: '2000-01-01', lat: 'abc', lng: '126.9' })).toBeNull()
    expect(parseBirthOverride({ date: '2000-01-01', lat: '999', lng: '999' })).toBeNull()
    expect(parseBirthOverride({ date: '2000-01-01', tz: 'Not/AZone' })).toBeNull()
    expect(parseBirthOverride({ date: '2000-01-01', time: '7pm' })).toBeNull()
    expect(parseBirthOverride({ date: '2000-01-01', gender: 'g'.repeat(17) })).toBeNull()
    expect(parseBirthOverride({ date: '2000-01-01', tu: 't'.repeat(9) })).toBeNull()
  })

  // R-CC-2 — 이름·장소는 표시용이다. 길이 때문에 override 전체가 무효가 되면 안 된다.
  it('긴 이름·장소는 잘라서 받는다 — override 를 무효로 만들지 않는다', () => {
    const o = parseBirthOverride({
      date: '2000-01-01',
      name: 'n'.repeat(200),
      place: 'p'.repeat(300),
    })
    expect(o).not.toBeNull()
    expect(o?.name).toBe('n'.repeat(BIRTH_NAME_MAX))
    expect(o?.place).toBe('p'.repeat(BIRTH_PLACE_MAX))
    // 코드 포인트 단위로 자른다 — 서로게이트 쌍(이모지)을 반으로 쪼개지 않는다.
    const emoji = parseBirthOverride({ date: '2000-01-01', name: '🌙'.repeat(70) })
    expect(emoji?.name).toBe('🌙'.repeat(BIRTH_NAME_MAX))
  })

  it.each([
    ['41자 이름', 'Maria Fernanda de los Santos Rodriguez Ga', 'Seoul, KR'],
    ['45자 이름', 'Maria Fernanda de los Santos Rodriguez Garcia', 'Seoul, KR'],
    ['64자 이름', 'N'.repeat(64), 'Seoul, KR'],
    [
      '100자 넘는 도시',
      'Alice',
      'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch, Isle of Anglesey, Wales, United Kingdom',
    ],
    ['아주 긴 이름 + 도시', 'X'.repeat(90), 'Y'.repeat(150)],
  ])('buildReportBirthQuery 출력(%s)은 페이지·API 파서 모두 ok', (_label, name, city) => {
    const info: StoredBirthInfo = {
      name,
      birthDate: '1990-05-21',
      birthTime: '14:30',
      birthTimeUnknown: false,
      gender: 'female',
      city,
      latitude: 37.5665,
      longitude: 126.978,
      timeZone: 'Asia/Seoul',
      savedAt: '2020-01-01T00:00:00.000Z',
    }
    const sp = Object.fromEntries(new URLSearchParams(buildReportBirthQuery(info, 'en')))
    const q = parseBirthOverrideQuery(sp)
    expect(q.kind).toBe('ok')
    const o = parseBirthOverride(sp)
    expect(o).not.toBeNull()
    expect(o?.birthDate).toBe('1990-05-21')
    expect(o?.name).toBe(name.slice(0, BIRTH_NAME_MAX))
    expect(o?.place).toBe(city.slice(0, BIRTH_PLACE_MAX))
  })

  it('parseBirthOverrideQuery — none · invalid(이슈 경로) · ok 를 가른다', () => {
    expect(parseBirthOverrideQuery({})).toEqual({ kind: 'none' })
    expect(parseBirthOverrideQuery({ date: '' })).toEqual({ kind: 'none' })
    const bad = parseBirthOverrideQuery({ date: '1850-01-01', lat: '999', lng: '1' })
    expect(bad.kind).toBe('invalid')
    if (bad.kind === 'invalid') {
      expect(bad.issues.map((i) => i.path).sort()).toEqual(['date', 'lat'])
    }
    const ok = parseBirthOverrideQuery({ date: '1995-02-09', lat: '37.5', lng: '127' })
    expect(ok.kind).toBe('ok')
  })

  // 감사 ui-run-08 — 올해 안의 미래 출생(오늘 12-09 에 12-31)·내일 출생이 차트로 계산됐다.
  it('아직 오지 않은 출생일은 invalid(date) — 가장 이른 시간대(UTC+14)의 오늘까지는 ok', () => {
    const now = new Date('2026-12-09T15:00:00Z') // UTC+14 에선 12-10 05:00
    const future = parseBirthOverrideQuery({ date: '2026-12-31' }, now)
    expect(future.kind).toBe('invalid')
    if (future.kind === 'invalid') expect(future.issues.map((i) => i.path)).toEqual(['date'])
    expect(parseBirthOverrideQuery({ date: '2026-12-11' }, now).kind).toBe('invalid')
    expect(parseBirthOverrideQuery({ date: '2026-12-10' }, now).kind).toBe('ok')
    expect(parseBirthOverrideQuery({ date: '2026-12-09' }, now).kind).toBe('ok')
    expect(isFutureBirthDate('2026-12-10', now)).toBe(false)
    expect(isFutureBirthDate('2026-12-11', now)).toBe(true)
  })

  // 리뷰 UI-1 — 프로필 PATCH(timeSchema)는 'HH:MM AM/PM' 을 그대로 저장하고, buildReportBirthQuery 는
  // 그 값을 ?time= 에 싣는다. 24h 전용 검사면 그 링크가 BirthStart 루프 · /api/calendar/day 422 였다.
  it.each([
    ['02:30 PM', '02:30 PM'],
    ['2:30pm', '2:30pm'],
    ['12:15 AM', '12:15 AM'],
    ['9:05', '9:05'],
  ])('time=%s (공용 timeSchema 문법) 은 ok — 시각 문자열은 그대로 싣는다', (time, expected) => {
    const sp = { date: '1990-05-15', time, lat: '37.5665', lng: '126.978', tz: 'Asia/Seoul' }
    expect(parseBirthOverrideQuery(sp).kind).toBe('ok')
    const o = parseBirthOverride(sp)
    expect(o?.birthTime).toBe(expected)
    expect(o?.timeUnknown).toBe(false)
  })

  it("'HH:MM PM' override 는 엔진에서 24h 와 같은 네 기둥 (parseHourMinute 정규화)", () => {
    const base = { date: '1990-05-15', lat: '37.5665', lng: '126.978', tz: 'Asia/Seoul' }
    const pm = parseBirthOverride({ ...base, time: '02:30 PM' })!
    const h24 = parseBirthOverride({ ...base, time: '14:30' })!
    const pillarsOf = (o: NonNullable<typeof pm>) =>
      collectSajuFacts({
        birthDate: o.birthDate,
        birthTime: o.birthTime,
        birthTimeUnknown: o.timeUnknown,
        gender: o.gender,
        timezone: o.timeZone,
        longitude: o.longitude,
      })._raw.pillars
    expect(pillarsOf(pm)).toEqual(pillarsOf(h24))
  })

  it('저장된 birthTime 이 AM/PM 이어도 buildReportBirthQuery 출력은 두 파서 모두 ok', () => {
    const info: StoredBirthInfo = {
      name: 'Alice',
      birthDate: '1990-05-15',
      birthTime: '02:30 PM',
      birthTimeUnknown: false,
      gender: 'female',
      city: 'Seoul',
      latitude: 37.5665,
      longitude: 126.978,
      timeZone: 'Asia/Seoul',
      savedAt: '2020-01-01T00:00:00.000Z',
    }
    const sp = Object.fromEntries(new URLSearchParams(buildReportBirthQuery(info, 'en')))
    expect(parseBirthOverrideQuery(sp).kind).toBe('ok')
    expect(parseBirthOverride(sp)?.birthTime).toBe('02:30 PM')
  })

  it('배열 파라미터(중복 쿼리)는 첫 값을 쓴다', () => {
    const o = parseBirthOverride({ date: ['1995-02-09', '2001-01-01'], gender: ['female'] })
    expect(o?.birthDate).toBe('1995-02-09')
    expect(o?.gender).toBe('female')
  })
})
