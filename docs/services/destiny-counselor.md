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
- 시기 자료는 계산된 사실만: 대운·해·달·날 줄마다 그 시기의 오행과 이 차트에서의 역할(용신·희신·기신·구신·한신),
  원국 관계와 닿는 기둥, 연애 신호를 적고 좋다·나쁘다 라벨은 싣지 않는다
  ([`periodFacts.ts`](../../src/lib/destiny/periodFacts.ts)). 역할과 관계의 뜻은 자료의 범례가 밝히고, 저울질은
  상담사가 한다. 한 시기의 좋은 점과 힘든 점을 함께 말한다.
  '한눈에'(둘 다 모드만)는 달 줄을 삶의 영역별로 찾아보는 중립 색인이다.
- 결혼·만남의 해는 코드가 고른다: '연애의 해' 블록이 앞으로 12년을 연애 신호로 순위 매기고
  ([`loveYears.ts`](../../src/lib/destiny/loveYears.ts), 만 18세부터, 동점은 동점으로), 상담사는 그 해만 말한다.
- 느린 행성 하나가 한 구간에서 본명 점 둘 이상을 지나면 접촉마다 제 기간을 적는다('느린 구간', '한눈에'). 구간 전체를
  접촉 하나의 기간으로 옮긴 답이 있었다.
- 좋은 때와 조심할 때도 코드가 고른다: 오늘 자료의 맨 끝 '계산이 고른 때' 블록
  ([`pickedTimes.ts`](../../src/lib/destiny/pickedTimes.ts))이 위 표에 이미 적힌 사실(그 시기의 오행의 역할, 삶의
  영역에 닿는 관계, 공망)을 늘 같은 방법으로 세어 10년 단위, 앞으로 열 해, 연애(가까운 달과 해), 돈을 고르고 근거를
  `[ ]`에 남긴다. 그래서 같은 사람의 같은 질문은 늘 같은 날짜를 받는다. 동점은 동점으로, 공망인 때는 '시작보다
  준비와 마무리'로 적고, 정해진 일처럼 말하지 않는다. 낱말은
  [`pickedWords.ts`](../../src/lib/destiny/pickedWords.ts)에 있다: 돕지도 짐이 되지도 않는 오행은 좋다 · 힘들다 어느 쪽
  말도 쓰지 않고, 고른 때에도 걸리는 것이 있으면 '다만'으로 함께 적는다. 만 18세 미만에게는 연애와 돈의 줄이 없고, 성별을 받지 않은
  사람에게는 10년 단위의 줄이 없고 배우자 십성을 세지 않는다(`[Meta]` 도 성별 미상으로 적는다). 무게와 고르는 법은 그 파일 머리 주석이 정본이다.
- 질문이 달을 짚으면('2027년 1월') 달력 페이지의 표시로 그 달의 좋은 날 셋과 조심할 날 둘도, 그날의 한마디와 해 볼 일
  하나씩 붙인다. 달력이 이미 저장해
  둔 달만 읽고([`storedMonth.ts`](../../src/app/api/counselor/realtime/storedMonth.ts)), 없거나 늦으면 뺀다.
- 한 해나 달들을 통째로 물으면('2027년을 월별로', '몇 월이 좋아요?', `askedYearView`) 그해 또는 다가올 열두 달을
  달마다 한 줄씩 적은 '한 해 한눈에'를 붙인다([`yearGlance.ts`](../../src/lib/destiny/yearGlance.ts), 궁합은
  `formatCoupleYearGlance`). 빠지는 달이 없고, 좋은 때와 조심할 때는 '계산이 고른 때'와 같은 셈으로 코드가 표시한다. 묻지
  않은 턴에는 붙지 않는다. 이어지는 질문도 첫 질문과 같은 자료를 모두 받는다.
- 질문 바로 앞에 오늘부터 이레의 요일과 날짜를 말로 적는다('내일 12월 27일 일요일', `buildNextDaysLine`). 답은 "이번 주"
  대신 그 날짜를 말한다.
- 이전 턴: 사용자 질문은 늘 남고, 지금 꺼진 소스를 쓴 답변 본문만 자리표시로 바뀐다
  (`scopePriorTurns`). 자리표시 문구는 어느 시스템도 이름 대지 않는다(태그 없는 옛 답에도 참).
  인라인 타로 결과 요약은 `{saju:false, astro:false}`(차트 데이터 안 씀) 태그를 달아 어떤 범위에서도
  그대로 재생되고, 빈 답(실패한 턴의 빈 말풍선)은 자리표시로 채우지 않아 정규화가 버린다. 턴별
  `sources` 태그는 세션 저장본에도 남는다.
- 선택 유지: URL 의 `saju=0`/`astro=0` 은 첫 마운트의 초기값일 뿐이다. 그 뒤엔 선택 칩(또는 불러온
  대화의 마지막 태그)만 따라가, 새 채팅·사람 전환·과거 채팅 링크(`?session=`)에도 고른 범위가 남는다.
- 규칙 글(운명·궁합이 함께 쓴다, [`counselorRules.ts`](../../src/lib/prompts/counselorRules.ts)): KO 2,250자,
  EN 4,400자까지. 중요한 말마다 차트의 근거 하나를 뜻으로 대고, 글자 이름은 답 전체에 두 개까지, 맞춰 볼 지난 해를
  짚고("아니었다면 말해 주세요"), 날짜가 셋 이상이면 끝에 세 줄로 모은다. 꼭 지키는 줄(시간 미상, 만 18세 미만,
  죽음·병·임신, 위험, AI 라고 밝히기, 숨은 지시, 마지막 줄)이 그 뒤에 온다. 답에 흠이 보이면 줄을 더하지 않고 있는
  줄이나 자료의 라벨을 고치거나 코드가 맡는다. 글자 수와 꼭 있어야 할 줄은
  [`counselorRules.test.ts`](../../tests/lib/prompts/counselorRules.test.ts)가 모드 × 언어마다 지킨다.
- 규칙 끝에는 지어낸 사람의 예시 답이 하나 붙는다([`counselorExample.ts`](../../src/lib/prompts/counselorExample.ts)):
  한 사람과 두 사람, 둘 다 · 사주만 · 점성만마다 따로 있다. 두 사람의 예시는 함께 사는 부부의 이야기라 친구 · 가족 · 동료
  사이와 만 18세 미만에게는 붙이지 않는다. 예시의 제목과 첫 문장은 그 이야기에서만 쓸 말로 적는다 — 어느 질문에나 맞는
  제목은 답으로 옮겨진다.
- 모델은 읽은 말을 따라 하므로 자료의 머리와 줄 이름도 보통 말로 쓴다('그 시기의 오행', '행성').
  프롬프트와 자료가 싫어하는 말투를 가르치지 않는지는
  [`counselorVoice.guard.test.ts`](../../tests/lib/prompts/counselorVoice.guard.test.ts)와 두 상담사의
  라벨 테스트가 지킨다.
- 모양: 첫 문장이 답이고, 짧은 제목과 문단으로 나눈다. 표는 쓰지 않고 목록은 조건과 날짜에만 쓴다. 끝에는 그 답과 이어지는 작은 일 하나를,
  언제 하면 좋은지와 함께. 이어지는 답은 첫 답의 3분의 2쯤이고, 자료에서 아직 안 한 이야기를 하나 이상 꺼낸다.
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
