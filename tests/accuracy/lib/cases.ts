/**
 * The six counselor reference cases (synthetic births) and the pinned instant.
 *
 * A Seoul, time known · B3 Los Angeles, city unknown · C Seoul, time unknown (1988 DST) ·
 * D Seoul 23:59 on 12-31 (late 子 hour) · P1 compat Seoul + Busan · P2 compat LA (time and
 * city unknown) + London. Shared with the timing harness (same file).
 */
import * as fs from 'node:fs'
import * as path from 'node:path'
import { REPO_ROOT } from './gates'

export interface DestinyCaseBody {
  birthDate: string
  birthTime?: string
  birthTimeUnknown: boolean
  gender: 'male' | 'female'
  latitude?: number
  longitude?: number
  timezone: string
  userTimezone: string
  birthCityUnknown: boolean
}

export interface CompatPerson {
  date: string
  time: string
  timeUnknown: boolean
  gender: 'M' | 'F'
  city: string
  latitude?: number
  longitude?: number
  timeZone: string
  relation?: string
}

export interface CounselorCases {
  pinnedNow: string
  lang: 'en' | 'ko'
  sources: { saju: boolean; astro: boolean }
  destiny: Record<string, { desc: string; body: DestinyCaseBody }>
  compat: Record<string, { desc: string; userTimezone: string; persons: CompatPerson[] }>
}

export const CASES: CounselorCases = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, 'tests/fixtures/counselor/cases.json'), 'utf8')
)

export const PINNED_NOW = new Date(CASES.pinnedNow)
/** The viewer day at the pinned instant in Asia/Seoul (also in Los Angeles: 2026-12-06 19:00). */
export const VIEWER_DAY_SEOUL = '2026-12-07'

export const DESTINY_IDS = Object.keys(CASES.destiny)
export const COMPAT_IDS = Object.keys(CASES.compat)
