'use client'

/**
 * BirthInfo — small helpers for storing the user's birth info in
 * localStorage so they don't have to retype it across services.
 *
 * Used by:
 *   - The home page chat input ("@사주 추가" button)
 *   - The home recommendation chips (deeplinks pre-fill from this)
 *
 * IMPORTANT: this module mirrors every write/clear into the canonical
 * `destinypal_user_profile` storage (see `src/lib/userProfile.ts`) so
 * downstream services (report / saju / astrology / calendar / counselor)
 * pick up the same birth info on first paint without re-prompting.
 * Reads also fall back to `userProfile` when the home key is empty.
 */

import {
  getUserProfile,
  saveUserProfile,
  clearUserProfile,
  type UserProfile,
} from '@/lib/userProfile'
import { isBirthTimeUnknown, resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { resolveBirthTimezoneOnDevice } from '@/lib/datetime/resolveTimezone'
import { getUserTimezone } from '@/lib/saju/timezone'
import { COUNSELOR_DRAFT_PARAM } from '@/lib/counselor/draftParam'

export interface StoredBirthInfo {
  name?: string // 표시 이름 — 운명상담사/타로/궁합에 매핑
  birthDate: string // YYYY-MM-DD
  birthTime: string // HH:MM (a real value — '00:00' means midnight, NOT unknown)
  birthTimeUnknown?: boolean // explicit flag; set only when the user checked "I don't know my time"
  gender: 'male' | 'female'
  city?: string
  // Birth-place coordinates and timezone resolved from the city picker.
  // Downstream services (counselor, calendar, fortune) need these to compute
  // the hour pillar / houses correctly — without them the chain silently
  // falls back to Seoul. Optional because guest users may skip the city.
  latitude?: number
  longitude?: number
  timeZone?: string // IANA tz, e.g. "America/New_York"
  savedAt: string // ISO
}

const KEY = 'destinypal:birthInfo:v1'

function userProfileToBirthInfo(profile: UserProfile): StoredBirthInfo | null {
  if (!profile?.birthDate || !profile?.birthTime) return null
  const gender = profile.gender === 'Male' ? 'male' : profile.gender === 'Female' ? 'female' : null
  if (!gender) return null
  // birthTimeUnknown is intentionally not derived from `birthTime === '00:00'`
  // anymore: midnight is a real birth time, and people born at 자정 were
  // being silently flagged as "time unknown" everywhere downstream. The
  // unknown flag should only flip true when the user explicitly checked
  // the "I don't know my time" toggle (which travels via URL/profile as an
  // explicit boolean, not as a magic sentinel value).
  return {
    name: profile.name || undefined,
    birthDate: profile.birthDate,
    birthTime: profile.birthTime,
    // 캐노니컬 미러가 플래그를 보존했으면 그대로 복원(레거시 항목은 undefined —
    // tri-state 소비처가 '00:00'=미상 휴리스틱으로 폴백).
    birthTimeUnknown: profile.birthTimeUnknown,
    gender,
    city: profile.birthCity || undefined,
    latitude: profile.latitude,
    longitude: profile.longitude,
    timeZone: profile.timezone || undefined,
    savedAt: profile.updatedAt || new Date().toISOString(),
  }
}

function birthInfoToUserProfile(info: StoredBirthInfo): Partial<UserProfile> {
  return {
    name: info.name,
    birthDate: info.birthDate,
    birthTime: info.birthTime,
    // 명시 플래그도 미러 — 이게 빠지면 userProfile 폴백 경로에서 실제 자정
    // 출생('00:00' + false)이 다시 "시간 모름"으로 오분류된다.
    birthTimeUnknown: info.birthTimeUnknown,
    gender: info.gender === 'male' ? 'Male' : 'Female',
    birthCity: info.city,
    latitude: info.latitude,
    longitude: info.longitude,
    timezone: info.timeZone,
  }
}

export function getStoredBirthInfo(): StoredBirthInfo | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as StoredBirthInfo
      if (parsed?.birthDate && parsed?.birthTime && parsed?.gender) return parsed
    }
  } catch {
    // fall through to userProfile fallback
  }
  // Fallback: a downstream service or login sync may have populated
  // userProfile but not the home key — reuse that data so the home
  // shows pre-filled instead of asking again.
  try {
    return userProfileToBirthInfo(getUserProfile())
  } catch {
    return null
  }
}

