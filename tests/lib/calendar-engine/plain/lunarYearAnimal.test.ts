/**
 * 설 기준 띠(lunarYearAnimal) — 화면 풀이의 'zodiac animal' 가드(build plan r2 §3.2, R3).
 *
 * 사주 해는 입춘(2월 4일께)에, 사람들이 아는 띠는 설에 바뀐다. 두 날 사이에 태어난 사람은 둘이 다르다.
 *  - 1995-02-09: 설 1월 31일 · 입춘 2월 4일 뒤 → 둘 다 돼지(같다).
 *  - 1996-02-10: 입춘 2월 4일 뒤 → 사주 쥐, 설 2월 19일 전 → 띠 돼지(다르다).
 *  - 1990-01-30: 입춘 전 → 사주 뱀, 설 1월 27일 뒤 → 띠 말(다르다).
 */
import { describe, expect, it } from 'vitest'
import { animalOfYear, lunarYearAnimal } from '@/lib/calendar-engine/plain/lunarYearAnimal'
import { glossEn } from '@/lib/calendar-engine/plain/plainGloss'

describe('lunarYearAnimal', () => {
  it('names the year animal from Rat (year 4) round the cycle', () => {
    expect(animalOfYear(1984)).toBe('Rat')
    expect(animalOfYear(1995)).toBe('Pig')
    expect(animalOfYear(1996)).toBe('Rat')
    expect(animalOfYear(2027)).toBe('Goat')
  })

  it('changes at the lunar new year, not on January 1 or at Ipchun', () => {
    expect(lunarYearAnimal('1995-02-09')).toBe('Pig')
    expect(lunarYearAnimal('1995-01-30')).toBe('Dog')
    expect(lunarYearAnimal('1995-01-31')).toBe('Pig')
    expect(lunarYearAnimal('1996-02-10')).toBe('Pig')
    expect(lunarYearAnimal('1996-02-19')).toBe('Rat')
    expect(lunarYearAnimal('1990-01-30')).toBe('Horse')
    expect(lunarYearAnimal('1990-01-26')).toBe('Snake')
  })

  it('returns null for input it cannot read (the screen then never says "zodiac animal")', () => {
    expect(lunarYearAnimal('')).toBeNull()
    expect(lunarYearAnimal('1995/02/09')).toBeNull()
    expect(lunarYearAnimal('not a date')).toBeNull()
  })

  it('guards the gloss: "zodiac animal" only when the saju year animal is the lunar-new-year animal', () => {
    // 1995-02-09: saju year Pig, lunar new year Pig.
    expect(
      glossEn('your birth-year Pig', { lunarYearAnimal: lunarYearAnimal('1995-02-09')! })
    ).toBe('your zodiac animal (Pig)')
    // 1996-02-10: saju year Rat (after Ipchun), lunar new year still Pig.
    expect(
      glossEn('your birth-year Rat', { lunarYearAnimal: lunarYearAnimal('1996-02-10')! })
    ).toBe('your birth-year animal (Rat)')
    // 1990-01-30: saju year Snake (before Ipchun), lunar new year Horse.
    expect(
      glossEn('Your birth-year Snake', { lunarYearAnimal: lunarYearAnimal('1990-01-30')! })
    ).toBe('Your birth-year animal (Snake)')
    // Unknown: never 'zodiac animal'.
    expect(glossEn('your birth-year Pig')).toBe('your birth-year animal (Pig)')
  })
})
