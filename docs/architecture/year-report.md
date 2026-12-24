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

| env                | 뜻                                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `YEAR_REPORT_2027` | 판매 플래그 — **기본 켜짐**(오너 출시 승인). `off` · `0` · `false`만 끔                                                                                 |
| `TWO_REPORTS`      | 새 리포트(문장 표로 쓴 글) — **기본 꺼짐**. `on` · `1` · `true` 만 켬                                                                                   |
| `YEAR_AI`          | 산 리포트의 글을 AI 가 쓴다 — **기본 꺼짐**. `owner` = 어드민 계정만, `on` · `1` · `true` = 만 19세 이상 모두. `TWO_REPORTS` 가 꺼져 있으면 언제나 꺼짐 |

끄면(킬 스위치): `/2027` 미리보기와 `POST /api/year-report` 가 404, 진입 CTA 가 숨는다.
이미 산 리포트는 그대로다 — `/year-report`, `/year-report/[id]`, 달력 파일(.ics), 공유 링크,
멈춘 시도의 환불 정리(크론 · 어드민)는 플래그와 무관하다.

가격은 `CREDIT_COSTS.yearReport` = 25 크레딧(오너 승인, [`src/lib/config/creditCosts.ts`](../../src/lib/config/creditCosts.ts)).

## 화면과 라우트

| 경로                                  | 하는 일                                                                                          |
| ------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `/2027`                               | 무료 미리보기 — 엔진만(모델 호출 · 과금 없음). 첫 구간만 글과 함께, 나머지는 잠긴 회색 달력.     |
| `POST /api/year-report`               | 구매 + 생성(SSE). 돈 흐름은 아래.                                                                |
| `/year-report/[id]`                   | 산 리포트. v4 · v5 면 `twoReports/YearReport`, v3 면 `YearCalendarReport`, v2 · v1 은 예전 화면. |
| `GET /api/year-report/[id]/ics?ref=…` | 달력 파일. `ref` = 엔진 ref 하나(`kdNN` · `end` · `cvN` · `dvN`) 또는 `all`. 주인만.             |
| `POST /api/year-report/[id]/share`    | 공유 링크(`SharedResult`) — 제목 + 엔진 사실 요약만, 모델 글 · 출생 값 · 시각 없음.              |
| `GET /api/cron/year-report-settle`    | 생성 도중 죽은 시도 정리(실패 + 1회 환불). 하루 네 번.                                           |
| `GET /api/admin/year-report`          | 운영 지표(ET 날짜별 생성 · 완성 · 환불 건수). 어드민 전용.                                       |

## 돈 흐름 (바꾸지 말 것)

자세한 순서는 [`src/app/api/year-report/route.ts`](../../src/app/api/year-report/route.ts) 머리말.
요약: 같은 입력의 완성본이 있으면 과금 0 → `x-idempotency-key` 를 `claim()`(create-as-lock) →
잔액 확인 → 엔진 계산(실패해도 과금 전) → 행 생성(입력 잠금) → `consumeCredits`(원자 차감) →
생성. 차감 뒤 어떤 실패든 `refundCreditsOnce`(키 = 행 id) 한 번 + 행 failed + claim release.
리포트 하나에 과금은 한 번뿐이다. 원칙은 [`credits.md`](credits.md).

차감이 실제로 됐는지 모르는 틈은 원장(`CreditTransaction` CONSUME, `metadata.activityRef` = 행 id)을
읽어서 닫는다(읽기만 — 크레딧 코드는 그대로):

- `consumeCredits` 가 던지면: 원장에 차감이 있으면 1회 환불 + 행 failed(`charge_error`). 0 으로 읽히거나
  못 읽으면 행을 pending 으로 두고 정리 크론에 맡긴다(0 이어도 COMMIT 이 아직 닿는 중일 수 있어 지우지
  않는다 — 지우면 늦게 닿은 차감을 아무도 못 찾는다). 어느 쪽이든 claim release + 503.
- `markGenerating` 이 false 를 돌려주면 던진 것과 같이 다뤄 1회 환불한다.
- 정리 크론(`settleStaleYearReports`)은 15분 넘은 pending 행도 원장을 보고, 차감이 있으면 1회 환불한다
  (`stale_pending`). 원장을 못 읽으면 다음 정리로 미룬다.
