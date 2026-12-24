// src/lib/calendar-engine/profileBirth.ts
//
// 저장된 프로필 행(UserProfile) → 캘린더 엔진 본명 입력(BuildContextInput) — 단일 규칙.
//
// 웹 캘린더(loadTierData.loadSessionBirth)와 "오늘의 큰 날" 푸시(cron/keyday-push)가
// 같은 함수를 쓴다. 예전엔 푸시가 프로필의 원시 birthTime 을 그대로 넣어, 시간 미상
// 사용자는 웹(정오 앵커 + 삼주 + placeUnreliable)과 다른 본명·birthKey 로 푸시를
// 판정했다(엔진 감사 F1). 이제 시간 미상 판정·정오 앵커·성별 정규화가 한 곳에서
// 나오므로 두 경로의 birthKey(persistence.birthKeyFor)가 같다.
//
// 순수 함수 — DB·시계를 읽지 않는다.

import { resolveBirthTimezoneStrict } from '@/lib/datetime/resolveTimezone'
import { resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { defaultLatitudeFor, defaultLongitudeFor } from '@/lib/saju/timezone'
import { normalizeGender } from '@/lib/utils/gender'
import type { BuildContextInput } from './context/build'

/** 본명 판정에 필요한 프로필 열 — prisma UserProfile select 와 같은 이름. */
export interface CalendarProfileRow {
  birthDate: string | null
  birthTime: string | null
  /** 명시 "시간 모름" 플래그. NULL = 레거시 행('00:00'=미상 휴리스틱, birthTimeAnchor). */
  birthTimeUnknown?: boolean | null
  gender: string | null
  latitude: number | null
  longitude: number | null
  tzId: string | null
}

/** 캘린더 엔진 본명 입력 — 시간 미상이면 birthTime 은 정오 앵커, birthTimeUnknown=true. */
export type CalendarBirth = Required<
  Pick<
    BuildContextInput,
    'birthDate' | 'birthTime' | 'gender' | 'latitude' | 'longitude' | 'timeZone'
  >
> &
  Pick<BuildContextInput, 'birthTimeUnknown' | 'birthCityUnknown'>

/**
 * 프로필 → 본명 입력. 손님이 쓰는 주소(loadTierData.parseBirthOverrideQuery)와 같은 규칙이라, 로그인
 * 전후가 같은 달 · 같은 저장 키를 본다. 생년월일이나 출생 타임존을 모르면 null(달력이 묻는다).
 *
 * - 시간: resolveBirthTimeAnchor(tri-state) — 플래그 true 또는 시각 NULL(폼의 '시간 모름') = 미상,
 *   플래그 NULL 이면 '00:00' = 미상(레거시 행), false 면 '00:00' 도 실제 자정 출생. 빈 문자열은
 *   우리 저장 경로가 만들지 않는 값이라 예전처럼 본명 없음.
 * - 출생 타임존: 저장된 tz → 좌표의 tz. 둘 다 없으면 null(서울로 지어내지 않는다).
 * - 출생지: 좌표가 없으면 그 타임존의 기준점 + birthCityUnknown. 좌표가 있으면 표시하지 않는다.
 * - 성별: 엔진은 이분 성별만 받는다 — female 로 읽히는 값만 female, 나머지는 male. 다만 시각 · 좌표
 *   · tz 중 하나가 없어 예전에 물었던 프로필은, 성별까지 모르면 계속 묻는다(남성 기본값을 넓히지 않는다).
 */
export function profileToCalendarBirth(
  profile: CalendarProfileRow | null | undefined
): CalendarBirth | null {
  if (!profile?.birthDate || profile.birthTime === '') return null
  const { latitude, longitude } = profile
  const hasCoords = typeof latitude === 'number' && typeof longitude === 'number'
  const zone = resolveBirthTimezoneStrict({ timezone: profile.tzId, latitude, longitude })
  if (!zone) return null
  const gender = normalizeGender(profile.gender)
  const complete = !!profile.birthTime && hasCoords && !!profile.tzId
  if (!complete && gender !== 'male' && gender !== 'female') return null
  const anchor = resolveBirthTimeAnchor(profile.birthTime, profile.birthTimeUnknown)
  return {
    birthDate: profile.birthDate,
    birthTime: anchor.time,
    gender: gender === 'female' ? 'female' : 'male',
    latitude: hasCoords ? latitude : defaultLatitudeFor(zone.timeZone),
    longitude: hasCoords ? longitude : defaultLongitudeFor(zone.timeZone),
    timeZone: zone.timeZone,
    birthTimeUnknown: anchor.timeUnknown,
    ...(hasCoords ? {} : { birthCityUnknown: true }),
  }
}