export function saveBirthInfo(info: Omit<StoredBirthInfo, 'savedAt'>): void {
  if (typeof window === 'undefined') return
  const payload: StoredBirthInfo = { ...info, savedAt: new Date().toISOString() }
  try {
    window.localStorage.setItem(KEY, JSON.stringify(payload))
  } catch {
    // ignore quota errors
  }
  // Mirror to the canonical user profile so all other services see it.
  try {
    saveUserProfile(birthInfoToUserProfile(payload))
  } catch {
    // ignore — userProfile module already swallows storage errors,
    // but we wrap defensively in case it changes shape later.
  }
}

export function clearBirthInfo(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
  try {
    clearUserProfile()
  } catch {
    // ignore
  }
}

/** Build a query string with birth info to deep-link a service prefilled. */
export function buildBirthQuery(info: StoredBirthInfo | null): string {
  if (!info) return ''
  const params = new URLSearchParams()
  if (info.name) params.set('name', info.name)
  params.set('birthDate', info.birthDate)
  params.set('birthTime', info.birthTime)
  params.set('gender', info.gender === 'male' ? 'M' : 'F')
  if (info.city) params.set('birthCity', info.city)
  // tri-state 보존: 명시 boolean 이면 '1'/'0' 로 싣는다 — '0'(앎)이 빠지면
  // 실제 자정 출생('00:00')이 수신측 휴리스틱에서 "시간 모름"으로 오분류된다.
  // 레거시(undefined)는 생략 → 수신측이 휴리스틱으로 판정.
  if (typeof info.birthTimeUnknown === 'boolean')
    params.set('birthTimeUnknown', info.birthTimeUnknown ? '1' : '0')
  // useCounselorData reads sp.lat/sp.lon/sp.timeZone — without these it
  // falls back to Seoul coords + the browser's current tz, so the hour
  // pillar and houses come out wrong for anyone not in Asia/Seoul.
  if (typeof info.latitude === 'number') params.set('lat', String(info.latitude))
  if (typeof info.longitude === 'number') params.set('lon', String(info.longitude))
  if (info.timeZone) params.set('timeZone', info.timeZone)
  return params.toString()
}

/**
 * Birth query for the report/calendar/destiny pages. These read a DIFFERENT
 * param schema than the counselor (`date`/`time`/`lat`/`lng`/`tz` +
 * `gender=male|female`), so buildBirthQuery (counselor schema) must NOT be
 * reused here. Single source for the main screen's links (BandLink) AND the
 * BirthGate redirect so the two can't drift. Empty info → just `lang`.
 */
export function buildReportBirthQuery(info: StoredBirthInfo | null, locale: 'ko' | 'en'): string {
  const p = new URLSearchParams()
  p.set('lang', locale)
  if (info) {
    p.set('date', info.birthDate)
    // 시간 미상 판정은 tri-state SSOT(birthTimeAnchor) — 명시 플래그가 있으면
    // 신뢰(false + '00:00' = 실제 자정 출생 → time 을 싣는다), 레거시(플래그
    // 없음)의 '00:00' 은 미상으로 보고 생략해 정오 앵커로 계산하게 한다.
    const anchor = resolveBirthTimeAnchor(info.birthTime, info.birthTimeUnknown)
    if (!anchor.timeUnknown) p.set('time', anchor.time)
    // 수신측(통합리포트·캘린더)이 '00:00' 을 미상으로 오분류하지 않게 tri-state
    // 플래그도 tu=1|0 으로 싣는다(레거시 링크는 파라미터 없음 → 휴리스틱).
    if (typeof info.birthTimeUnknown === 'boolean') p.set('tu', info.birthTimeUnknown ? '1' : '0')
    if (typeof info.latitude === 'number') p.set('lat', String(info.latitude))
    if (typeof info.longitude === 'number') p.set('lng', String(info.longitude))
    if (info.timeZone) p.set('tz', info.timeZone)
    else if (typeof info.latitude !== 'number' || typeof info.longitude !== 'number') {
      // 출생 도시를 비웠다 — 상담사(useCounselorData)와 같은 폴백(보는 사람 기기 tz)을
      // 링크에 실어, 캘린더가 서울 tz·서울 좌표로 다른 명식을 짓지 않게 한다
      // (감사 consistency-03 · ui-run-06). 좌표는 서버가 그 tz 의 기준점으로 채운다.
      p.set('tz', resolveBirthTimezoneOnDevice({}, getUserTimezone()))
    }
    p.set('gender', info.gender)
    if (info.name) p.set('name', info.name)
    if (info.city) p.set('place', info.city)
  }
  return p.toString()
}