- 다시 쓰기(rewrite)는 요청 예산(280초)에서 남은 시간만 쓴다 — 남은 시간에 abort 하는 신호로 묶는다
  (`timeoutMs` 는 정책 바닥 90초로 올려지고 상태 코드 재시도는 새 타임아웃을 받기 때문). 끊기면 다시 쓰기
  실패와 같다(1회 환불). 30초도 안 남으면 다시 쓰지 않고 첫 글을 필드별 템플릿으로 고쳐 저장한다(함수가
  300초에 죽어 환불이 15분 밀리는 일을 막는다). 단 첫 글에 쓸 모델 글이 없으면 — JSON 이 아니거나, JSON
  객체지만 남는 필드가 하나도 없으면(`{}` · `{"report": {…}}` 처럼 다른 키로 감싼 JSON · `{"error": …}`) —
  저장하지 않고 1회 환불한다(시간 조건 때문에 전부 템플릿인 리포트가 새로 생기지 않게). 필드가 하나라도
  남으면 나머지만 템플릿으로 저장한다.
- 두 탭 이중 과금 막이(부분 유니크 인덱스 `YearReport_active_input_key`)는 `schema.prisma` 에 없어
  `prisma db push` 로 만든 DB 엔 빠진다. `scripts/prisma-schema-verify.js` 가 테이블이 있으면 `pg_indexes`
  로 먼저 보고, 없을 때만 `lock_timeout` 5초 · `statement_timeout` 60초를 건 한 트랜잭션으로 만든다(있을 때
  DDL 을 보내면 IF NOT EXISTS 라도 테이블 잠금을 기다려 빌드와 앱 쓰기가 함께 선다). 실패는 경고만.
  마이그레이션 · 스토어 · verify 의 DDL 은 테스트로 같게 묶음.
- 첫 글이 JSON 이 아니고 다시 쓰기도 JSON 이 아니면 엔진 달력 + 전부 템플릿 글로 저장하고 과금은
  유지한다(다시 쓰기 호출 자체가 실패하면 1회 환불). 템플릿만 남은 리포트도 환불할지는 오너 결정.
  JSON 객체지만 남는 모델 글이 하나도 없는 것(빈 객체 · 다른 키로 감싼 JSON 등)은 JSON 이 아닌 것과
  똑같이 센다(`format: 'template'`, `fallbacks: ['*']`).

## AI 가 쓰는 글 (`YEAR_AI`)

코드가 날짜와 자리를 계산하고, 강한 AI 가 그 사실만 보고 글을 쓰고, 코드가 글을 다시 사실과 맞춰 본다.
값은 그대로 25 크레딧이고 DB 마이그레이션은 없다. 켜기 전에 산 리포트와 끈 뒤의 리포트는 모두 그대로 열린다.

```
차감 전   사실 계산 → 표 리포트 완성(저장할 문자열까지) → 사실표(sheet)
차감      위의 돈 흐름 그대로, 한 번
차감 뒤   AI 가 쓴다 → 검사 → (틀린 곳이 있으면 한 번만 다시) → 저장
```

- [`prepareYearly.ts`](../../src/app/api/year-report/prepareYearly.ts) 가 차감 전 일을,
  [`writeYearly.ts`](../../src/app/api/year-report/writeYearly.ts) 가 차감 뒤 일을 한다. 두 번째 시도도 같은
  요청 · 같은 행 안이라 `consumeCredits` 를 다시 지나지 않는다.
- AI 에게 가는 요청은 많아야 두 번이다. 첫 글은 170초에 서버가 끊고(더 쓰면 버릴 글에 돈을 낸다), 모든 것은
  270초에 끝난다. 남은 30초는 저장할 시간이다. 저장이 끝나기 전에는 응답을 닫지 않는다.
- 저장할 것이 언제나 있다. 그래서 AI 때문에 환불하는 일은 없고, 환불은 저장이 두 번 다 안 될 때만 `keep()` 이
  한 번 한다. 저장하는 것은 이렇게 정한다:

| 일어난 일                                                      | 저장                                             |
| -------------------------------------------------------------- | ------------------------------------------------ |
| 검사를 통과한 글                                               | AI 글 + 표 리포트                                |
| 틀린 곳이 있고 60초 넘게 남았음                                | 틀린 곳 목록과 함께 한 번 다시 쓰게 하고 또 검사 |
| 그래도 틀린 곳이 몇 달(넷까지)의 줄에만 있음                   | AI 글, 그 달들은 표 리포트의 글                  |
| 줄이 끊김 · 빈 글이고 100초 안에 일어남                        | 같은 요청으로 한 번 새로 쓰게 하고 검사          |
| 다른 곳이 틀림 · 거절 · 잘림 · 두 번째도 안 됨 · 170초 넘음    | 표 리포트                                        |
| 만 19세 미만(오늘 또는 새해 첫날) · 나이를 모름 · 모델 키 없음 | 표 리포트, AI 에게 요청하지 않음                 |

