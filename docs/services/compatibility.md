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
- **누가 무엇을 하나**: 코드가 두 사람의 글자와 별자리 위치, 모든 날짜, 두 사람 사이에서 돕는 것과 부딪히는 것, 좋은
  때와 힘든 때를 계산하고, AI는 그것이 묻는 사람에게 무슨 뜻인지를 읽는다
- 짧은 사실표(기본, `COUNSELOR_FORM=sheet`): [`coupleSheet.ts`](../../src/lib/compatibility/coupleSheet.ts)가 쓰고
  [`coupleSheetStore.ts`](../../src/lib/compatibility/coupleSheetStore.ts)가 이름 없이 저장한다(이름은 꺼낸 뒤에 채운다).
  다른 때를 물으면 두 사람을 한 줄에 적은 줄만 덧붙인다. 먼저 적힌 사람이 묻는 사람이다. 친구 · 가족 · 동료 사이이거나
  만 18세 미만이 있으면 사랑과 결혼의 줄이 없고, 만 18세 미만인 사람은 생일 줄에 그렇게 적힌다. 부탁은 [[destiny-counselor|운명 상담사]]와 같은 글이고, 상대가 무서운 경우와 헤어짐에 대한 한 줄이
  더 있다. 아래 표와 '계산이 고른 때' 블록은 되돌리는 길(`rules`)의 것이다. 고르는 셈은 두 모양이 같다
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
- 날을 물으면([`coupleSheet.ts`](../../src/lib/compatibility/coupleSheet.ts)의 `dayLines`) 같은 셈으로 좋은 날 다섯과
  뺄 날(일지와 충)을 한 줄씩 적는다. 날마다 누구에게 좋은지와 걸리는 것을 적고, 셈이 같은 날은 '똑같이 좋음'이라 하며,
  셈이 0 이하인 날은 적지 않는다. 묻는 사람의 시각으로 저녁 8시부터는 오늘을 좋은 날에서 뺀다. 그 달의 점수를
  더하므로 피하라고 한 달의 날을 권하지 않는다. 열네 날보다 많이 물으면 고른 날의 줄만 붙는다. 언제 말할지, 언제 할지만 물으면 앞으로 두 주에서 셋을 고르고
  (지난 일, 저절로 올 일, 상대가 할 일의 때를 물으면 붙지 않는다), '3월까지 있겠대요'처럼
  끝나는 때로만 말한 달의 날은 고르지 않는다. 결혼식이나 데이트의 날이 아니면 짝의 글자를 세지 않는다
- 참여자 줄 끝의 `· 여자` / `· 남자`(EN `· woman` / `· man`)는 성별이 입력에 있을 때만 적는다. 없으면 적지도
  않고, 고른 때에서 그 사람의 배우자 십성을 세지도 않으며, 대운과 배우자 십성이 짐작이라고 한 줄 알린다

## 게이팅 & 비용

- **로그인 필수** (authed guard, 비로그인 401)
- 메시지당 1 크레딧 — [[credits|크레딧 & 비용]]

## 관련

- [[destiny-counselor]] · [[api-routes]]