/**
 * Deep-link straight into the counselor chat with birth info + the first
 * question prefilled. We target `/destiny-counselor` directly (NOT the
 * `/destiny-counselor` redirect) because that thin redirect drops `q`,
 * `lat`/`lon` and `timeZone`, so the question never reaches the chat and
 * the reading falls back to Seoul coords. Going direct lets
 * useCounselorData read everything and InitialQuestionSender auto-send the
 * question so the answer appears immediately.
 *
 * mode 'prefill' — 질문을 `?draft=` 로 실어 입력창에만 채운다(자동 전송·크레딧 차감 없음,
 * 사용자가 직접 보낸다). 무료 결과 화면의 '추천 첫 질문' 칩용.
 */
export function buildCounselorHref(
  info: StoredBirthInfo,
  question: string,
  lang: 'en' | 'ko',
  // 메인에서 고른 데이터 소스(사주/점성). 기본 둘 다 → 둘 다일 땐 파라미터 생략
  // (하위호환·URL 깔끔). 한쪽만 끄면 saju=0 / astro=0 으로 실어 보낸다.
  sources?: { saju: boolean; astro: boolean },
  mode: 'send' | 'prefill' = 'send'
): string {
  const params = new URLSearchParams()
  if (info.name) params.set('name', info.name)
  params.set('birthDate', info.birthDate)
  params.set('birthTime', info.birthTime)
  params.set('gender', info.gender === 'male' ? 'M' : 'F')
  // useCounselorData reads `city` (the redirect used to translate birthCity→city).
  if (info.city) params.set('city', info.city)
  // tri-state 보존 — buildBirthQuery 와 동일('0' 이 실제 자정 출생을 지킨다).
  if (typeof info.birthTimeUnknown === 'boolean')
    params.set('birthTimeUnknown', info.birthTimeUnknown ? '1' : '0')
  if (typeof info.latitude === 'number') params.set('lat', String(info.latitude))
  if (typeof info.longitude === 'number') params.set('lon', String(info.longitude))
  if (info.timeZone) params.set('timeZone', info.timeZone)
  params.set('lang', lang)
  if (sources && !sources.saju) params.set('saju', '0')
  if (sources && !sources.astro) params.set('astro', '0')
  const q = question.trim()
  if (q) params.set(mode === 'prefill' ? COUNSELOR_DRAFT_PARAM : 'q', q)
  return `/destiny-counselor?${params.toString()}`
}

// ── 저장된 정보 불러오기 폼 헬퍼 ─────────────────────────────────────────
// BirthInfoModal 과 CompatPersonPickerModal 이 DB 프로필/지인 응답을 폼 상태로
// 옮길 때 똑같이 쓰던 두 함수. 'F'(한 글자) 매칭 누락 같은 회귀가 한쪽에만
// 생기지 않도록 단일 출처로 둔다.

/** 다양한 gender 표기를 폼 상태('male'|'female'|'') 로 정규화. */
export function normGender(g: unknown): 'male' | 'female' | '' {
  const v = String(g ?? '').toLowerCase()
  if (v === 'female' || v === 'f') return 'female'
  if (v === 'male' || v === 'm') return 'male'
  return ''
}

/**
 * birthTime 원본을 폼 상태로. 판정은 tri-state SSOT(isBirthTimeUnknown) —
 * 명시 플래그가 있으면 신뢰(false + '00:00' = 실제 자정 출생으로 시각 유지),
 * 없으면 레거시 휴리스틱(빈값/'00:00' = 시간 모름).
 */
export function timeToState(
  raw: unknown,
  timeUnknownFlag?: boolean | null
): { birthTime: string; timeUnknown: boolean } {
  const t = typeof raw === 'string' ? raw : ''
  const unknown = isBirthTimeUnknown(t, timeUnknownFlag)
  return unknown ? { birthTime: '', timeUnknown: true } : { birthTime: t, timeUnknown: false }
}
