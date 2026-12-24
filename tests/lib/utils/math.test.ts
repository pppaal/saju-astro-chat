import { describe, it, expect } from 'vitest'
import { clamp } from '@/lib/utils/math'

describe('clamp', () => {
  it('범위 안의 값은 그대로 반환한다', () => {
    expect(clamp(5, 0, 10)).toBe(5)
    expect(clamp(0, 0, 10)).toBe(0)
    expect(clamp(10, 0, 10)).toBe(10)
  })

  it('범위 밖의 값은 경계로 자른다', () => {
    expect(clamp(-1, 0, 10)).toBe(0)
    expect(clamp(11, 0, 10)).toBe(10)
  })

  it('NaN/±Infinity 는 0 으로 collapse 한다 (min 이 아니라 0)', () => {
    expect(clamp(NaN, 2, 10)).toBe(0)
    expect(clamp(Infinity, 2, 10)).toBe(0)
    expect(clamp(-Infinity, 2, 10)).toBe(0)
  })

  it('음수 범위도 지원한다', () => {
    expect(clamp(-5, -10, -1)).toBe(-5)
    expect(clamp(0, -10, -1)).toBe(-1)
  })
})
