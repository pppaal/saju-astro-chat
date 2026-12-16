---
title: 2027 신년 리포트 "Your 2027 Calendar" (Year report)
tags: [architecture, year-report, credits]
status: living
---

# 2027 신년 리포트 — "Your 2027 Calendar"

한 번 사는 유료 리포트(2027 丁未 · Fire Goat). 판단(어떤 몇 주에 사주와 별이 같은 삶의 쪽에
닿는지, 날짜, 결)은 엔진이 코드로 정하고, 모델은 엔진이 준 ref 마다 쉬운 말만 붙인다.
화면은 달력이다: 첫 화면에서 "지금 무슨 구간이고 뭘 하면 되나"가 보이고, 이유와 사주 · 별의
세부는 카드마다 "Why …?" 한 번 누르면 나온다(잘라내지 않는다).

## 켜고 끄기

`isYearReportEnabled()` ([`src/lib/destiny/yearReport/config.ts`](../../src/lib/destiny/yearReport/config.ts)).

| env                | 뜻                                                                      |
| ------------------ | ----------------------------------------------------------------------- |
| `YEAR_REPORT_2027` | 판매 플래그 — **기본 켜짐**(오너 출시 승인). `off` · `0` · `false`만 끔 |

끄면(킬 스위치): `/2027` 미리보기와 `POST /api/year-report` 가 404, 진입 CTA 가 숨는다.
이미 산 리포트는 그대로다 — `/year-report`, `/year-report/[id]`, 달력 파일(.ics), 공유 링크,
멈춘 시도의 환불 정리(크론 · 어드민)는 플래그와 무관하다.

가격은 `CREDIT_COSTS.yearReport` = 25 크레딧(오너 승인, [`src/lib/config/creditCosts.ts`](../../src/lib/config/creditCosts.ts)).

## 화면과 라우트

| 경로                                  | 하는 일                                                                                      |
| ------------------------------------- | -------------------------------------------------------------------------------------------- |
| `/2027`                               | 무료 미리보기 — 엔진만(모델 호출 · 과금 없음). 첫 구간만 글과 함께, 나머지는 잠긴 회색 달력. |
| `POST /api/year-report`               | 구매 + 생성(SSE). 돈 흐름은 아래.                                                            |
| `/year-report/[id]`                   | 산 리포트. v3 면 `YearCalendarReport`, 예전 v2 · v1 저장본은 예전 화면.                      |
| `GET /api/year-report/[id]/ics?ref=…` | 달력 파일. `ref` = 엔진 ref 하나(`kdNN` · `end` · `cvN` · `dvN`) 또는 `all`. 주인만.         |
| `POST /api/year-report/[id]/share`    | 공유 링크(`SharedResult`) — 제목 + 엔진 사실 요약만, 모델 글 · 출생 값 없음.                 |
| `GET /api/cron/year-report-settle`    | 생성 도중 죽은 시도 정리(실패 + 1회 환불). 하루 네 번.                                       |
| `GET /api/admin/year-report`          | 운영 지표(ET 날짜별 생성 · 완성 · 환불 건수). 어드민 전용.                                   |

## 돈 흐름 (바꾸지 말 것)

자세한 순서는 [`src/app/api/year-report/route.ts`](../../src/app/api/year-report/route.ts) 머리말.
요약: 같은 입력의 완성본이 있으면 과금 0 → `x-idempotency-key` 를 `claim()`(create-as-lock) →
잔액 확인 → 엔진 계산(실패해도 과금 전) → 행 생성(입력 잠금) → `consumeCredits`(원자 차감) →
생성. 차감 뒤 어떤 실패든 `refundCreditsOnce`(키 = 행 id) 한 번 + 행 failed + claim release.
리포트 하나에 과금은 한 번뿐이다. 원칙은 [`credits.md`](credits.md).

## 데이터

- 엔진 달력: `buildYearCalendar(cross, facts, tz, now)` ([`calendarModel.ts`](../../src/lib/destiny/yearReport/calendarModel.ts)) —
  구간(clear · mixed), your call(구간을 쉬라고 하지 않는다), 동그라미 칠 날 3, 표시한 날, 14달, 입춘 ·
  다음 입춘 시각(보는 사람 tz), 출생 시각을 몰라 빠진 것.
- 저장: v3 봉투 `{v:3, schemaVersion:'year-calendar-v3', cross, calendar, text, …}`
  ([`reportSchema.ts`](../../src/lib/destiny/yearReport/reportSchema.ts)). 보기 · 파일 · 공유는 저장된
  달력을 읽을 뿐 엔진 · 모델을 다시 돌리지 않는다.
- 글 검사: [`validate.ts`](../../src/lib/destiny/yearReport/validate.ts) — 본문 필드는 쉬운 말(전문 용어는
  why 칸에만), 날짜는 그 ref 의 엔진 날짜만, 결 낱말 규칙, 길이 상한. 걸린 필드만 템플릿으로 바꾼다.
- 화면 모델: [`calendarView.ts`](../../src/lib/destiny/yearReport/calendarView.ts) — 컴포넌트
  (`src/components/yearReport/`)는 이 모델만 그린다.

## 달력 파일(.ics)

[`ics.ts`](../../src/lib/destiny/yearReport/ics.ts) — 순수 함수(서버 · 클라이언트 공용).

- 날과 구간은 종일 일정. 입춘(해 시작)과 해 끝만 UTC 시각 1시간 일정.
- UID = `리포트id-ref-2027@destinypal.com` — 다시 넣어도 겹치지 않는다. 화면 버튼과 라우트가 같은
  일정(같은 UID · 날짜 · 글)을 만든다.
- 생일은 파일에 없다(ref 를 직접 줘도 404). 설명에 출생 값(생년월일 · 시각 · 장소 · tz)이 없다.
- 줄 접기는 RFC 5545 75옥텟, TEXT 이스케이프.
- 라우트는 `withApiMiddleware` + `createAuthenticatedGuard`(로그인 · 사용자 rate limit). 남의 · 없는 ·
  v3 아닌 리포트는 404, 완성 전은 409. `Cache-Control: private, no-store`.
- 버튼: 산 리포트는 "Apple / Outlook" 이 라우트 링크(휴대폰에서 캘린더 추가 화면), 미리보기는
  기기에서 파일을 만든다. "Google" 은 클라이언트에서 만드는 템플릿 링크 — Google 캘린더는 .ics 를
  컴퓨터에서만 가져오므로 휴대폰에선 이 버튼을 쓰라고 안내한다. 알림 기능은 약속하지 않는다.

## 남은 일

- `/calendar` 에 산 사람의 리포트 날을 같은 한 줄로 표시(구현 계획 6단계 — 별도 브랜치).
- 분석 이벤트(사용자 id 만: 읽은 섹션, Why 누름, ref 별 달력 추가, 공유 저장, 미리보기 → 구매).
