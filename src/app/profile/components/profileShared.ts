// What the parts of the profile page share: the answers of our own routes, and how a date is said.
import { dateWords } from '@/components/personal/birthWords'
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
