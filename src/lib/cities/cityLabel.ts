/**
 * 도시 한 줄 이름 — 표시 규칙은 여기 한 곳. 한국어 도시 이름은 부르는 쪽이 넘긴다:
 *   - formatter.formatCityForDropdown: 도시 이름 표에서 찾는다(서버 · 프로필 · 궁합).
 *   - formatPickedCity: /api/cities 가 같은 표에서 찾아 실어 준 nameKr 을 쓴다(생일 폼 — 표를 받지 않는다).
 *
 * Display rules:
 *   KO locale, Korean city (country code KR) → just the city name
 *     (e.g. "서울", "부산", "대전") — country is redundant for the
 *     Korean reader
 *   KO locale, foreign city → "{cityKr}, {countryKr}"
 *     (e.g. "도쿄, 일본", "파리, 프랑스")
 *   EN locale → "{City}, {Country full}" for every city
 *     (e.g. "Seoul, Korea", "Tokyo, Japan", "Paris, France")
 */
import { COUNTRY_FULL_NAME, COUNTRY_NAME_KR } from './countryNames'

/**
 * Capitalize each word in a string
 */
export function capitalizeWords(str: string): string {
  return str
    .toLowerCase()
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

/** cityName 은 capitalizeWords 를 거친 이름, cityKr 은 그 이름의 한국어(없으면 undefined). */
export function cityLabel(
  cityName: string,
  countryCode: string,
  locale: 'ko' | 'en',
  cityKr: string | undefined
): string {
  const country = countryCode.toUpperCase()

  if (locale === 'ko') {
    const countryKr = COUNTRY_NAME_KR[country]

    // Korean city for a Korean reader — show city only.
    if (country === 'KR') {
      return cityKr || cityName
    }

    if (cityKr && countryKr) {
      return `${cityKr}, ${countryKr}`
    } else if (cityKr) {
      return `${cityKr}, ${country}`
    } else if (countryKr) {
      return `${cityName}, ${countryKr}`
    }
  }

  const countryDisplay = COUNTRY_FULL_NAME[country] || country
  return `${cityName}, ${countryDisplay}`
}

/** 도시 목록(/api/cities)에서 고른 도시의 이름 — formatCityForDropdown 과 같은 글자. */
export function formatPickedCity(
  hit: { name: string; country: string; nameKr?: string },
  locale: 'ko' | 'en' = 'en'
): string {
  return cityLabel(capitalizeWords(hit.name), hit.country, locale, hit.nameKr)
}
