---
title: 계산 표준 (Calculation Standards)
tags: [doctrine, ssot, auto]
status: auto-generated
---

# ⚙️ 계산 표준 (Calculation Standards)

사주·점성 계산의 **최상위 정책 선택**을 담는 코드 SSOT 의 미러. 값을 바꾸려면
문서가 아니라 [`calculationStandards.ts`](../../src/lib/config/calculationStandards.ts)
를 수정하세요 (코드가 이 값을 직접 읽습니다). 아래 표의 **읽는 곳** 열은 `npm run docs:sync`
가 `src/` 에서 찾아 채우고, 읽는 곳이 하나도 없는 키가 있으면 docs:sync(와 CI 의
`docs:sync:check`)가 실패합니다 — 문서에만 있고 코드가 안 읽는 정책 값을 막기 위해서입니다
(엔진 감사 F16, 2026-11).

**키의 뜻**

- `saju.baseTimezone` — 쓸 수 있는 timezone 이 없을 때(누락·잘못된 IANA 이름) 계산이 기대는
  마지막 기준 존. 출생·보는 사람 타임존은 `src/lib/datetime/resolveTimezone.ts` 한 곳에서 고른다:
  출생 tz = 명시 출생 tz → 출생 좌표의 tz(tz-lookup) → 이 값(경고 로그), 보는 사람 tz('오늘'·일진)
  = 요청의 기기 tz → 출생 tz → 이 값. 경도도 없으면 이 존의 기준 경도로 시주와 일주의 날 경계(子初換日)를
  정한다([[saju|사주 교리]], CONVENTIONS §1).
- `saju.daeunRounding` — 대운수 = 절입까지 일수 ÷ 3 의 **내림**, 최소 1 (CONVENTIONS §13).
- `saju.useSolarTermsForMonthlyCycles` — 월운 경계를 12절기로 (CONVENTIONS §3).
- `astrology.houseSystem` — 기본 하우스 시스템. |위도| > 66.56° 에선 Placidus 가 정의되지 않아
  Whole Sign 으로 대체한다([[astrology|점성 교리]]).
- `astrology.nodeType` — 노드 계산 방식(True Node).

관련 교리: [[saju|사주 교리]] · [[astrology|점성 교리]]

<!-- gen:calculation-standards -->
<!-- 이 표는 자동 생성됩니다. 직접 수정하지 마세요 — `npm run docs:sync`. -->

**원천:** [`src/lib/config/calculationStandards.ts`](../../src/lib/config/calculationStandards.ts)

### 사주 (Saju)

| 항목                            | 값           | 읽는 곳                                                                                                                                                                                                                                                                                                               |
| ------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `baseTimezone`                  | `Asia/Seoul` | `src/lib/cache/redis-cache.ts`<br>`src/lib/calendar-engine/cellLocation.ts`<br>`src/lib/calendar-engine/extractors/saju-hour.ts`<br>`src/lib/calendar-engine/periodPillars.ts`<br>`src/lib/datetime/resolveTimezone.ts`<br>`src/lib/datetime/timezone.ts`<br>`src/lib/destiny/sajuFacts.ts`<br>`src/lib/saju/saju.ts` |
| `daeunRounding`                 | `floor`      | `src/lib/saju/daeunAge.ts`                                                                                                                                                                                                                                                                                            |
| `useSolarTermsForMonthlyCycles` | `true`       | `src/lib/saju/unse.ts`                                                                                                                                                                                                                                                                                                |

### 점성 (Astrology)

| 항목          | 값         | 읽는 곳                                                                                                                                                                                                                                                                       |
| ------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `houseSystem` | `Placidus` | `src/app/api/astrology/route.ts`<br>`src/lib/astrology/advanced/options.ts`<br>`src/lib/astrology/foundation/astrologyService.ts`<br>`src/lib/astrology/foundation/progressions.ts`<br>`src/lib/astrology/foundation/returns.ts`<br>`src/lib/astrology/foundation/transit.ts` |
| `nodeType`    | `true`     | `src/lib/astrology/advanced/options.ts`<br>`src/lib/astrology/foundation/shared.ts`                                                                                                                                                                                           |

<!-- /gen:calculation-standards -->

## 하루의 종류 (달력)

쉬운 달력은 날마다 열세 종류 중 하나를 고른다. 아래 값은 설정이 아니라 규칙이고, 코드가 원본이다: 표
[`dayKindRules.ts`](../../src/lib/calendar-engine/plain/dayKindRules.ts), 고르기
[`dayKindPick.ts`](../../src/lib/calendar-engine/plain/dayKindPick.ts), 하늘의 사실
[`daySky.ts`](../../src/lib/calendar-engine/daySky.ts). 무엇이 전통인지는 [[saju|사주 교리]] · [[astrology|점성 교리]]의 '달력의 하루 종류에
쓰는 것'.

| 종류    | 사주                                  | 서양 점성술 |
| ------- | ------------------------------------- | ----------- |
| 데이트  | 그날 동물과 일지, 도화                | 본명 금성   |
| 가족    | 그날 동물과 년지                      | 본명 달     |
| 친구    | 비견 · 겁재의 날                      | 11 하우스   |
| 회사 일 | 그날 동물과 월지                      | 10 하우스   |
| 만들기  | 그날 동물과 시지 (시간 미상이면 편재) | 5 하우스    |
| 부탁    | 천을귀인                              | 본명 목성   |
| 대화    | 식신 · 상관의 날                      | 본명 수성   |
| 집안일  | 정재의 날                             | 6 하우스    |
| 서류    | 편관 · 정관의 날                      | 본명 토성   |
| 공부    | 편인 · 정인의 날, 문창                | 9 하우스    |
| 운동    | 건록 · 제왕 (절 · 태는 다른 날)       | 본명 화성   |
| 여행    | 역마                                  | 3 하우스    |
| 쉬기    | 묘                                    | 12 하우스   |

**우리가 정한 것** (전통에 없다):

- 각도는 06:00–24:00 에 정확한 것만. 달은 그 18시간 중 9시간 이상 그 집에 있어야 한다.
- 그날 지지가 일지와 다투면 별(도화 · 문창 · 역마)은 말하지 않는다.
- 여행과 쉬기는 말리지 않고, 부탁 · 서류 · 운동은 서양 점성술로 말리지 않는다.
- 고르는 순서: 둘 다 이유가 있는 종류 → 사주만(달이 그 집에 있으면 먼저) → 도화 · 문창만 → 서양 점성술만 → 사주, 점성술은 반대 → 이유 없음. 한 단계
  안에서는 한 달에 할 일 넷 · 미룰 일 셋까지, 이웃한 날과 다른 것, 덜 나온 것이 먼저다.
- 집안일 · 서류는 누구나 쉬는 가족의 날(12월 24 · 25 · 31일, 1월 1일, 영어판은 추수감사절도)에 없고, 회사 일은 쉬는 날에 없다.
- 만 19세 미만은 데이트 대신 친한 친구, 회사 일 대신 학교이고 도화를 쓰지 않는다.

**세어 본 것** (지어낸 24명, 2027년 8,760일): 둘 다 이유가 있는 날 18%, 사주만 71%, 서양 점성술만 7%, 이유 없음 4%. 서양 점성술이 좋다고도 말린다고도
할 수 있는 종류에서 둘이 함께 말할 때 뜻이 같은 경우 2,018번, 반대인 경우 1,994번이다. 그래서 두 이유가 나란히 있는 것은 우리가 그런 날을 먼저 고르기
때문이지 서로의 증거가 아니다: 화면의 글도 그렇게 말한다.
