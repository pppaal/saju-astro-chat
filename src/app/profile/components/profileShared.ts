// What the parts of the profile page share: the answers of our own routes, and how a date is said.
import type { SiteLocale } from '@/components/site/links'
import { normalizeGender } from '@/lib/utils/gender'

export interface MeProfile {
  id?: string
  name?: string | null
  email?: string | null
  image?: string | null
  birthDate?: string | null
  birthTime?: string | null
  /** 시각 미상 명시 플래그 — null/미존재 = 레거시('00:00'=미상 휴리스틱 폴백). */
  birthTimeUnknown?: boolean | null
  gender?: string | null
  birthCity?: string | null
  latitude?: number | null
  longitude?: number | null
  tzId?: string | null
}

export interface SavedPerson {
  id: string
  name: string
  relation: string
  birthDate?: string | null
  birthTime?: string | null
  /** 시각 미상 명시 플래그 — null/미존재 = 레거시('00:00'=미상 휴리스틱 폴백). */
  birthTimeUnknown?: boolean | null
  birthCity?: string | null
}

/** Only what the page shows of /api/me/credits. */
export interface CreditsResponse {
  credits: { remaining: number }
}

export interface PurchaseRow {
  id: string
  createdAt: string
  amount: number
  remaining: number
  expiresAt: string
  expired: boolean
  source: string
}

export interface PurchasesResponse {
  purchases: PurchaseRow[]
}

export interface ReferralResponse {
  referralCode: string
  stats: {
    total: number
    completed: number
    pending: number
    creditsEarned: number
  }
  referralUrl: string
}

const dateWords = (locale: SiteLocale) => (locale === 'ko' ? 'ko-KR' : 'en-US')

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

/** The day something happened, in the visitor's own time zone. */
export function shortDay(iso: string | null | undefined, locale: SiteLocale): string {
  const date = new Date(iso ?? '')
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(dateWords(locale), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

/** The server may have 'M', 'F', 'Male' or 'female', depending on when the row was written. */
export function genderOf(stored: string | null | undefined): 'male' | 'female' | '' {
  const gender = normalizeGender(stored)
  return gender === 'male' || gender === 'female' ? gender : ''
}
