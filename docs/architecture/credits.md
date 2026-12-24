---
title: 크레딧 & 비용 (Credits)
tags: [architecture, credits]
status: living
---

# 💳 크레딧 & 비용 (Credits)

모든 AI 리딩은 크레딧을 소비합니다. 게이트는 `checkAndConsumeCredits` /
`checkCreditsOnly` ([`src/lib/credits/withCredits.ts`](../../src/lib/credits/withCredits.ts)),
환불은 `refundCreditsOnce` (멱등).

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

## 크레딧 유효기간

**원천:** [`src/lib/config/creditValidity.ts`](../../src/lib/config/creditValidity.ts). 지급 코드,
읽는 규칙, 화면 문구가 모두 여기서 읽는다. JSON 로케일과 이 표의 숫자는
`tests/content/content-consistency.test.ts` 가 상수에 고정한다.

| 지급 경로 (`BonusCreditPurchase.source`)               | 유효기간 | 계산                   |
| ------------------------------------------------------ | -------- | ---------------------- |
| `purchase` — 결제한 팩 전부(첫구매 스타터 포함)        | 12개월   | 산 시각 + 달력 12개월  |
| `signup` — 가입 보너스                                 | 90일     | 지급 시각 + 90일       |
| `referral` · `promotion` · `gift` — 추천 보너스 · 선물 | 3개월    | 지급 시각 + 달력 3개월 |

- **지금 쓸 수 있는 팩**의 조건은 [`src/lib/credits/lotValidity.ts`](../../src/lib/credits/lotValidity.ts)
  의 `liveLotWhere` 하나다. 소비 · 잔액 · 복구 · 만료 · 어드민 집계가 모두 이것을 쓴다. 결제한 팩
  (`stripePaymentId` 있음)은 행에 적힌 만료일이 더 이르더라도 산 날부터 12개월 동안 쓸 수 있다.
- 매일 밤 `cron/reset-credits` 가 만료 처리 **전에** `writeFullEndOfBoughtPacks()` 를 돌려, 더 이른
  만료일이 적힌 결제 팩에 12개월 만료일을 적는다. 날짜를 뒤로만 옮기는 문장 하나라 몇 번을 돌려도
  같고, 이 단계가 실패해도 만료 처리는 위 조건을 쓰므로 팩이 일찍 끝나지 않는다.
- `expired = true` 는 기간이 끝난 팩과 환불한 팩에 함께 쓰인다. 어떤 코드도 이 표시를 지워 팩을
  되살리지 않는다(환불 거절 뒤의 rollback 만 예외). 12개월이 되기 전에 끝난 것으로 표시된 팩은 위
  단계가 개수만 로그(`boughtPacks.endedEarly`)로 남긴다.
- 먼저 끝나는 크레딧부터 쓴다(FIFO, `expiresAt` 오름차순). 실패한 답변의 크레딧은 이미 쓰기 시작한
  팩으로 먼저 돌아간다(`creditRefund.ts`).

## 팩 환불

- 조건: 결제한 팩, 크레딧을 하나도 쓰지 않음, 산 지 7일 이내. 그 구매로 받은 추천 보너스를 쓰기
  시작했으면 팩도 쓴 것으로 본다(`refereeBonusUsedSince`).
- 금액: **결제 전액을, 손님이 낸 통화로.** 금액을 계산하지 않고 Stripe 가 결제를 통째로 돌려준다.
  카드 수수료는 빼지 않는다. 화면에는 Stripe 가 답한 금액과 통화를 보여 준다.
- 순서: `claimBonusPurchaseForRefund`(팩을 닫고 크레딧을 거둠) → Stripe
  ([`src/lib/credits/packRefund.ts`](../../src/lib/credits/packRefund.ts), 멱등키 `refund_pack_<id>`)
  → Stripe 가 거절했을 때만 `rollbackBonusPurchaseRefundClaim`.
- Stripe 의 답이 애매하면 그 결제의 환불을 찾아본다. 그래도 모르면 크레딧을 거둔 채로 두고
  `refund_unconfirmed` 로 답한다. 같은 버튼을 다시 누르면 새로 거두지 않고 이어서 끝낸다.
- 어드민 환불의 `force` 는 7일 · 미사용 · 추천 보너스 조건만 건너뛴다. 금액은 똑같이 결제 전액이고,
  남은 크레딧을 거둔다.

## 무료 (로그인 불필요)

- 운세 캘린더 (이번 달) — [[services-index|서비스 인덱스]] 참조

## 관련 서비스

- [[destiny-counselor|운명 상담사]]
