---
title: 크레딧 & 비용 (Credits)
tags: [architecture, credits]
status: living
---

# 💳 크레딧 & 비용 (Credits)

모든 AI 리딩은 크레딧을 소비합니다. 게이트는 `checkAndConsumeCredits` /
`checkCreditsOnly` ([`src/lib/credits/withCredits.ts`](../../src/lib/credits/withCredits.ts)),
환불은 `refundCreditsOnce` (멱등).

## 크레딧 유효기간

**원천:** [`src/lib/config/creditValidity.ts`](../../src/lib/config/creditValidity.ts) —
owner decision 23 (O4, 2026-11-30). 지급 경로는 `addBonusCredits` / `initializeUserCredits`
([`src/lib/credits/creditService.ts`](../../src/lib/credits/creditService.ts)) 두 곳뿐이다.

| 지급 경로 (`BonusCreditPurchase.source`)                                     | 유효기간 | 계산                                            |
| ---------------------------------------------------------------------------- | -------- | ----------------------------------------------- |
| `purchase` — 결제한 유료 팩 전부(첫구매 스타터 포함), webhook·reconcile 지급 | 12개월   | 지급 시각 + 달력 12개월 (`setMonth`, 서버 로컬) |
| `signup` — 가입 보너스                                                       | 90일     | 지급 시각 + 90 × 24시간                         |
| `referral` · `promotion` · `gift` — 추천 보상 · 어드민 지급                  | 3개월    | 지급 시각 + 달력 3개월 (O4 이전 값 그대로 유지) |

- 만료 시각은 lot(`BonusCreditPurchase` 행)을 만들 때 한 번 정해진다. **12개월은 O4 배포 뒤
  새로 생기는 구매 lot 에만 적용된다** — 그 전에 지급된 lot(3개월짜리 구매분 포함)은
  마이그레이션·연장하지 않는다. reconcile(어드민·스크립트) 재지급은 재지급 시각 기준이다.
  약관·환불 정책은 이 전환을 `PURCHASED_CREDIT_VALIDITY_SINCE` 날짜로 밝히고(그 전 구매 팩은
  구매 내역의 만료일, 즉 구매일 + 3개월), 가격·FAQ·프로필 카피는 "새로 구매한 팩" 으로 한정한다.
  **이 날짜와 두 정책 페이지의 `EFFECTIVE_DATE` 는 릴리스 때 실제 배포일로 맞춘다.**
- 달력 개월의 말일 넘침은 JS `Date` 규칙을 따른다: 2028-02-29 구매 → 2029-03-01 만료.
- 소비 코드(FIFO, `expiresAt` 오름차순)·만료 cron(`expireBonusCredits`)·실패 환불
  (`refundCreditsOnce`)·7일 환불 창 코드는 그대로지만, **유형 간 소비 순서는 바뀌었다**: O4 전엔
  모든 lot 이 ≈3개월이라 사실상 지급순이었는데, 이제 무료 lot(가입 90일, 추천·프로모션·선물
  3개월)은 그보다 먼저 지급된 구매 lot(12개월)보다도 먼저 소진된다.
  - 피추천인: 첫 결제로 받은 추천 보너스가 그 팩보다 먼저 소진되므로, 보너스만 쓰고 팩을 미사용으로
    환불받으면 `reverseReferralRewardOnRefund` 가 쓴 보너스를 못 거둔다(자기추천 파밍). O4 전엔
    FIFO 가 팩을 먼저 써서 `partially_used` 로 막혔다. 그래서 셀프 환불과 어드민 non-force 환불은
    환불 대상 구매 이후 지급된 피추천 보너스(`source='referral'`, `REFEREE_CREDITS`)가 쓰였으면
    `referral_bonus_used` 로 거부한다(`refereeBonusUsedSince`,
    [`src/lib/referral/referralService.ts`](../../src/lib/referral/referralService.ts)). 환불 정책
    §2A 에 같은 조건을 적었다.
  - 추천인: 추천인의 3개월 추천 lot 도 이제 본인 구매 lot 보다 먼저 소진돼, 피추천인 환불로 역전될
    때 이미 쓰였을 가능성이 커졌다. 이미 쓴 분량은 회수하지 않는다(기존 한계 — O4 로 넓어졌을 뿐,
    구매 lot 이 없는 추천인 계정엔 O4 전에도 같았다).
- 카피(가격·FAQ·약관·환불 정책·프로필)는 숫자를 이 상수에서 파생한다. JSON 로케일
  (`misc.json`)과 이 문서는 `tests/content/content-consistency.test.ts` 가 상수에 고정한다.

## 타로 스프레드 비용

<!-- gen:tarot-costs -->
<!-- 이 표는 자동 생성됩니다. 직접 수정하지 마세요 — `npm run docs:sync`. -->

**원천:** [`src/lib/tarot/tarot-spreads-data.ts`](../../src/lib/tarot/tarot-spreads-data.ts)

| 스프레드                  | 카드 수 | 비용     |
| ------------------------- | ------- | -------- |
| 1장 리딩 / 1-Card Reading | 1       | 1 크레딧 |
| 2장 리딩 / 2-Card Reading | 2       | 1 크레딧 |
| 3장 리딩 / 3-Card Reading | 3       | 1 크레딧 |
| 5장 리딩 / 5-Card Reading | 5       | 2 크레딧 |
| 7장 리딩 / 7-Card Reading | 7       | 2 크레딧 |

<!-- /gen:tarot-costs -->

## 상담사 비용

- 운명 상담사 · 궁합 상담사: 메시지당 **1 크레딧**

## 무료 (로그인 불필요)

- 운세 캘린더 (이번 달) — [[services-index|서비스 인덱스]] 참조

## 관련 서비스

- [[destiny-counselor|운명 상담사]]
