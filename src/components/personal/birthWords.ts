import type { SiteLocale } from '@/components/site/links'

export const dateWords = (locale: SiteLocale) => (locale === 'ko' ? 'ko-KR' : 'en-US')

/** '1990-03-14' is "March 14, 1990" everywhere on earth, so it never passes through a time zone. */
export function birthDay(iso: string, locale: SiteLocale): string {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) ?? []
  if (!year) return iso
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).toLocaleDateString(
    dateWords(locale),
    { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }
  )
}

/** '14:05' is "2:05 PM" for an American, and stays 14:05 in Korean. */
export function clock(time: string, locale: SiteLocale): string {
  const [, hour, minute] = /^(\d{1,2}):(\d{2})/.exec(time.trim()) ?? []
  if (locale === 'ko' || !hour) return time
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? 'AM' : 'PM'}`
}
