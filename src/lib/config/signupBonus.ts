// src/lib/config/signupBonus.ts
//
// 가입 보너스 — 노출 카피(로그인 모달·가격 안내)용 숫자. 클라이언트 번들 안전한 순수 상수.
//
// 액수의 SSOT 는 src/lib/credits/creditService.ts 의 SIGNUP_BONUS 다. 그 파일은 prisma 를
// import 해 클라에서 못 읽으므로 액수만 여기 거울로 두고, tests/lib/config/signupBonus.test.ts
// 가 두 값이 같은지 대조한다. 기한은 creditValidity.ts 한 곳에서 온다(지급 코드도 거기서 읽는다).

import { FREE_CREDIT_VALIDITY_DAYS } from './creditValidity'

/** 신규 가입 시 1회 지급되는 크레딧. */
export const SIGNUP_BONUS_CREDITS = 5

/** 가입 보너스 크레딧의 유효 기간(일) — 지급 시점부터. */
export const SIGNUP_BONUS_VALID_DAYS = FREE_CREDIT_VALIDITY_DAYS
