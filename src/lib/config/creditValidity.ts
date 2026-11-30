// src/lib/config/creditValidity.ts
// 크레딧 유효기간 SSOT — owner decision 23 (O4, 2026-11-30): 구매 크레딧 12개월, 무료 크레딧 90일.
//
// BonusCreditPurchase.expiresAt 은 lot 을 만드는 순간 한 번 정해지고 이후 바뀌지 않는다. 여기 값을
// 바꾸면 **그 뒤 새로 만들어지는 lot 에만** 적용된다 — 이미 지급된 lot 의 expiresAt 은 마이그레이션·
// 연장하지 않는다(소급 없음, docs/architecture/credits.md).
//
// import 가 하나도 없는 모듈이다 — 가격·FAQ·약관·프로필 카피(클라이언트 컴포넌트)가 Prisma/pg 를
// 끌어오지 않고 같은 숫자를 읽게. 카피는 숫자를 박지 말고 여기서 파생한다(JSON 로케일 문자열은
// tests/content/content-consistency.test.ts 가 이 상수에 고정한다).

/** 구매 크레딧(결제한 유료 팩 전부, 첫구매 스타터 포함) — 구매 시각부터 달력 12개월. */
export const PURCHASED_CREDIT_VALIDITY_MONTHS = 12

/** 무료 크레딧(가입 보너스) — 지급 시각부터 90일(고정 일수). */
export const FREE_CREDIT_VALIDITY_DAYS = 90

/**
 * 자동·운영 무료 지급(추천 보상 source='referral', 어드민 source='gift' | 'promotion') — 지급
 * 시각부터 달력 3개월. O4 이전 값을 그대로 둔다(≈90일, 달에 따라 89–92일). 이것을
 * FREE_CREDIT_VALIDITY_DAYS 로 맞출지는 owner 질문으로 남아 있다.
 */
export const BONUS_GRANT_VALIDITY_MONTHS = 3

/**
 * O4 전환일(YYYY-MM-DD) — 이 날 이전에 산 팩은 지급 때 정해진 옛 만료일(구매일 + 3개월)을
 * 그대로 따른다(소급 연장 없음). 약관·환불 정책의 전환 문구가 이 값을 쓰고, 두 페이지의
 * EFFECTIVE_DATE 는 이 날 이후여야 한다(tests/content/content-consistency.test.ts).
 * **릴리스 때 실제 배포일로 맞춘다** — 코드는 배포 시점부터 12개월을 주므로 이 날짜가 곧 배포일이다.
 */
export const PURCHASED_CREDIT_VALIDITY_SINCE = '2026-12-01'

/** O4 이전 구매 팩의 유효기간(달력 3개월) — 전환 문구용 과거 값, 바뀌지 않는다. */
export const LEGACY_PURCHASED_CREDIT_VALIDITY_MONTHS = 3

const DAY_MS = 86_400_000

/** BonusCreditPurchase.source 값 — 지급 경로. */
export type CreditGrantSource = 'purchase' | 'signup' | 'referral' | 'promotion' | 'gift'

/**
 * 달력 개월 더하기 — 복사본에 `setMonth` 를 적용한다(입력 Date 는 바꾸지 않음). 서버 로컬 시각
 * 기준이며, 말일이 없는 달로 넘어가면 JS Date 규칙대로 다음 달로 굴러간다:
 * 2027-01-31 + 12개월 = 2028-01-31, 2028-02-29 + 12개월 = 2029-03-01.
 */
export function addCalendarMonths(from: Date, months: number): Date {
  const d = new Date(from)
  d.setMonth(d.getMonth() + months)
  return d
}

/** 지급 경로별 새 lot 의 만료 시각. `grantedAt` 은 호출부가 넘기는 '지금'. */
export function creditExpiresAt(source: CreditGrantSource, grantedAt: Date): Date {
  switch (source) {
    case 'purchase':
      return addCalendarMonths(grantedAt, PURCHASED_CREDIT_VALIDITY_MONTHS)
    case 'signup':
      return new Date(grantedAt.getTime() + FREE_CREDIT_VALIDITY_DAYS * DAY_MS)
    case 'referral':
    case 'promotion':
    case 'gift':
      return addCalendarMonths(grantedAt, BONUS_GRANT_VALIDITY_MONTHS)
  }
}
