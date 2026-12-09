/**
 * 출생 "시간 모름" 규약 SSOT — 시간 미상이면 계산 앵커를 정오(12:00)로.
 *
 * 왜 정오인가: 절입일엔 앵커 시각이 절입 전/후를 갈라 월주(입춘이면 년주)가
 * 달라진다 — 년·월주는 생 UT 출생 instant 와 절입 instant 비교(OD-1, CONVENTIONS
 * §2)라 자정 앵커는 대개 절입 전으로 떨어진다. 일주는 子初換日(평균태양시 23:00 경계, §1)이고
 * 정오 앵커는 보정 ±4시간 안이라 그 경계에 닿지 않아 앵커와 무관하다. 정오는 하루의 중간값이자
 * ASC/하우스 범위의 중간값인 안정 앵커다. 통합 리포트가 먼저 쓰던 규약(integrated-report/page.tsx)을
 * 전 서비스 표준으로 올린 것 — 예전엔 궁합/운명상담사/캘린더 세션 경로가 '00:00'
 * 앵커를 써서 같은 사람의 일주가 화면마다 달랐다.
 *
 * 미상 판정은 3-상태(tri-state)다:
 *   - flag === true  → 미상 (사용자가 "시간 모름" 체크 — 시각이 남아 있어도 미상 우선)
 *   - flag === false → 앎   ('00:00' 도 실제 자정 출생으로 신뢰. 단 빈 시각은 미상)
 *   - flag 미지정    → 레거시 휴리스틱: 빈 값 / '00:00' 은 미상
 * '00:00'=미상 휴리스틱이 남는 이유: 플래그가 저장되기 전의 레거시 데이터
 * (옛 프로필 행·옛 딥링크·recentPairs)는 '00:00' 이 미상 표기였기 때문.
 * 새 저장 경로(프로필/지인 DB의 birthTimeUnknown 컬럼, 폼 상태)는 플래그를
 * 끝까지 보존하므로 실제 자정 출생자가 미상으로 오분류되지 않는다.
 *
 * 시주/ASC/MC/하우스 마스킹은 각 서피스의 timeUnknown 플래그가 담당한다. 이
 * 헬퍼는 년·월·일주(및 점성 행성 위치)가 올바른 날짜에서 계산되게 하는 앵커만
 * 책임진다.
 */
export const TIME_UNKNOWN_ANCHOR = '12:00'

export interface BirthTimeAnchor {
  /** 엔진에 넣을 계산 앵커 (HH:MM). 미상이면 TIME_UNKNOWN_ANCHOR(정오). */
  time: string
  /** 시간 미상 여부 — 시주/ASC/MC/하우스 마스킹 플래그로 그대로 쓴다. */
  timeUnknown: boolean
}

/**
 * 시간 미상 판정(tri-state). flag 가 명시 boolean 이면 그대로 신뢰하고
 * (false + '00:00' = 실제 자정 출생), 미지정(null/undefined)이면 레거시
 * 휴리스틱('00:00'/빈 값 = 미상)으로 폴백한다. 빈 시각은 플래그와 무관하게 미상.
 */
export function isBirthTimeUnknown(
  time: string | null | undefined,
  timeUnknownFlag?: boolean | null
): boolean {
  const t = typeof time === 'string' ? time.trim() : ''
  if (!t) return true
  if (timeUnknownFlag === true) return true
  if (timeUnknownFlag === false) return false
  return t === '00:00'
}

/**
 * 출생 시각 입력 + (선택) 명시적 미상 플래그 → 계산 앵커.
 * 미상이면 정오 앵커, 아니면 입력 시각 그대로.
 */
export function resolveBirthTimeAnchor(
  time: string | null | undefined,
  timeUnknownFlag?: boolean | null
): BirthTimeAnchor {
  const unknown = isBirthTimeUnknown(time, timeUnknownFlag)
  return { time: unknown ? TIME_UNKNOWN_ANCHOR : (time as string).trim(), timeUnknown: unknown }
}

/**
 * 계산 진입점(사주·점성 facts·캘린더·리포트)용 앵커 — 명시 미상 플래그(true)거나 시각이
 * 비었으면 정오 앵커, 아니면 입력 시각 그대로. 레거시 '00:00'=미상 휴리스틱은 쓰지 않는다
 * (그 판정은 입력 경계의 resolveBirthTimeAnchor 가 이미 했고, 여기 오는 '00:00' 은 실제
 * 자정 출생일 수 있다). 미상이면 남아 있는 시각 문자열('03:00' 등)이 행성 위치·차트 날짜를
 * 움직이지 않게 한다 — collectSajuFacts 의 년·월·일주와 같은 규칙(CONVENTIONS §5).
 */
export function astroAnchorTime(
  time: string | null | undefined,
  timeUnknownFlag?: boolean | null
): string {
  const t = typeof time === 'string' ? time.trim() : ''
  return timeUnknownFlag === true || !t ? TIME_UNKNOWN_ANCHOR : t
}
