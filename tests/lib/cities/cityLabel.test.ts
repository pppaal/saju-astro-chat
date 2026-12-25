/**
 * 생일 폼은 도시 이름 표를 받지 않고, 도시 목록(/api/cities)이 실어 준 한국어 이름으로 라벨을 만든다.
 * 그 글자가 표로 만든 라벨(formatCityForDropdown)과 늘 같은지 잠근다. 폼이 표를 다시 끌고 오지 않는지는
 * tests/app/calendar/clientWeight.test.ts.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { formatPickedCity } from '@/lib/cities/cityLabel'
import { formatCityForDropdown } from '@/lib/cities/formatter'
import { CitySearchIndex, type City } from '@/lib/cities/searchEngine'

const root = process.cwd()
const cities = JSON.parse(
  readFileSync(path.join(root, 'public/data/cities.min.json'), 'utf8').replace(/^\uFEFF/, '')
) as City[]

describe('formatPickedCity', () => {
  it('writes the same label as the full name table, in both languages', () => {
    const index = new CitySearchIndex(cities)
    const words = ['seoul', 'busan', 'tokyo', 'paris', 'new york', 'los angeles', 'springfield']
    words.push('são paulo', 'mexico', 'san', 'port', 'al', '서울', '도쿄', '파리', 'st. louis')
    let checked = 0
    for (const q of words) {
      for (const hit of index.search(q, 50)) {
        for (const locale of ['en', 'ko'] as const) {
          expect(formatPickedCity(hit, locale)).toBe(
            formatCityForDropdown(hit.name, hit.country, locale)
          )
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(400)
  })
})
