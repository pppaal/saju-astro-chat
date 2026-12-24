/**
 * 나라 이름 표(한국어 · 영어 전체 이름) — 도시 이름 표(city-names-kr)와 떼어 둔다.
 * 생일 폼은 나라 이름만 쓴다. 한 파일에 있으면 폼이 뜨는 모든 화면(홈 · 캘린더)이 도시 7,611 개 ·
 * 지역 5,060 개의 한국어 이름 표(gzip 약 145 KB)까지 받는다.
 */
import countryNamesKr from './data/country-names-kr.json'

/**
 * Korean translations for countries (ISO 3166-1 alpha-2 codes)
 */
export const COUNTRY_NAME_KR: Record<string, string> = countryNamesKr

/**
 * Full country names for better display
 */
const countryFullNameFallbacks: Record<string, string> = {
  KR: 'South Korea',
  US: 'United States',
  JP: 'Japan',
  CN: 'China',
  GB: 'United Kingdom',
  FR: 'France',
}

const countryDisplayNames =
  typeof Intl !== 'undefined' && 'DisplayNames' in Intl
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null

export const COUNTRY_FULL_NAME: Record<string, string> = Object.fromEntries(
  Object.keys(COUNTRY_NAME_KR).map((code) => [
    code,
    countryFullNameFallbacks[code] ?? countryDisplayNames?.of(code) ?? code,
  ])
)