- AI 는 산 사람이 고른 답(혼자 · 둘 · 말하지 않음)의 글 하나만, 산 사람의 언어로만 쓴다. 다른 답과 다른
  언어로 바꾸면 표 리포트의 글이 열린다.
- AI 가 받는 것은 지시문([`yearAiReportPrompt.ts`](../../src/lib/prompts/yearAiReportPrompt.ts))과 사실표뿐이다.
  사실표에 나이와 성별, 그리고 생일로 계산한 것(여덟 글자 · 행성 자리 · 날짜들)은 있고 생년월일 · 시각 ·
  도시 · 이름은 없다. 지시문에 규칙을 더하지 않는다 — 더할 때마다 글이 나빠졌다. 사실이 틀리면 사실표를, 못 잡으면 검사를 고친다.
- 사실표는 같은 날들을 두 번 다르게 말하지 않는다: 고비와 겹치는 빡빡한 주는 한 구간으로 적고, 부탁하기
  좋은 주가 수성 역행과 겹치면 그때는 묻기만 하고 서명은 앞뒤에 하라고 적는다. 독자의 직업은 모르므로
  부탁할 날의 줄에 구직과 자기 가게의 뜻도 적는다.
- 초안은 서버를 떠나지 않는다. 브라우저로는 살아 있다는 표시와 마지막 칸만 간다(`streamClaudeAsSSE` 의
  `sendText: false`). 로그에는 끝난 까닭의 코드 · 초 · 리포트 id 만 남는다(`[year-report] written`, 카운터
  `year_report.ai`, 저장한 뒤에 센다). 깨져서 온 응답도 길이만 적는다(`callClaude` 의 `privateText`). 코드 목록은 [`ai/types.ts`](../../src/lib/destiny/twoReports/ai/types.ts) 의 `AiOutcome`.
- 창을 닫아도 쓰기 · 검사 · 저장은 끝까지 간다. 기다리는 화면은 `/year-report/[id]` 다: 산 뒤 바로 이
  주소로 가고, 가장 좋은 날의 문장과 그림을 먼저 보여 준다. 그 셋(라벨 · 문장 · 그림)은 캐시
  `year-waiting:v1:<id>` 에 15분 있고 출생 값은 없다. 캐시가 비면 제목만 보인다.
- 저장: v4 봉투 `{v:4, answer, report}` = 표 리포트, v5 = v4 + `ai`(언어 · 답 · 글 · 글에만 나온 날 · 표에서 온
  달). `ai` 가 상했으면 표 리포트로 연다([`stored.ts`](../../src/lib/destiny/twoReports/stored.ts)).
- **내보내는 순서**: v5 를 읽는 코드를 `YEAR_AI` 를 비운 채 먼저 내보내고, 스위치는 그다음 릴리스에서 켠다.
  v5 행이 하나라도 있으면 그 첫 릴리스보다 앞으로 되돌리지 않는다 — 더 오래된 코드는 v5 를 읽지 못해 산
  리포트가 조각난 글로 보인다. 문제가 생기면 되돌리지 말고 스위치를 끈다.
- 화면([`AiReport.tsx`](../../src/components/twoReports/AiReport.tsx)): 제목과 첫 문장, 날짜 여섯 줄, 이야기 부분들,
  눌러서 여는 열두 달, 한 장 달력. 글에만 나온 날은 일 · 돈 · 대화를 서로 다른 모양으로 그리고 날짜를 표
  위에 적는다. 말해 볼 문장은 따로 선다. 이 세 줄은 AI 가 아니라 코드가 쓴다 — 태어난
  시각이 없을 때의 한계, 둘인 사람에게 보이는 도움 전화, "The dates are calculated. The text was written by
  an AI."
- 달력 파일은 표 리포트의 날에 AI 글에만 나온 날을 더한다.

## 데이터

- 엔진 달력: `buildYearCalendar(cross, facts, tz, now)` ([`calendarModel.ts`](../../src/lib/destiny/yearReport/calendarModel.ts)) —
  구간(clear · mixed), your call(구간을 쉬라고 하지 않는다), 동그라미 칠 날 3, 표시한 날, 14달, 입춘 ·
  다음 입춘 시각(보는 사람 tz), 출생 시각을 몰라 빠진 것.
