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

- 운명 상담사 · 궁합 상담사: 끝까지 온 답 하나에 **1 크레딧**. 끝까지 오지 못한 답은 들지 않는다.
- 규칙은 [`src/lib/api/counselorTurn.ts`](../../src/lib/api/counselorTurn.ts) 한 곳에 있고 두 상담사가
  함께 쓴다. 시도마다 키가 하나씩 있고 선점 · 차감 · 환불 · 저장된 답이 모두 그 키에 묶인다. 같은 요청이
  두 번 와도 차감은 한 번이고, 끊긴 뒤 다시 물으면 새 차감이다.
- 끊긴 답의 크레딧은 마지막 프레임을 보내기 전에 돌려준다. 손님의 연결만 끊긴 답은 서버가 끝까지 써서
  저장하므로 완결이다. 가장 긴 길이에 닿은 답도 완결이고, 그 사실을 답 끝에 적는다.
- 끝까지 쓴 답은 서버가 저장된 대화에 넣고(`saveFinishedTurn`), 화면이 같은 턴을 또 저장해도 한 번만
  남는다([`src/lib/counselor/savedExchange.ts`](../../src/lib/counselor/savedExchange.ts)). 며칠 뒤에
  돌아와도 값을 치른 답이 대화에 있다. 결과 조회용 사본은 이레 동안 산다.
- 아무도 잠기지 않는다. 크레딧이 들지 않은 긴 글이 하루에 몇 번 쌓이면 그다음 답은 다 쓴 뒤에 한 번에
  보여 준다. 끝까지 오면 1 크레딧, 아니면 글도 비용도 없다. AI 서비스의 장애는 세지 않는다.
- 확실하지 않은 비용은 말하지 않는다. "크레딧은 쓰지 않았어요" 는 장부로 확인됐을 때만 나오고,
  그 밖에는 "크레딧은 끝까지 온 답변에만 들어요" 라고 말한다.
- 서버가 중간에 멈췄거나 환불이 되지 않은 차감은 `settleTurnCharges`
  ([`src/lib/credits/turnCharges.ts`](../../src/lib/credits/turnCharges.ts)) 가 장부에서 찾아 돌려준다.
  다음 질문, 결과 조회, 매일 밤 `cron/reset-credits` 때 돈다.

## 무료 (로그인 불필요)

- 운세 캘린더 (이번 달) — [[services-index|서비스 인덱스]] 참조

## 관련 서비스

- [[destiny-counselor|운명 상담사]]
