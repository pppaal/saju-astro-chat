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
- 이전 턴: 사용자 질문은 늘 남고, 지금 꺼진 소스를 쓴 답변 본문만 자리표시로 바뀐다
  (`scopePriorTurns`). 자리표시 문구는 어느 시스템도 이름 대지 않는다(태그 없는 옛 답에도 참).
  인라인 타로 결과 요약은 `{saju:false, astro:false}`(차트 데이터 안 씀) 태그를 달아 어떤 범위에서도
  그대로 재생되고, 빈 답(실패한 턴의 빈 말풍선)은 자리표시로 채우지 않아 정규화가 버린다. 턴별
  `sources` 태그는 세션 저장본에도 남는다.
- 선택 유지: URL 의 `saju=0`/`astro=0` 은 첫 마운트의 초기값일 뿐이다. 그 뒤엔 선택 칩(또는 불러온
  대화의 마지막 태그)만 따라가, 새 채팅·사람 전환·과거 채팅 링크(`?session=`)에도 고른 범위가 남는다.
- 답변 문체(쉬운 말): 첫 1~2문장은 삶에 무슨 뜻인지 일상어로, 단락당 전문 용어 최대 1개(바로
  뒤에 쉬운 풀이), 용어 겹쌓기 금지, 짧은 단락, 날짜는 말하듯 유지, 얼버무림 벽 금지. 데이터는
  원자료 그대로 보낸다 — 바뀐 건 답을 쓰는 규칙뿐.

## 게이팅 & 비용

- **로그인 필수** (비로그인 401 → blur 로그인 모달). 게스트 폐지(2026-06).
- 메시지당 1 크레딧 — [[credits|크레딧 & 비용]] 참조
- Rate limit: 12/min (userId 기준)

## 신뢰성

- `keepGeneratingOnDisconnect`: 클라 끊겨도 서버 끝까지 생성 후 캐시
- 멱등 차감(idempotency key) + 실패 시 `refundCreditsOnce` 환불

## 관련

- 횡단: [[credits]] · 레퍼런스: [[api-routes]]