- 저장: v3 봉투 `{v:3, schemaVersion:'year-calendar-v3', cross, calendar, text, …}`
  ([`reportSchema.ts`](../../src/lib/destiny/yearReport/reportSchema.ts)). 보기 · 파일 · 공유는 저장된
  달력을 읽을 뿐 엔진 · 모델을 다시 돌리지 않는다.
- 글 검사: [`validate.ts`](../../src/lib/destiny/yearReport/validate.ts) — 본문 필드는 쉬운 말(전문 용어는
  why 칸에만), 날짜는 그 ref 의 엔진 날짜만, 결 낱말 규칙, 길이 상한. 걸린 필드만 템플릿으로 바꾼다.
  모양뿐 아니라 뜻도 본다(ref 정체성, `mismatch`): 고정된 날(새해 · 음력설 · 생일 · 식 · 해 끝)은 제
  이름을 쓰고 제목에 다른 날 이름을 쓰지 않는다(한 줄의 "식 이틀 뒤" 같은 참말은 괜찮다), whySky 는 그
  ref 의 행성(또는 식)과 내 점을(쉬운 이름 — "top of your birth chart", "planet of love" — 도 된다),
  whySaju 는 그 ref 의 사주 달 동물을 말한다(영어는 다른 달 동물만 말하면 걸린다). 영어 구간 · 정점 날
  제목이 다른 영역(사람 · 일 · 집 · 생각)만 말해도 걸린다. 글이 다른 ref 로 밀리거나 바뀌면 그 카드는
  템플릿이 된다. 첫 초안을 다시 쓰게 하는 판정(4개)에서는 걸린 카드 하나를 하나로 세고, 다시 쓰기 지시에
  카드마다 이유를 적는다. 출생 시각을 모르면 상승궁 · 차트 꼭대기 · 하우스 · 시주 · 올해의 주제를 근거로
  말하는 필드가 걸린다(`masked`, "몰라서 못 본다"는 문장은 괜찮다). 칩 이름 중복도 걸리고, 그때 칩으로
  지은 한 줄도 같이 템플릿이 된다.
- 서명 이름(그림 한 줄)은 엔진 것(`signatureLabel`) — 미리보기 · 리포트 · 공유 카드가 같은 이름이다.
- 출생 시각을 모를 때: 달 자리를 대강만 아는 접촉(달 `~`)은 같은 결이어도 'mixed' 이고 동그라미 칠 날에서
  빠진다. 날짜가 움직이는 폭을 점마다 적는다(`skySpreadOf`: 빠른 행성 한 주 이상, 달 몇 주~몇 달, 식은 날짜
  그대로 · 닿는지만 불확실). `/2027` 미리보기도 사기 전에 '볼 수 없는 것'을 한 줄로 보여 준다.
- 화면 모델: [`calendarView.ts`](../../src/lib/destiny/yearReport/calendarView.ts) — 컴포넌트
  (`src/components/yearReport/`)는 이 모델만 그린다.

## 무료 미리보기 첫 화면

