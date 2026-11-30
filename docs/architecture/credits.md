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
- 달력 개월의 말일 넘침은 JS `Date` 규칙을 따른다: 2028-02-29 구매 → 2029-03-01 만료.
- 소비(FIFO, 만료 임박순)·만료 cron(`expireBonusCredits`)·실패 환불(`refundCreditsOnce`)·
  7일 환불 창은 이 값과 무관하게 그대로다.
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
