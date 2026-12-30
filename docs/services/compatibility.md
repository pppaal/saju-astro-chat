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
- **누가 무엇을 하나**: 코드가 두 사람의 글자와 별자리 위치, 모든 때, 두 사람 사이를 계산해 표로 적고, AI는 그것이 묻는
  사람에게 무슨 뜻인지를 읽는다
- 계산 원본 표(긴 답과 짧은 답이 함께 쓴다, 긴 답에는 두 사람의 자미두수 표도):
  [`coupleRawTables.ts`](../../src/lib/compatibility/coupleRawTables.ts)가 두 사람의 표와 둘 사이의 표를 쓰고
  [`coupleSheetStore.ts`](../../src/lib/compatibility/coupleSheetStore.ts)가 이름 없이 저장한다(이름은 꺼낸 뒤에 채운다).
  다른 때를 물으면 두 사람의 그때 줄만 덧붙인다([[destiny-counselor|운명 상담사]]의 '질문이 더하는 것'). 나이는 그 나이가
  되는 사람의 태어난 해로 센다: '제가', '남친이', 'when he turns 45', 상대의 이름. 있어야 하는 표가 다 들어갔는지는
  [`coupleManifest.ts`](../../src/lib/compatibility/coupleManifest.ts)의 목록과 매번 맞춰 본다([[destiny-counselor|운명
상담사]]의 '늘 들어가는 것'). 먼저 적힌 사람이 묻는 사람이고, 어떻게 부르는지는
  [`coupleCaller.ts`](../../src/lib/compatibility/coupleCaller.ts)의 한 줄이 말한다. 친구 · 가족 · 동료 사이면 결혼 이야기가
  없고, 만 18세 미만이 있으면 연애와 결혼의 별이 두 사람 모두에게 없으며, 만 18세 미만인 사람은 생일 줄에 그렇게 적힌다.
  부탁과 답의 길이, 이어지는 질문의 짧은 기억은 [[destiny-counselor|운명 상담사]]와 같고, 상대가 무서운 경우와 헤어짐에 대한 한 줄이 더 있다. 아래
  커플 표와 '계산이 고른 때' 블록은 되돌리는 길(`rules`)의 것이다
- 부분마다 뽑아 둔 사실과 때(긴 답): [`coupleMustTell.ts`](../../src/lib/compatibility/coupleMustTell.ts)의
  `buildCoupleMenu`가 질문을 읽지 않고 두 사람의 모든 부분을 오늘 부분에 함께 적어 저장한다. 무엇을 묻는지는 AI 가 읽고 답이
  되는 줄만 쓴다. 두 사람 사이, 다툼, 결혼, 이사와 사는 곳, 돈, 일과 사업, 공부와 시험, 가족, 인생 전체, 지금 벌어진 일이 부분이다.
  때마다 두 사람의 달과 정확히 닿는 날이 붙고, 어느 한쪽이라도 일진이 일지와 부딪히는 날은 누구의 날인지와 함께 뺀다. 함께 좋은
  날을 다 세지 않은 동안은 주 단위로만 말하라고 적는다. 연인이나 부부가 아니면 결혼과 끌리는 점이 없고, 한 사람이라도 만
  18세 미만이면 글 전체가 없다. 헤어질 때는 고르지 않는다. 읽는 법과 저장은 [[destiny-counselor|운명 상담사]]와 같다
- 미리 세기: 두 사람이 정해지면 화면이 [`warm`](../../src/app/api/compatibility/counselor/warm/route.ts)을 한 번 불러 위의 표와
  글을 저장해 둔다(이름 없이, 크레딧과 AI 없이). 첫 질문은 그것을 읽는다
- 답을 계산과 맞춰 보기, 답마다의 로그 한 줄, 같은 두 사람의 일로 전에 한 말(기본은 꺼짐): [[destiny-counselor|운명 상담사]]와 같다
- 메모(짧은 답): 물은 것에 답이 되는 사실과, 언제인지 물었을 때 결혼하기 좋은 때와 조심할 때를 골라 질문 바로 앞에 붙인다. 왜
  자꾸 싸우는지를 물으면 부딪치는 자리만 모은 짧은 목록이 따로 있다. 읽는 법과 메모가 없는 물음은 [[destiny-counselor|운명
상담사]]의 메모와 같다. 답마다 어느 시스템으로 답했는지 기록해서(`sources`), 대화 도중에 시스템을 바꾸면 메모를 처음부터 다시
  쓴다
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
- 메시지당 3 크레딧 — [[credits|크레딧 & 비용]]

## 관련

- [[destiny-counselor]] · [[api-routes]]
