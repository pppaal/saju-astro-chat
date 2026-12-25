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

- 운명 상담사 · 궁합 상담사: 메시지당 **3 크레딧** — [`creditCosts.ts`](../../src/lib/config/creditCosts.ts)의
  `counselorTurn` · `compatibilityTurn`
- 새 계정은 6 크레딧을 받는다(상담 질문 2번, 90일) — `creditService.ts` 의 `SIGNUP_BONUS`, 글에 쓰는 거울은
  [`signupBonus.ts`](../../src/lib/config/signupBonus.ts). 전에 가입한 사람에게 더 주지 않는다.

## 크레딧이 모자랄 때 (402)

- 거절하는 라우트는 드는 크레딧을 `required` 로 답에 싣는다. 방금 읽은 잔액이 있으면 `remaining` 도 싣고,
  읽지 않은 잔액은 비워 둔다(0 이라고 적지 않는다).
- `apiFetch` 가 답의 사본에서 두 수를 읽어 안내 창
  ([`CreditDepletedModal`](../../src/components/ui/CreditDepletedModal.tsx))에 넘긴다. 창은 아는 수만 말한다.
- 창은 팩 하나를 권한다: 살 수 있고 충분하면 첫 구매 팩, 아니면 모자란 만큼을 채우는 가장 작은 팩.
  계산은 [`src/lib/credits/shortfall.ts`](../../src/lib/credits/shortfall.ts), 팩은 `pricing.ts`.
- 가격 페이지의 팩을 권했으면 그 카드와 '크레딧 구매'는 그 팩 자리(`/pricing#pack-standard`)로 간다. 가격 페이지는
  주소에서 그 팩을 찾아 화면 가운데에 두고 표시한다(`src/app/pricing/useOfferedPack.ts`). 사는 순서는 그대로다.
- 답의 모양은 `tests/fixtures/creditRefusals.ts` 한 곳에 있다. 실제 라우트와 창을 같은 목록으로 검사한다.

## 무료 (로그인 불필요)

- 운세 캘린더 (이번 달) — [[services-index|서비스 인덱스]] 참조

## 관련 서비스

- [[destiny-counselor|운명 상담사]]
