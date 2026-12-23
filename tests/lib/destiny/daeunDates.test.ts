/**
 * 대운이 바뀌는 날의 표시 — 운명 상담사·평생 지도·궁합 상담사가 함께 쓰는 날짜(daeunDates).
 * 값은 손으로: 첫 대운이 2003-09-13 12:00 UTC 에 8세로 열리면 두 번째는 태양년 10년 뒤(3,652.422일).
 */
import { describe, expect, it } from 'vitest'
import { currentDaeunFrom, nextDaeunFrom, preciseDaeunDate } from '@/lib/destiny/daeunDates'

type Facts = Parameters<typeof preciseDaeunDate>[0]
const facts = (daeWoon: { startAtMs?: number; startAge?: number } | undefined) =>
  ({ _raw: { daeWoon } }) as unknown as Facts
const START = Date.UTC(2003, 8, 13, 12)

describe('preciseDaeunDate', () => {
  const f = facts({ startAtMs: START, startAge: 8 })

  it('첫 대운은 정밀 순간의 날, 그 뒤는 태양년 10년씩', () => {
    expect(preciseDaeunDate(f, 8, 'UTC')).toBe('2003-09-13')
    expect(preciseDaeunDate(f, 18, 'UTC')).toBe('2013-09-12')
    expect(preciseDaeunDate(f, 38, 'UTC')).toBe('2033-09-12')
  })

  it('날짜는 태어난 곳의 달력으로 적는다', () => {
    const late = facts({ startAtMs: Date.UTC(2003, 8, 13, 20), startAge: 8 })
    expect(preciseDaeunDate(late, 8, 'America/New_York')).toBe('2003-09-13')
    expect(preciseDaeunDate(late, 8, 'Asia/Seoul')).toBe('2003-09-14')
  })

  it('목록에 없는 나이거나 정밀 순간이 없는 결과면 null', () => {
    for (const age of [7, 12, -2, null, undefined])
      expect(preciseDaeunDate(f, age, 'UTC')).toBeNull()
    expect(preciseDaeunDate(facts({ startAge: 8 }), 8, 'UTC')).toBeNull()
    expect(preciseDaeunDate(facts({ startAtMs: START }), 8, 'UTC')).toBeNull()
    expect(preciseDaeunDate(facts({ startAtMs: Number.NaN, startAge: 8 }), 8, 'UTC')).toBeNull()
    expect(preciseDaeunDate(facts(undefined), 8, 'UTC')).toBeNull()
  })
})

describe('currentDaeunFrom', () => {
  it('정밀 날짜가 지났으면 그날부터', () => {
    expect(currentDaeunFrom('2023-05-15', '2023-09-13', '2026-12-26', 'en')).toBe(
      ' from around 2023-09-13'
    )
    expect(currentDaeunFrom('2023-05-15', '2023-09-13', '2023-09-13', 'ko')).toBe(
      ' 2023-09-13쯤부터'
    )
  })

  it('정수 나이로는 바뀌었는데 정밀 순간이 아직이면 두 날짜를 함께', () => {
    expect(currentDaeunFrom('2026-05-15', '2027-02-01', '2026-12-26', 'en')).toBe(
      ' from 2026-05-15 (exact turn around 2027-02-01; the previous cycle lingers until then)'
    )
    expect(currentDaeunFrom('2026-05-15', '2027-02-01', '2026-12-26', 'ko')).toBe(
      ' 2026-05-15부터 (정밀 전환은 2027-02-01쯤 — 그때까지 앞 대운 기운이 남음)'
    )
  })

  it('정밀 날짜를 모르면 정수 나이 날짜만', () => {
    expect(currentDaeunFrom('2026-05-15', null, '2026-12-26', 'en')).toBe(' from 2026-05-15')
    expect(currentDaeunFrom('2026-05-15', null, '2026-12-26', 'ko')).toBe(' 2026-05-15부터')
  })
})

describe('nextDaeunFrom', () => {
  const next = { stem: '丙', branch: '申', startDate: '2027-05-03' }

  it('정밀 날짜가 앞에 있으면 그날', () => {
    expect(nextDaeunFrom(next, '2027-12-03', '2026-12-26', 'en')).toBe(
      ' · next 丙申 from around 2027-12-03'
    )
    expect(nextDaeunFrom(next, '2027-12-03', '2026-12-26', 'ko')).toBe(
      ' · 다음 丙申 2027-12-03쯤부터'
    )
  })

  it('정밀 순간은 지났는데 정수 나이로는 아직이면 두 날짜를 함께(그날 당일도)', () => {
    for (const today of ['2026-12-26', '2026-12-03']) {
      expect(nextDaeunFrom(next, '2026-12-03', today, 'en')).toBe(
        ' · next 丙申 from 2027-05-03 (exact turn around 2026-12-03; its energy is already coming in)'
      )
      expect(nextDaeunFrom(next, '2026-12-03', today, 'ko')).toBe(
        ' · 다음 丙申 2027-05-03부터 (정밀 전환은 2026-12-03쯤 — 이미 그 기운이 들어오는 중)'
      )
    }
  })

  it('정밀 날짜를 모르면 정수 나이 날짜만', () => {
    expect(nextDaeunFrom(next, null, '2026-12-26', 'en')).toBe(' · next 丙申 from 2027-05-03')
    expect(nextDaeunFrom(next, null, '2026-12-26', 'ko')).toBe(' · 다음 丙申 2027-05-03부터')
  })
})
