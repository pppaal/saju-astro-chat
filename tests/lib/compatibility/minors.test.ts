import { describe, expect, it } from 'vitest'
import { ageToday, anyUnder18, isUnder18 } from '@/lib/compatibility/minors'

// 2026-12-23 낮(UTC) — 만든 사람 · 만든 생일만 쓴다.
const now = new Date('2026-12-23T12:00:00Z')
const today = { now }

describe('오늘 만 18세가 안 됐는가', () => {
  it('17살 364일은 아직, 오늘 18번째 생일이면 이제 성인이다', () => {
    expect(ageToday('2008-12-24', today)).toBe(17)
    expect(isUnder18('2008-12-24', today)).toBe(true)
    expect(ageToday('2008-12-23', today)).toBe(18)
    expect(isUnder18('2008-12-23', today)).toBe(false)
  })

  it('2월 29일생은 평년이면 3월 1일에 한 살을 먹는다', () => {
    const feb28 = { now: new Date('2026-02-28T12:00:00Z') }
    const mar1 = { now: new Date('2026-03-01T12:00:00Z') }
    expect(isUnder18('2008-02-29', feb28)).toBe(true)
    expect(isUnder18('2008-02-29', mar1)).toBe(false)
  })

  it('날짜는 넘겨받은 시간대의 달력으로 센다 — 없거나 못 쓰는 시간대면 UTC', () => {
    // 덴버는 아직 23일 저녁, UTC 는 24일.
    const evening = new Date('2026-12-24T03:00:00Z')
    expect(isUnder18('2008-12-24', { now: evening, timeZone: 'America/Denver' })).toBe(true)
    expect(isUnder18('2008-12-24', { now: evening })).toBe(false)
    expect(isUnder18('2008-12-24', { now: evening, timeZone: 'Mars/Base' })).toBe(false)
  })

  it('날짜가 비었거나 달력에 없으면 나이를 모른다고 하고, 어리다고 하지 않는다', () => {
    const unknown = [
      undefined,
      null,
      '',
      '  ',
      '2011',
      '2011-02-30',
      '2010-13-01',
      '2011-00-10',
      'x',
    ]
    for (const date of unknown) {
      expect(ageToday(date, today)).toBeNull()
      expect(isUnder18(date, today)).toBe(false)
    }
  })

  it('아직 태어나지 않은 날짜와 오늘 태어난 아기는 0살이다', () => {
    expect(ageToday('2026-12-23', today)).toBe(0)
    expect(ageToday('2027-03-01', today)).toBe(0)
    expect(isUnder18('2027-03-01', today)).toBe(true)
  })

  it('시각이 붙은 날짜도 날짜 부분으로 읽는다', () => {
    expect(ageToday('2011-05-02T00:00:00.000Z', today)).toBe(15)
  })
})

describe('두 사람 가운데 한 명이라도 18세가 안 됐는가', () => {
  it.each([
    ['12살과 41살', ['2014-05-03', '1985-08-17'], true],
    ['41살과 12살', ['1985-08-17', '2014-05-03'], true],
    ['15살과 16살', ['2011-05-02', '2010-03-09'], true],
    ['부모와 아기', ['1994-07-21', '2026-06-30'], true],
    ['어른 둘', ['1991-06-14', '1989-02-27'], false],
    ['오늘 18살과 어른', ['2008-12-23', '1989-02-27'], false],
    ['생일을 모르는 사람과 어른', [null, '1989-02-27'], false],
    ['생일을 모르는 사람과 15살', [null, '2011-05-02'], true],
  ] as const)('%s', (_, dates, expected) => {
    expect(anyUnder18(dates, today)).toBe(expected)
  })
})
