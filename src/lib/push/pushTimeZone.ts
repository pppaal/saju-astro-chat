// src/lib/push/pushTimeZone.ts
//
// 푸시 "오늘" 의 기준 타임존 — 수신자의 저장된 타임존(프로필 tzId)이 쓸 수 있으면
// 그것, 없거나 깨졌으면 수신 언어의 기본 존. 영어(미국 대상)는 America/New_York,
// 한국어는 Asia/Seoul. 예전엔 언어와 무관하게 Asia/Seoul 로 떨어져, 타임존 없는
// 미국 사용자가 22:00 UTC(= 미국 오후) 발송에서 "한국 날짜 = 다음 날" 운세를 받았다.
//
// 순수 함수(시계 안 읽음). 로케일은 호출부가 enabledLocale() 을 거쳐 넘긴다.

import { isValidTimeZone } from '@/lib/datetime/timezone'

/** EN(미국) 수신자 기본 존. */
export const PUSH_DEFAULT_TIME_ZONE_EN = 'America/New_York'
/** KO 수신자 기본 존. */
export const PUSH_DEFAULT_TIME_ZONE_KO = 'Asia/Seoul'

/** 저장된 타임존이 쓸 수 있으면 그것, 아니면 로케일 기본 존. */
export function pushLocalTimeZone(stored: string | null | undefined, locale: 'ko' | 'en'): string {
  if (isValidTimeZone(stored)) return stored as string
  return locale === 'ko' ? PUSH_DEFAULT_TIME_ZONE_KO : PUSH_DEFAULT_TIME_ZONE_EN
}
