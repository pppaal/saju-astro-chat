---
title: 운명 상담사 (Destiny Counselor)
tags: [service, destiny, saju, astrology]
status: living
---

# 🗺️ 운명 상담사 (Destiny Counselor)

사주 + 점성을 통합한 AI 실시간 상담 채팅. 서비스 ID `destinyMap`, 경로 `/destiny-counselor`.

## 교리 (이 서비스가 따르는 계산)

- [[saju|사주 교리]]
- [[astrology|점성 교리]]
- [[calculation-standards|계산 표준]] ⚙️

## 구현

- 라우트: [`src/app/api/counselor/realtime/route.ts`](../../src/app/api/counselor/realtime/route.ts) (SSE 스트리밍)
- 끊김 복구: `result` 엔드포인트 + turnId Redis 캐시
- 클라/훅: [`src/components/destiny-map/`](../../src/components/destiny-map/) (`Chat.tsx`, `hooks/useChatApi.ts`)
- 프롬프트: [`src/lib/prompts/destinyCounselorPrompt.ts`](../../src/lib/prompts/destinyCounselorPrompt.ts)

## 데이터 소스 & 답변 문체

- 소스 토글: 둘 다 / 사주만 / 점성만 (`sources {saju, astro}`). 선택 안 한 시스템의 데이터는
  컨텍스트에서 통째로 빠지고, 시스템 프롬프트(`buildDestinyCounselorPrompt(lang, sources)`)도
  그 모드에 있는 시스템만 가리킨다 — 점성만 프롬프트엔 사주 낱말·교차 지시가 없고 점성 날짜
  규칙이 따로 있다. 점성만은 '둘 다'와 같은 점성 사실(출생 블록·타이밍 전부)을 받는다.
- 시기 자료는 계산된 사실만: 대운·해·달·날 줄마다 오는 기운과 이 차트에서의 역할(용신·희신·기신·구신·한신),
  원국 관계와 닿는 기둥, 연애 신호를 적고 좋다·나쁘다 라벨은 싣지 않는다
  ([`periodFacts.ts`](../../src/lib/destiny/periodFacts.ts)). 저울질은 상담사가 프롬프트가 정한 순서로 한다:
  용신 → 십성 → 합과 충 → 느린 행성, 한 시기의 좋은 점과 힘든 점을 함께, 질문이 달라도 똑같이.
  '한눈에'(둘 다 모드만)는 달 줄을 삶의 영역별로 찾아보는 중립 색인이다.
- 결혼·만남의 해는 코드가 고른다: '연애의 해' 블록이 앞으로 12년을 연애 신호로 순위 매기고
  ([`loveYears.ts`](../../src/lib/destiny/loveYears.ts), 만 18세부터, 동점은 동점으로), 상담사는 그 해만 말한다.
- 이전 턴: 사용자 질문은 늘 남고, 지금 꺼진 소스를 쓴 답변 본문만 자리표시로 바뀐다
  (`scopePriorTurns`). 자리표시 문구는 어느 시스템도 이름 대지 않는다(태그 없는 옛 답에도 참).
  인라인 타로 결과 요약은 `{saju:false, astro:false}`(차트 데이터 안 씀) 태그를 달아 어떤 범위에서도
  그대로 재생되고, 빈 답(실패한 턴의 빈 말풍선)은 자리표시로 채우지 않아 정규화가 버린다. 턴별
  `sources` 태그는 세션 저장본에도 남는다.
- 선택 유지: URL 의 `saju=0`/`astro=0` 은 첫 마운트의 초기값일 뿐이다. 그 뒤엔 선택 칩(또는 불러온
  대화의 마지막 태그)만 따라가, 새 채팅·사람 전환·과거 채팅 링크(`?session=`)에도 고른 범위가 남는다.
- 답변 문체(스타일 C '대화형+근거', 오너가 폰 화면으로 고름): 따뜻한 친구 말투(KO 해요체), 첫 줄은
  굵은 한 줄 답, 차트에서 나온 말마다 쉬운 문장 뒤에 짧은 괄호 근거 꼬리표(그 모드에 있는 시스템의
  것만 — 오행을 붙인 천간·지지, 십성, 날짜로 부른 대운·해·달, 관계, 행성+별자리·하우스, 지나는
  행성+정점 날짜). 꼬리표를 빼도 문장이 서고, 도수·24시간 시각·YYYY-MM-DD·자료를 가리키는 말은
  꼬리표에도 없다. 굵은 핵심 말 두세 번, 작은 굵은 제목은 둘까지(앞뒤 빈 줄), 같은 삶의 영역이 같은
  쪽일 때만 '둘 다 같은 쪽' 한 줄(둘 다 모드만). 날짜·구간은 데이터 한 줄이 적은 그대로(두 줄을 잇지
  않음), 한 영역의 하늘은 그 영역 줄의 시작~끝(정점은 시작이 아님). 길이는 KO 600~900자(EN 180~280
  단어), 전체 풀이 1,300자(EN 400)까지.
- 화면: 답은 `stripReportMarkdown`(보고서 꼴 제거 — `## X` 제목은 낱말 그대로 굵은 한 줄로) 뒤
  `MarkdownMessage` 가 그린다. 그리기 직전 `normalizeChatMarkdown` 이 굵은 제목 줄 앞뒤에 빈 줄을
  넣고(한 줄 바꿈은 공백이라 본문에 붙었다), 굵은 글씨를 감싼 따옴표를 바깥으로 옮긴다(`**'…'**를` 은
  CommonMark 에서 닫히지 않는다 — `**` 는 줄에서 왼쪽부터 짝지어, 한 줄의 바른 `'**A**'를, '**B**'를` 은
  그대로). 답이 끝나면 `normalizeCounselorResponse` 는 안전 정리(모지바케·줄 끝·제어 문자)만 하고 글
  모양은 바꾸지 않는다 — 끝난 답은 스트리밍 때 보인 그대로다(예전엔 `**Why**` 를 `## Evidence` 로 바꿔
  제목이 아래 문단에 붙었다).

## 게이팅 & 비용

- **로그인 필수** (비로그인 401 → blur 로그인 모달). 게스트 폐지(2026-06).
- 메시지당 1 크레딧 — [[credits|크레딧 & 비용]] 참조
- Rate limit: 12/min (userId 기준)

## 신뢰성

- `keepGeneratingOnDisconnect`: 클라 끊겨도 서버 끝까지 생성 후 캐시
- 멱등 차감(idempotency key) + 실패 시 `refundCreditsOnce` 환불

## 관련

- 횡단: [[credits]] · 레퍼런스: [[api-routes]]
