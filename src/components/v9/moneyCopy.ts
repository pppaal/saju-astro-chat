/**
 * v9 결제 경로 공용 문구 — 잔액 칩(BalanceChip) · 팩 한 줄(PackRow)이 함께 쓴다(S1b). 모든 문구는
 * ko/en 한 쌍(Bi). 영어 쪽에 한글을 넣지 않는다. 숫자는 문구에 적지 않고 자리표시자로만 받는다 —
 * 팩 크기 · 가격은 pricing.ts(→ lib/payments/packMath), 가입 보너스는 creditService 의 SIGNUP_BONUS.
 *
 * ko 문구는 구현자 초안이다(결정 6) — PR 본문에 원어민 검토용으로 적는다.
 */

import type { SIGNUP_BONUS } from '@/lib/credits/creditService'
import type { CREDIT_COSTS } from '@/lib/config/creditCosts'
import type { CreditPackType } from '@/lib/config/pricing'
import type { Bi } from './v9Copy'

/**
 * 가입 보너스 크레딧 — 실제 지급량은 creditService 의 SIGNUP_BONUS 가 SSOT. creditService 는
 * Prisma · pg 를 끌고 오므로 클라이언트 부품이 값으로 import 하면 번들 경계가 샌다. 그래서 타입만
 * 가져와 리터럴 타입으로 묶는다(lib/counselor/errorMessage 와 같은 방식) — 서버 상수가 바뀌면
 * 여기서 tsc 가 실패한다.
 */
export const SIGNUP_BONUS_CREDITS: typeof SIGNUP_BONUS = 5

/**
 * '5장 스프레드(five-card)' 라는 말이 기대는 수 — creditCosts 의 largeSpreadMinCards. 문구가 '5' 를
 * 글자로 품고 있으니(five-card) 같은 방식으로 묶는다: 정책이 바뀌면 tsc 가 문구를 다시 보게 한다.
 */
export const LARGE_SPREAD_CARDS: typeof CREDIT_COSTS.tarotReading.largeSpreadMinCards = 5

/** 팩 이름 — ko 는 /success 팩 라벨(misc.json success.packs)과 같다. */
export const PACK_NAME: Record<CreditPackType, Bi> = {
  starter: { ko: '스타터', en: 'Starter' },
  mini: { ko: '미니', en: 'Mini' },
  standard: { ko: '스탠다드', en: 'Standard' },
  plus: { ko: '플러스', en: 'Plus' },
  mega: { ko: '메가', en: 'Mega' },
  ultimate: { ko: '얼티밋', en: 'Ultimate' },
}

/**
 * 팩 한 줄. '{price}' 형식화된 가격, '{credits}' 크레딧 수, '{q}' 질문 수, '{s}' 5장 스프레드 수.
 * 'Recommended' 는 결정 23 의 말 그대로 — 'Best value' 금지(Ultimate 가 크레딧당 더 싸다).
 */
export const PACK = {
  /** 큰 숫자 아래 mono 라벨. */
  credits: { ko: '크레딧', en: 'Credits' },
  recommended: { ko: '추천', en: 'Recommended' },
  /** 첫 구매 한정 표지 — 'First purchase · once'. */
  firstPurchase: { ko: '첫 구매', en: 'First purchase' },
  once: { ko: '한 번만', en: 'once' },
  buy: { ko: '구매', en: 'Buy' },
  perQuestion: { ko: '질문당 약 {price}', en: '≈ {price} / question' },
  /** 요금제 줄(Pricing9) — 근사 기호와 가운뎃점. */
  outcome: {
    ko: '질문 약 {q}번 · 또는 5장 스프레드 {s}번',
    en: '≈ {q} questions · or {s} five-card spreads',
  },
  /** 충전 시트의 고르는 줄(TopUp9 · 브리프 §3.1) — 정확한 수와 대시. */
  outcomeExact: {
    ko: '질문 {q}번 — 또는 5장 스프레드 {s}번',
    en: '{q} questions — or {s} five-card spreads',
  },
  /** 세금 별도 결제(taxBehavior exclusive)일 때만 가격 옆에(브리프 §3.1 · §3.5). */
  taxExclusive: { ko: '+ 세금 별도', en: '+ tax where applicable' },
  /** 구매 버튼의 스크린 리더 이름 — 'Buy 70 credits for $19.99'. */
  buyAria: { ko: '{credits}크레딧 {price}에 구매', en: 'Buy {credits} credits for {price}' },
  /** 고르는 줄(라디오)의 이름. */
  selectAria: { ko: '{credits}크레딧 {price}', en: '{credits} credits for {price}' },
  selectAriaRecommended: {
    ko: '{credits}크레딧 {price}, 추천',
    en: '{credits} credits for {price}, recommended',
  },
  selectAriaFirst: {
    ko: '{credits}크레딧 {price}, 첫 구매 한정',
    en: '{credits} credits for {price}, first purchase only',
  },
} as const satisfies Record<string, Bi>

/**
 * 잔액 칩. '{n}' 크레딧 수. 화면 글자는 mono 대문자(CSS) — '12 CREDITS' · '2 LEFT' · 'TOP UP' ·
 * '5 FREE · SIGN IN'. 스크린 리더 이름은 시안 Counselor9 의 chipLabel 그대로.
 */
export const BALANCE = {
  credits: { ko: '크레딧', en: 'credits' },
  left: { ko: '남음', en: 'left' },
  topUp: { ko: '충전', en: 'Top up' },
  guest: { ko: '무료 {n} · 로그인', en: '{n} free · Sign in' },
  ariaMany: { ko: '크레딧 {n}개 남음. 충전하기', en: '{n} credits left. Top up' },
  ariaOne: { ko: '크레딧 {n}개 남음. 충전하기', en: '{n} credit left. Top up' },
  ariaZero: { ko: '남은 크레딧 없음. 충전하기', en: 'No credits left. Top up' },
  ariaGuest: { ko: '로그인하면 무료 크레딧 {n}개', en: 'Sign in for {n} free credits' },
} as const satisfies Record<string, Bi>
