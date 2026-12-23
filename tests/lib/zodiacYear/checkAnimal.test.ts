import { describe, expect, it } from 'vitest'
import { animalOfYear, byWheel, fromOldSlug, oldSlug } from '@/lib/zodiacYear/animals'
import { checkAnimal } from '@/lib/zodiacYear/checkAnimal'
import { yearBorders } from '@/lib/zodiacYear/facts'
import { YEAR_ANIMALS } from '@/lib/zodiacYear/types'

const borders = yearBorders(2028)
const ask = (day: string) =>
  checkAnimal({ year: Number(day.slice(0, 4)), monthDay: day.slice(5) || undefined }, borders)

describe('the birthday check', () => {
  it('a year alone names the animal and says that January and February need the day', () => {
    expect(ask('1987')).toEqual({
      plain: 'rabbit',
      china: 'rabbit',
      korea: 'rabbit',
      saju: 'rabbit',
      needsDay: true,
      hourDecides: false,
    })
  })

  it.each([
    // Born January 5: the year before by every calendar.
    ['1987-01-05', 'tiger', 'tiger', 'tiger'],
    // Between the lunar new year (January 29) and Ipchun (February 4).
    ['1987-02-01', 'rabbit', 'rabbit', 'tiger'],
    ['1987-02-10', 'rabbit', 'rabbit', 'rabbit'],
    // Between Ipchun (February 4) and the lunar new year (February 16).
    ['1999-02-10', 'tiger', 'tiger', 'rabbit'],
    // One new moon, two calendar days.
    ['1997-02-07', 'ox', 'rat', 'ox'],
    ['1997-02-06', 'rat', 'rat', 'ox'],
    ['1988-02-17', 'dragon', 'rabbit', 'dragon'],
    ['2027-02-06', 'goat', 'horse', 'goat'],
    ['2027-01-31', 'horse', 'horse', 'horse'],
    ['1990-12-31', 'horse', 'horse', 'horse'],
  ])('%s: China %s, Korea %s, saju %s', (day, china, korea, saju) => {
    expect(ask(day)).toMatchObject({ china, korea, saju, needsDay: false, hourDecides: false })
  })

  it('on the day of Ipchun the hour decides, also where that day is still the one before', () => {
    // 1995: 1:13 a.m. on February 4 in New York, 10:13 p.m. on February 3 in Los Angeles.
    expect(ask('1995-02-04')).toMatchObject({ hourDecides: true, saju: 'pig' })
    expect(ask('1995-02-03')).toMatchObject({ hourDecides: true, saju: 'pig' })
    expect(ask('1995-02-02')).toMatchObject({ hourDecides: false, saju: 'dog' })
    // 1996: morning in both cities, so February 3 is a clear day.
    expect(ask('1996-02-04')).toMatchObject({ hourDecides: true, saju: 'rat' })
    expect(ask('1996-02-03')).toMatchObject({ hourDecides: false, saju: 'pig' })
  })

  it('knows no year outside its table', () => {
    expect(ask('1919')).toBeNull()
    expect(ask('2029')).toBeNull()
  })
})

describe('names and addresses', () => {
  it('a plain list of years', () => {
    expect(animalOfYear(1936)).toBe('rat')
    expect(animalOfYear(2027)).toBe('goat')
    expect(YEAR_ANIMALS.map((_, i) => animalOfYear(2020 + i))).toEqual([...YEAR_ANIMALS])
  })

  it('older addresses say sheep', () => {
    expect(oldSlug('goat')).toBe('sheep')
    expect(fromOldSlug('sheep')).toBe('goat')
    expect(fromOldSlug('goat')).toBe('goat')
    expect(fromOldSlug('cat')).toBeNull()
    for (const animal of YEAR_ANIMALS) expect(fromOldSlug(oldSlug(animal))).toBe(animal)
  })

  it('sorts in the order of the wheel', () => {
    expect((['pig', 'rat', 'goat'] as const).toSorted(byWheel)).toEqual(['rat', 'goat', 'pig'])
  })
})
