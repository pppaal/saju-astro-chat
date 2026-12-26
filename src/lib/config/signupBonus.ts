// src/lib/config/signupBonus.ts
//
// 가입 보너스 — 노출 카피(로그인 모달·가격 안내)용 숫자. 클라이언트 번들 안전한 순수 상수.
//
// 지급 SSOT 는 src/lib/credits/creditService.ts 다: SIGNUP_BONUS(액수)와 가입 보너스
// BonusCreditPurchase 의 expiresAt(지급 시점 + 90일). 그 파일은 prisma 를 import 해 클라에서
// 못 읽으므로 숫자만 여기 거울로 둔다. 지급 로직은 이 파일을 읽지 않는다(돈 코드 무변경).
// tests/lib/config/signupBonus.test.ts 가 두 파일의 값이 같은지 대조한다 — 액수나 기한을
// 바꾸면 그 테스트가 깨져 카피도 같이 고치게 된다.

/** 신규 가입 시 1회 지급되는 크레딧. */
export const SIGNUP_BONUS_CREDITS = 6

/** 가입 보너스 크레딧의 유효 기간(일) — 지급 시점부터. */
export const SIGNUP_BONUS_VALID_DAYS = 90

/** 가입 보너스로 상담 질문을 몇 번 할 수 있는지 — 질문 하나에 드는 크레딧(creditCosts.ts)을 넘긴다. */
export const signupQuestions = (questionCost: number): number =>
  Math.floor(SIGNUP_BONUS_CREDITS / questionCost)