`buildYearPreviewView` 의 `lead` · `cross`(성장 계획 #6) — 개인적이고 확인할 수 있는 것부터 보인다.

- 큰 글: 내 시간의 사주 새해(입춘 순간, 엔진의 KASI 절입 — 보는 사람 tz 로 'Wed, Feb 3, 8:46 PM'). 입춘은
  한 번만 쉬운 말로 설명한다.
- 그다음 첫 중요한 몇 주(무료): 날짜 + 삶의 쪽, 열린 세 줄("Korean saju → work" · "Your birth chart →
  work" · "Same part of life: Work, Apr 6 – May 4"). 두 줄의 영역은 수렴의 정의상 늘 같다.
- 만나는 횟수(상한 5)는 해 막대 밑 작은 글로만. 서명 이름(그림 한 줄)은 구매 칸 뒤로.
- 해 표시는 한 줄(작은 도장 + 'Fire Goat year · A free look before you unlock' — 위 막대가 이미 'Your
  2027'). 출생 시각이 없을 때의 한계 안내('Without your birth time')는 사기 전에 보이되 첫 중요한 몇 주
  카드 밑에 둔다 — 머리에 두면 폰(390×664)에서 첫 몇 주가 첫 화면 밖으로 밀렸다. 안내의 끝 문장은 바뀔 수
  있는 것을 화면의 이름으로 가리킨다("the bars above and “You, in one picture” further down").
- 영어 무료 미리보기 · `/2027` 첫 화면은 'stretch' 대신 'key weeks'(산 리포트의 글은 그대로).
- 새 칸에는 첫 구간 · 입춘 · 개수만 있다 — 잠긴 구간의 날짜 · 영역 · 글은 없다(테스트
  `yearReport.previewFirstScreen.test.ts` 가 칸마다 본다).
- 출생 입력 전 첫 화면(`YearLanding`)의 입춘 한 줄은 출생 정보 없이 `ipchunUtcOf`(서버, 같은 KASI 순간) +
  `newYearClockIn`(브라우저): 서버가 짐작한 존(dp_tz 쿠키 → IP 존 → 기본 존)으로 그리고, 마운트 뒤 기기
  존(도시 존만 — UTC · Etc/\* 는 버림)으로 바꾼다.

### 무료 '나의 2027' 카드 (성장 계획 #5)

미리보기의 `card`(`Year2027CardData`) → `Year2027Card` 의 'Save my 2027 card'(무료, 오너 승인). 그림은
브라우저 캔버스(`shareCardDraw.ts` 의 `drawYear2027Card`, 1080×1920 스토리 · 1080×1350 게시물)이고 모델
호출 · 서버 저장은 없다. 글은 엔진 값과 고정 문장뿐: 내 시간의 사주 새해(`newYearClockIn` + 보는 사람
존 약자), 첫 중요한 몇 주(날짜 + 영역 — 무료 미리보기에 이미 보이는 것), 해 막대(잠긴 구간은 날짜 ·
영역 없이 회색 막대만), 바닥글 'Find yours free · destinypal.com/2027'(링크는
`/2027?utm_source=share&utm_medium=y27_card` — UTM 에 출생 값 없음). 이름 · 생년월일 · 출생지 · 가격은
없다(테스트 `year2027Card.test.tsx`). 휴대폰 공유 시트(파일)가 되면 시트, 아니면 PNG 다운로드 —
`year.card_saved` 는 보냈거나 저장했을 때 한 번(시트를 닫으면 세지 않음). 유료 목록의 'A card to share'
줄은 지웠다(카드가 무료라서 — 산 리포트의 내용 · 가격은 그대로).

## 우연 검사 (chance test)

[`scripts/year-chance-test.mts`](../../scripts/year-chance-test.mts) — 엔진은 그대로 돌리고, 비교군에서만
하늘 사건(트랜짓 · 달 범위 통과 줄마다 하나의 무작위 이동, 식 날짜)을 창 안 무작위 달로 옮긴다. 사주
쪽은 그대로. 시드 고정 · now 고정이라 같은 인자면 같은 결과다.

```bash
npx tsx --conditions react-server scripts/year-chance-test.mts --charts 200 --shuffles 20 --seed 2027 --out tmp/year-chance
```

2026-12-18 결과(합성 차트 200 · 차트마다 20번, seed 2027):

|                                               | 진짜  | 우연  |
| --------------------------------------------- | ----- | ----- |
| 창 수(같은 달 · 같은 영역, 상한 없이)         | 9.40  | 9.27  |
| 화면의 창 수(상한 5)                          | 4.93  | 4.91  |
| 상한 5에 닿는 차트                            | 95.5% | 94.5% |
| 하늘 사건이 사주의 같은 영역 달에 떨어지는 몫 | 45.7% | 44.1% |

뜻: "사주와 별이 N번 만난다"는 우연과 거의 같다 — 하늘 사건과 사주 닿음이 많아서 거의 누구나 상한
5에 닿는다(차트마다 진짜가 자기 우연 평균보다 많은 경우 52%, 적은 경우 46.5%). 그래서:

- 광고 · 첫 화면은 횟수로 이끌지 않는다. 이끄는 것은 내 시간의 입춘(확인할 수 있다)과 첫 중요한 몇 주
  (날짜 · 삶의 쪽)다.
- 쓰는 말: "weeks when Korean saju and your birth chart point at the same part of your life". 만남이 드물다 ·
  특별하다 · 두 체계가 맞아떨어진다는 말, "proof" · "accurate" · "confirmed" · "agree" 는 쓰지 않는다.
- 횟수는 작은 글로 남긴다(막대가 무엇인지 설명하는 데만). 날 단위 겹침도 우연 근처다(`dayCross.ts`).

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
- 인덱스를 `schema.prisma` 에도 선언(Prisma `partialIndexes` 프리뷰) — `db push` DB 도 스스로 갖게.
- 분석 이벤트(사용자 id 만: 읽은 섹션, Why 누름, ref 별 달력 추가, 공유 저장, 미리보기 → 구매).
