// tests/app/compatibility/counselorHandoff.test.ts
//
// 무료 궁합 결과 → 유료 궁합 상담사 핸드오프. 링크가 상담사 페이지의 ?persons= 파서로
// 정확히 되돌아오는지(URL 왕복), 폼 상태 매핑(성별 축약·시간 모름·빈 좌표), 그리고
// 두 페이지가 실제로 이 헬퍼를 쓰는지(소스 고정)를 확인한다.

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import {
  buildCompatCounselorHref,
  parseCompatCounselorPersons,
  toCounselorPerson,
  COMPAT_COUNSELOR_PATH,
  type FreeCompatPerson,
} from '@/app/compatibility/lib/counselorHandoff'
import { compatibilityCounselorRequestSchema } from '@/lib/api/zodValidation'

const base = (over: Partial<FreeCompatPerson> = {}): FreeCompatPerson => ({
  name: 'Mina',
  birthDate: '1994-03-21',
  birthTime: '08:30',
  timeUnknown: false,
  gender: 'female',
  city: 'Los Angeles, US',
  latitude: 34.05,
  longitude: -118.24,
  timeZone: 'America/Los_Angeles',
  ...over,
})

// 상담사 페이지가 실제로 하는 일: useSearchParams().get('persons') → 파서.
function roundTrip(href: string) {
  const url = new URL(href, 'https://destinypal.example')
  expect(url.pathname).toBe(COMPAT_COUNSELOR_PATH)
  const raw = url.searchParams.get('persons')
  expect(raw).not.toBeNull()
  return parseCompatCounselorPersons(raw as string)
}

describe('toCounselorPerson', () => {
  it('maps the free form to the counselor PersonData shape', () => {
    expect(toCounselorPerson(base(), 'A')).toEqual({
      name: 'Mina',
      date: '1994-03-21',
      time: '08:30',
      timeUnknown: false,
      city: 'Los Angeles, US',
      latitude: 34.05,
      longitude: -118.24,
      timeZone: 'America/Los_Angeles',
      gender: 'F',
    })
    expect(toCounselorPerson(base({ gender: 'male' }), 'A').gender).toBe('M')
  })

  it('sends an unknown time the way the picker does (00:00 + flag), omits unset gender and coordinates', () => {
    const p = toCounselorPerson(
      base({
        timeUnknown: true,
        birthTime: '12:00',
        gender: '',
        latitude: null,
        longitude: null,
        timeZone: null,
      }),
      'B'
    )
    expect(p.time).toBe('00:00')
    expect(p.timeUnknown).toBe(true)
    expect(p).not.toHaveProperty('gender')
    expect(p).not.toHaveProperty('latitude')
    expect(p).not.toHaveProperty('longitude')
    expect(p).not.toHaveProperty('timeZone')
  })

  it('never hands over an empty time: a time left blank is unknown, a real midnight stays known', () => {
    const time = (over: Partial<FreeCompatPerson>) => {
      const p = toCounselorPerson(base(over), 'A')
      return [p.time, p.timeUnknown]
    }
    expect(time({ birthTime: '', timeUnknown: true })).toEqual(['00:00', true])
    expect(time({ birthTime: '', timeUnknown: false })).toEqual(['00:00', true])
    expect(time({ birthTime: '00:00', timeUnknown: false })).toEqual(['00:00', false])
  })

  it('the counselor accepts what is handed over, with and without a birth time', () => {
    const known = toCounselorPerson(base(), 'A')
    const unknown = toCounselorPerson(base({ birthTime: '', timeUnknown: true }), 'B')
    const persons = roundTrip(buildCompatCounselorHref([known, unknown]))
    expect(compatibilityCounselorRequestSchema.safeParse({ persons }).success).toBe(true)
  })

  it('falls back to the on-screen label when the name is blank', () => {
    expect(toCounselorPerson(base({ name: '   ' }), 'B').name).toBe('B')
  })
})

describe('buildCompatCounselorHref', () => {
  it('round-trips both people through the counselor parser', () => {
    const a = toCounselorPerson(base(), 'A')
    const b = toCounselorPerson(
      base({ name: 'Jae', gender: 'male', birthDate: '1992-11-02', city: 'Seoul, KR' }),
      'B'
    )
    expect(roundTrip(buildCompatCounselorHref([a, b]))).toEqual([a, b])
  })

  it("survives characters the counselor's double decode would otherwise break on", () => {
    const a = toCounselorPerson(base({ name: '100% Mina & "Jo" 민아' }), 'A')
    const b = toCounselorPerson(base({ name: 'Ana+Lee', city: 'São Paulo, BR' }), 'B')
    expect(roundTrip(buildCompatCounselorHref([a, b]))).toEqual([a, b])
  })

  it('stays compatible with the single-encoded links the counselor writes itself', () => {
    const a = toCounselorPerson(base(), 'A')
    const b = toCounselorPerson(base({ name: 'Jae' }), 'B')
    const single = `${COMPAT_COUNSELOR_PATH}?persons=${encodeURIComponent(JSON.stringify([a, b]))}`
    expect(roundTrip(single)).toEqual([a, b])
  })

  it('sends only two people, and a bare link when there are fewer than two', () => {
    const a = toCounselorPerson(base(), 'A')
    expect(buildCompatCounselorHref([a])).toBe(COMPAT_COUNSELOR_PATH)
    expect(roundTrip(buildCompatCounselorHref([a, a, a]))).toHaveLength(2)
  })
})

describe('pages use the shared handoff', () => {
  const read = (p: string) => readFileSync(path.join(process.cwd(), p), 'utf8')

  it('the free result links to the counselor with both people, not a bare URL', () => {
    const src = read('src/app/compatibility/free/page.tsx')
    expect(src).toContain('buildCompatCounselorHref(')
    expect(src).not.toMatch(/href="\/compatibility\/counselor"/)
  })

  it('the counselor parses ?persons= with the same helper', () => {
    const src = read('src/app/compatibility/counselor/page.tsx')
    expect(src).toContain('parseCompatCounselorPersons(personsParam)')
  })
})
