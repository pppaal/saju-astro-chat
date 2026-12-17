/** 도시 자동완성의 "보는 사람 나라"(사이트 점검 FX-05). */
import { describe, it, expect } from 'vitest'
import { resolveHomeCountry } from '@/lib/cities/homeCountry'

describe('resolveHomeCountry', () => {
  it('?country= → IP 나라 → 기본(영어 = 미국)', () => {
    expect(resolveHomeCountry({ param: 'gb', ipCountry: 'CA' })).toBe('GB')
    expect(resolveHomeCountry({ ipCountry: 'ca' })).toBe('CA')
    expect(resolveHomeCountry({})).toBe('US')
  })

  it('이상한 값 · 모름(XX) · Tor(T1)는 건너뛴다', () => {
    expect(resolveHomeCountry({ param: 'USA', ipCountry: 'XX' })).toBe('US')
    expect(resolveHomeCountry({ param: '<x>', ipCountry: 'T1' })).toBe('US')
    expect(resolveHomeCountry({ ipCountry: ' kr ' })).toBe('KR')
  })

  it('영어 전용(KO 꺼짐) 중엔 lang=ko 여도 미국', () => {
    expect(resolveHomeCountry({ lang: 'ko' })).toBe('US')
  })
})
