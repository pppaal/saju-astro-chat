/** 출생 도시 자동완성 — 목록 줄(이름 / 주 · 나라)과 고른 뒤 시간대 이름(사이트 점검 FX-05). */
import { describe, expect, it } from 'vitest'
import { splitCityDisplay, timeZoneLabel } from '@/components/birth/cityPickLabel'

describe('cityPickLabel', () => {
  it('표시 문자열을 이름 / 주 · 나라로', () => {
    expect(splitCityDisplay('Los Angeles, California, United States', 'Los Angeles')).toEqual({
      primary: 'Los Angeles',
      secondary: 'California, United States',
    })
    expect(splitCityDisplay('Seoul', 'Seoul')).toEqual({ primary: 'Seoul', secondary: '' })
  })

  it('시간대 이름', () => {
    expect(timeZoneLabel('America/Los_Angeles', 'en')).toBe('Pacific Time')
    expect(timeZoneLabel('America/New_York', 'en')).toBe('Eastern Time')
    expect(timeZoneLabel('Not/A_Zone', 'en')).toBe('A Zone time')
  })
})
