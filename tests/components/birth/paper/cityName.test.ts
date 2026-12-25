// @vitest-environment node
/** Our own names of the cities are the ones the rest of the site stores and shows. */
import { readFileSync } from 'fs'
import { describe, expect, it } from 'vitest'
import { cityOf, storedCity } from '@/components/birth/paper/cityName'
import {
  formatCityForDropdown,
  getCityNameInKorean,
  getCountryNameInKorean,
  localizeStoredCity,
} from '@/lib/cities/formatter'

const CITIES: { name: string; country: string }[] = JSON.parse(
  readFileSync('public/data/cities.min.json', 'utf8').replace(/^\uFEFF/, '')
)

describe('a picked city', () => {
  it.each(['en', 'ko'] as const)('has the name of the other forms (%s), all of them', (locale) => {
    expect(CITIES.length).toBeGreaterThan(10_000)
    const others = CITIES.flatMap(({ name, country }) => {
      const nameKr = getCityNameInKorean(name) ?? undefined
      const countryKr = getCountryNameInKorean(country) ?? undefined
      const ours = cityOf({ name, country, nameKr, countryKr }, locale)
      const theirs = formatCityForDropdown(name, country, locale)
      return ours === theirs ? [] : [[ours, theirs]]
    })
    expect(others).toEqual([])
  })
})

describe('a stored city', () => {
  it.each([
    'Seoul, KR',
    'new york, US',
    'Paris,fr',
    'Austin, United States',
    'Springfield',
    '',
    null,
  ])('with a place reads as before: %s', (city) => {
    expect(storedCity(city, true)).toBe(localizeStoredCity(city, 'en'))
  })

  it('that was only typed stays as it was typed: California is not Canada', () => {
    expect(storedCity('Los Angeles, CA', false)).toBe('Los Angeles, CA')
    expect(localizeStoredCity('Los Angeles, CA', 'en')).toBe('Los Angeles, Canada')
  })
})
