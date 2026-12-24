/**
 * currentManAge — 사주·점성 화면이 보이는 만 나이의 단일 출처.
 *
 * 회귀: 예전엔 `new Date(date)`(=UTC 자정)와 서버-로컬 `new Date()` 필드를 섞어,
 * 생일·연말 경계에서 ±1 어긋날 수 있었다. 생일이 지났는지는 출생 시간대의 날짜로 본다.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { currentManAge } from '@/lib/datetime/currentAge'

afterEach(() => vi.useRealTimers())

const born = (birthYear: number, birthMonth: number, birthDate: number) => ({
  birthYear,
  birthMonth,
  birthDate,
  birthTimeZone: 'Asia/Seoul',
})

describe('currentManAge', () => {
  it('생일 전이면 한 살 적고, 생일 당일부터 오른다', () => {
    const now = new Date('2026-06-21T03:00:00Z')
    expect(currentManAge({ ...born(1990, 8, 10), now })).toBe(35)
    expect(currentManAge({ ...born(1990, 3, 1), now })).toBe(36)
    expect(currentManAge({ ...born(1990, 6, 21), now })).toBe(36)
    expect(currentManAge({ ...born(1990, 6, 22), now })).toBe(35)
  })

  it('생일 통과 여부를 출생 시간대의 날짜로 본다', () => {
    // 2026-06-20T20:00Z = 서울은 이미 06-21, UTC 는 06-20 — 06-21 생일 전후가 갈린다.
    const now = new Date('2026-06-20T20:00:00Z')
    expect(currentManAge({ ...born(2000, 6, 21), now })).toBe(26)
    expect(currentManAge({ ...born(2000, 6, 21), birthTimeZone: 'UTC', now })).toBe(25)
  })

  it('주입한 now 가 시스템 시계보다 우선하고, 없으면 시계를 쓴다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2031-01-01T00:00:00Z'))
    const now = new Date('2026-06-21T03:00:00Z')
    expect(currentManAge({ ...born(1990, 8, 10), now })).toBe(35)
    expect(currentManAge(born(1990, 8, 10))).toBe(40)
  })

  it('아직 태어나지 않은 날짜에도 음수가 되지 않는다', () => {
    const now = new Date('2026-06-21T03:00:00Z')
    expect(currentManAge({ ...born(2026, 12, 24), now })).toBe(0)
  })
})
