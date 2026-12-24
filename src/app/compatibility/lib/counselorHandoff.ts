/**
 * 무료 궁합 결과 → 유료 궁합 상담사 핸드오프.
 *
 * 상담사 페이지(/compatibility/counselor)는 두 사람을 `?persons=` 로 받는다 —
 * 폼·피커·페어 전환이 모두 같은 파라미터로 진입하고, 상담사 자신도 피커 확정 시
 * router.replace 로 URL 에 다시 싣는다. 비-URL 핸드오프(최근 페어 localStorage)는
 * 로그인 사용자의 '최근 채팅 자동 이어보기'에 밀리고 피커를 한 번 더 눌러야 해서,
 * 상담사가 이미 지원하는 `?persons=` 를 그대로 쓴다.
 *
 * 상담사의 파서는 `JSON.parse(decodeURIComponent(searchParams.get('persons')))` —
 * URLSearchParams 가 한 번 디코딩한 값을 한 번 더 디코딩한다. 그래서 값은 두 번
 * 인코딩해 실어야 정확한 역연산이 된다(한 번만 인코딩하면 이름에 '%' 가 들어간
 * 경우 decodeURIComponent 가 URIError 로 터진다). 파서도 여기 두어 상담사 페이지와
 * 이 빌더가 같은 규칙을 쓰게 한다.
 *
 * 개인정보: 이름·생년월일·출생시각·도시·좌표가 URL 에 실린다(상담사 페이지의 기존
 * 설계). 브라우저 방문 기록과, 클라이언트 전환 시 RSC 요청 로그에 남을 수 있다. 외부
 * 분석(GA)으로는 보내지 않는다 — GoogleAnalytics 가 page_path/page_location 에서 `persons`
 * 등 개인 정보 쿼리를 지운다(lib/analytics/redactPageUrl). 링크는 prefetch 하지 않는다.
 */

import { isBirthTimeUnknown } from '@/lib/saju/birthTimeAnchor'
import type { PersonData } from '../counselor/types'

/** 무료 궁합 페이지의 한 사람(폼 상태) — 상담사로 넘길 최소 필드. */
export interface FreeCompatPerson {
  name: string
  birthDate: string
  birthTime: string
  timeUnknown: boolean
  gender: 'male' | 'female' | ''
  city: string
  latitude: number | null
  longitude: number | null
  timeZone: string | null
}

export const COMPAT_COUNSELOR_PATH = '/compatibility/counselor'

/** 무료 페이지 폼 상태 → 상담사 PersonData. 빈 이름은 화면 라벨(A/B)로 채운다. */
export function toCounselorPerson(p: FreeCompatPerson, fallbackName: string): PersonData {
  const timeUnknown = isBirthTimeUnknown(p.birthTime, p.timeUnknown)
  const out: PersonData = {
    name: p.name.trim() || fallbackName,
    date: p.birthDate,
    // 시간 모름(체크했거나 비워 둠)이면 상담사 피커와 같은 '00:00' + 명시 플래그(tri-state) —
    // 상담사가 정오 앵커로 계산한다. 플래그가 false 인 '00:00' 은 실제 자정.
    time: timeUnknown ? '00:00' : p.birthTime,
    timeUnknown,
    city: p.city,
  }
  if (p.latitude != null) out.latitude = p.latitude
  if (p.longitude != null) out.longitude = p.longitude
  if (p.timeZone) out.timeZone = p.timeZone
  // 상담사 PersonData 는 'M' | 'F' 축약형. 미선택이면 생략(상담사 기본값과 동일 처리).
  if (p.gender === 'male') out.gender = 'M'
  else if (p.gender === 'female') out.gender = 'F'
  return out
}

/** `?persons=` 값을 상담사 파서의 정확한 역연산으로 인코딩해 링크를 만든다. */
export function buildCompatCounselorHref(persons: PersonData[]): string {
  if (persons.length < 2) return COMPAT_COUNSELOR_PATH
  const once = encodeURIComponent(JSON.stringify(persons.slice(0, 2)))
  return `${COMPAT_COUNSELOR_PATH}?persons=${encodeURIComponent(once)}`
}

/**
 * 상담사 페이지의 `?persons=` 파서. searchParams.get 결과(이미 한 번 디코딩됨)를 받는다.
 * 잘못된 값이면 throw — 호출부(상담사 initializeData)가 잡아 오류 안내를 띄운다.
 */
export function parseCompatCounselorPersons(param: string): PersonData[] {
  return JSON.parse(decodeURIComponent(param)) as PersonData[]
}
