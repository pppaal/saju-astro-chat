// src/lib/cities/formatter.ts
// Lookup tables extracted to ./lookups.ts for tree-shaking and code splitting

import { CITY_NAME_KR, COUNTRY_NAME_KR, COUNTRY_FULL_NAME } from './lookups';
import { capitalizeWords, cityLabel } from './cityLabel';

export {   COUNTRY_FULL_NAME };

export interface CityFormatOptions {
  locale?: 'ko' | 'en';
  style?: 'short' | 'full';
}

/**
 * Format city name for display
 */
export function formatCityName(
  cityName: string,
  countryCode?: string,
  options: CityFormatOptions = {}
): string {
  const { locale = 'en', style = 'short' } = options;

  let city = cityName;
  let country = countryCode;

  if (!country && cityName.includes(',')) {
    const parts = cityName.split(',').map(p => p.trim());
    city = parts[0];
    country = parts[1]?.toUpperCase();
  }

  city = capitalizeWords(city);

  if (locale === 'ko') {
    const cityKr = CITY_NAME_KR[city] || city;
    const countryKr = country ? COUNTRY_NAME_KR[country.toUpperCase()] || country : '';
    return countryKr ? `${cityKr}, ${countryKr}` : cityKr;
  }

  const countryDisplay = country
    ? (style === 'full' ? COUNTRY_FULL_NAME[country.toUpperCase()] || country : country)
    : '';

  return countryDisplay ? `${city}, ${countryDisplay}` : city;
}

/**
 * Format city for dropdown display (rules: cityLabel.ts).
 */
export function formatCityForDropdown(
  cityName: string,
  countryCode: string,
  locale: 'ko' | 'en' = 'en'
): string {
  const city = capitalizeWords(cityName);
  return cityLabel(city, countryCode, locale, CITY_NAME_KR[city]);
}

function hasHangul(value: string): boolean {
  return /[\u3131-\u314e\u314f-\u3163\uac00-\ud7a3]/.test(value);
}

function resolveCountryCode(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (trimmed.length === 2) return trimmed.toUpperCase();
  const lower = trimmed.toLowerCase();
  const found = Object.entries(COUNTRY_FULL_NAME).find(
    ([, full]) => full.toLowerCase() === lower
  );
  return found?.[0];
}

/**
 * Localize a stored city string (e.g. "Seoul, KR") for UI display.
 * Mirrors formatCityForDropdown rules so saved cities render consistently.
 */
export function localizeStoredCity(
  cityRaw: string | null | undefined,
  locale: 'ko' | 'en' = 'en'
): string {
  const value = String(cityRaw || '').trim();
  if (!value) return '';

  const parts = value.split(',').map((part) => part.trim()).filter(Boolean);
  const cityPart = parts[0] || value;
  const countryCode = resolveCountryCode(parts[1]);

  if (countryCode) {
    return formatCityForDropdown(cityPart, countryCode, locale);
  }

  if (locale === 'ko') {
    if (hasHangul(value)) return value;
    const cityKr = getCityNameInKorean(cityPart);
    return cityKr || cityPart;
  }
  return value;
}

/**
 * Get city name in Korean (for search)
 */
export function getCityNameInKorean(cityName: string): string | null {
  const city = capitalizeWords(cityName);
  return CITY_NAME_KR[city] || null;
}

/**
 * Get country name in Korean (for search)
 */
export function getCountryNameInKorean(countryCode: string): string | null {
  const code = countryCode.toUpperCase();
  return COUNTRY_NAME_KR[code] || null;
}

/**
 * Reverse lookup: Get English city name from Korean name
 */
export function getCityNameFromKorean(koreanName: string): string | null {
  for (const [eng, kor] of Object.entries(CITY_NAME_KR)) {
    if (kor === koreanName) {
      return eng;
    }
  }
  return null;
}
