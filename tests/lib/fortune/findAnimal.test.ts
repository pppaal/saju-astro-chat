/**
 * "내 띠 찾기"(사이트 점검 FX-09) — 입춘 경계를 엔진과 같이 센다.
 *
 * 1990 입춘 = 1990-02-04 11:14 KST = 뉴욕 2월 3일 밤 9:14 → 뉴욕 표에선 2/3, 한국 표에선 2/4.
 * 2000 입춘 = 2000-02-04 21:40 KST = 뉴욕 2월 4일 아침 7:40 → 둘 다 2/4.
 */
import { describe, it, expect } from 'vitest'
import {
  ANIMAL_SLUG_ORDER,
  animalSlugForSajuYear,
  findAnimal,
  ipchunSpanLabel,
  monthDayLabel,
} from '@/lib/fortune/findAnimal'
import { buildIpchunTable } from '@/lib/fortune/ipchunTable'
import { ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import { getSajuYearForDate } from '@/lib/saju/datePillars'

const NY = buildIpchunTable(1925, 2026, 'America/New_York')

describe('띠 순서 · 해 → 띠', () => {
  it('슬러그 순서가 엔진의 ZODIAC_ANIMALS(子→亥)와 같다', () => {
    expect([...ANIMAL_SLUG_ORDER]).toEqual(ZODIAC_ANIMALS.map((a) => a.slug))
  })

  it('잘 알려진 해', () => {
    expect(animalSlugForSajuYear(2020)).toBe('rat')
    expect(animalSlugForSajuYear(1990)).toBe('horse')
    expect(animalSlugForSajuYear(1989)).toBe('snake')
    expect(animalSlugForSajuYear(2027)).toBe('sheep')
    expect(animalSlugForSajuYear(1925)).toBe('ox')
  })
})

describe('입춘 표 — 엔진 절기표에서', () => {
  it('보는 사람 존과 한국 날짜가 갈릴 수 있다', () => {
    expect(NY[1990]).toEqual({ local: '1990-02-03', kst: '1990-02-04' })
    expect(NY[2000]).toEqual({ local: '2000-02-04', kst: '2000-02-04' })
  })

  it('입춘은 해마다 2월 3~5일', () => {
    for (const [, d] of Object.entries(NY)) {
      expect(d.kst).toMatch(/-02-0[345]$/)
      expect(d.local).toMatch(/-02-0[2345]$/)
    }
  })
})

describe('findAnimal', () => {
  it('해만 고르면 "대부분 그해 띠 + 입춘 전이면 앞 해"', () => {
    const r = findAnimal({ year: 1990 }, NY)
    expect(r).toMatchObject({ kind: 'needs-date', slug: 'horse', prevSlug: 'snake' })
  })

  it('1월생은 앞 해의 띠 (입춘 전)', () => {
    expect(findAnimal({ year: 1990, month: 1, day: 20 }, NY)).toEqual({
      kind: 'animal',
      slug: 'snake',
      sajuYear: 1989,
      beforeIpchun: true,
    })
    expect(findAnimal({ year: 1990, month: 1 }, NY)).toMatchObject({ slug: 'snake' })
  })

  it('3월 이후는 그해 띠', () => {
    expect(findAnimal({ year: 1990, month: 5, day: 15 }, NY)).toEqual({
      kind: 'animal',
      slug: 'horse',
      sajuYear: 1990,
      beforeIpchun: false,
    })
  })

  it('2월은 입춘 날짜와 견준다 — 입춘이 든 날은 태어난 시각에 따라 갈림', () => {
    expect(findAnimal({ year: 1990, month: 2, day: 2 }, NY)).toMatchObject({ slug: 'snake' })
    expect(findAnimal({ year: 1990, month: 2, day: 3 }, NY).kind).toBe('boundary')
    expect(findAnimal({ year: 1990, month: 2, day: 4 }, NY).kind).toBe('boundary')
    expect(findAnimal({ year: 1990, month: 2, day: 5 }, NY)).toMatchObject({
      kind: 'animal',
      slug: 'horse',
    })
    expect(findAnimal({ year: 2000, month: 2, day: 3 }, NY)).toMatchObject({ slug: 'rabbit' })
    expect(findAnimal({ year: 2000, month: 2, day: 4 }, NY)).toMatchObject({
      kind: 'boundary',
      slug: 'dragon',
      prevSlug: 'rabbit',
    })
  })

  it('2월인데 날을 안 골랐으면 아직 정할 수 없다', () => {
    expect(findAnimal({ year: 1990, month: 2 }, NY).kind).toBe('needs-date')
  })

  it('정해진 띠는 엔진의 사주년(getSajuYearForDate)과 같다 — 한국 정오 기준 스윕', () => {
    for (const year of [1950, 1975, 1990, 1999, 2000, 2012, 2024]) {
      for (const [m, d] of [
        [1, 15],
        [2, 1],
        [2, 10],
        [6, 1],
        [12, 31],
      ]) {
        const r = findAnimal({ year, month: m, day: d }, NY)
        if (r.kind !== 'animal') continue
        const noonKst = new Date(
          `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T12:00:00+09:00`
        )
        expect(animalSlugForSajuYear(getSajuYearForDate(noonKst)), `${year}-${m}-${d}`).toBe(r.slug)
      }
    }
  })

  it('표 밖의 해는 2월 4일 근사', () => {
    // 2099 = 양띠 해. 2월 3일은 근사 입춘(2/4) 전이라 앞 해(2098, 말).
    expect(findAnimal({ year: 2099, month: 2, day: 3 }, {})).toMatchObject({ slug: 'horse' })
    expect(findAnimal({ year: 2099, month: 2, day: 5 }, {})).toMatchObject({ slug: 'sheep' })
  })

  it('월 · 일 이름표', () => {
    expect(monthDayLabel('1990-02-04', 'en')).toBe('Feb 4')
    expect(monthDayLabel('1990-02-04', 'ko')).toBe('2월 4일')
  })

  it('입춘 날 이름표 — 존마다 날짜가 갈리면 두 날을 잇는다', () => {
    // 1990 입춘 = 2/4 05:14 KST = 2/3 15:14 EST
    expect(NY[1990]).toEqual({ local: '1990-02-03', kst: '1990-02-04' })
    expect(ipchunSpanLabel(NY[1990], 'en')).toBe('Feb 3–4')
    expect(ipchunSpanLabel(NY[1990], 'ko')).toBe('2월 3~4일')
    expect(ipchunSpanLabel({ local: '2001-02-04', kst: '2001-02-04' }, 'en')).toBe('Feb 4')
    expect(ipchunSpanLabel({ local: '2001-02-04', kst: '2001-02-04' }, 'ko')).toBe('2월 4일')
  })
})
