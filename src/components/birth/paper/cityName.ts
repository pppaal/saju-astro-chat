import type { SiteLocale } from '@/components/site/links'

// The same names as src/lib/cities/formatter gives, which brings the Korean names of thousands of
// cities along (85 kB). A picked city already has its Korean name from the server.

interface NamedCity {
  name: string
  /** Two letters. */
  country: string
  nameKr?: string
  countryKr?: string
}

/** "new york": "New York". */
const titled = (name: string) =>
  name.toLowerCase().replace(/(^| )[^ ]/g, (start) => start.toUpperCase())

const inEnglish = (name: string, country: string) =>
  `${titled(name)}, ${new Intl.DisplayNames(['en'], { type: 'region' }).of(country.toUpperCase())}`

/** A picked city as every form of the site stores it: "Austin, United States". */
export function cityOf(hit: NamedCity, locale: SiteLocale): string {
  const { country, countryKr } = hit
  const name = hit.nameKr ?? titled(hit.name)
  if (locale === 'ko' && country === 'KR') return name
  if (locale === 'ko' && (hit.nameKr || countryKr)) return `${name}, ${countryKr ?? country}`
  return inEnglish(hit.name, country)
}

/**
 * A stored city for the form. Older ones end in the two letters of their country. Without a place on
 * the map somebody typed those letters: "Los Angeles, CA" is not in Canada.
 */
export function storedCity(city: string | null | undefined, placed: boolean): string {
  const text = city?.trim() ?? ''
  const [, name, country] = /^([^,]+), ?([a-z]{2})$/i.exec(text) ?? []
  return placed && name && country ? inEnglish(name, country) : text
}
