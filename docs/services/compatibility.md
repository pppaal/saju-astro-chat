---
title: 궁합 상담사 (Compatibility Counselor)
tags: [service, compatibility, saju, astrology]
status: living
---

# 💕 궁합 상담사 (Compatibility Counselor)

두 사람의 사주 cross + 점성 synastry 를 통합한 AI 궁합 상담. 서비스 ID
`compatibility`, 경로 `/compatibility`.

## 교리 (운명 상담사와 계산 공유)

- [[saju|사주 교리]] — 합/충/신살 cross
- [[astrology|점성 교리]] — synastry / composite chart

## 구현

- 라우트: [`src/app/api/compatibility/counselor/route.ts`](../../src/app/api/compatibility/counselor/route.ts)
- 사주 cross 포맷: `sajuSynastryFormatter` · 점성: `synastry.ts` / `compositeChartFormatter`
- 개인 사주 facts 재사용: `collectSajuFacts` ([[destiny-counselor|운명 상담사]]와 SSOT 공유)
- 커플 표(해마다 · 연애의 해 · 달마다): `coupleTimeline.ts` — 사실만 적고 판정은 없다
- **계산이 고른 때**(`== PICKED BY THE CALCULATION ==`): `couplePickedTimes.ts` 가 커플 표와 같은 사실을
  세어 좋은 때와 조심할 때를 고른다(앞으로 열두 달, 결혼할 해, 그 해의 결혼식 주간과 토요일).
  배우자 자리 하나라도 충인 달은 연애 신호가 함께 있어도 조심할 때로 모두 적고, 고른 때에도 두 사람을 똑같이 보아
  걸리는 것을 '다만'으로 적는다. 그래서 같은 질문은
  늘 같은 날짜를 받고, 모델은 그때가 생활에서 무슨 뜻인지만 말한다. 연인으로 읽는 두 어른에게만 있고, 만 18세
  미만이 있거나 친구 · 가족 · 동료 사이면 제목도 없다. 한 해나 달들을 통째로 물으면 같은 셈으로 열두 달을 한 줄씩
  적은 표가 붙는다. 무게와 고르는 법은 그 파일 머리 주석이 정본이다
- 참여자 줄 끝의 `· 여자` / `· 남자`(EN `· woman` / `· man`)는 성별이 입력에 있을 때만 적는다. 없으면 적지도
  않고, 고른 때에서 그 사람의 배우자 십성을 세지도 않으며, 대운과 배우자 십성이 짐작이라고 한 줄 알린다

## 게이팅 & 비용

- **로그인 필수** (authed guard, 비로그인 401)
- 메시지당 1 크레딧 — [[credits|크레딧 & 비용]]

## 관련

- [[destiny-counselor]] · [[api-routes]]
