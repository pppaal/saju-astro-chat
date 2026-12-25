// src/lib/saju/engineVersion.ts
//
// 의존성 없는 leaf — 클라이언트 모듈(chartDataCache 의 sessionStorage 키)도 엔진 표
// 전체(saju/constants)를 끌어오지 않고 이 값만 읽게 한다. saju/constants·saju.ts 가
// 재-export 하므로 기존 import 경로는 그대로다. 버전을 올릴 때는 이 파일을 고친다.

/**
 * 사주 엔진 산식 버전. 같은 입력의 calculateSajuData 결과(네 기둥·대운 등)가
 * 바뀌는 엔진 변경마다 +1 — Redis 사주 캐시 키(CacheKeys.saju, `saju:v${N}:…`)에
 * 접혀 옛 결과가 웜 캐시로 나가지 않게 한다. saju/constants·saju.ts 가 재-export 한다. 상담사
 * 컨텍스트 캐시 키(counselor:ctx:*)도 이 값을 접는다(@/lib/cache/engineVersions ENGINE_VERSION_TAG).
 * 클라이언트 차트 캐시(lib/cache/chartDataCache birthKey)도 이 값을 접는다(CRITIQUE M4).
 *   v2: lunarLeap + timezone 을 키에 추가.
 *   v3: 년·월주·대운을 생 UT 출생 instant 와 절입 instant 비교로(OD-1, 엔진 감사 E1).
 *       진경도 보정은 시주에만. 만 나이는 민용 생일.
 *       같은 미출시 릴리스의 출생 instant 단일화(엔진 감사 E8 — RFC 5545 공백·겹침
 *       resolver, 경도 미상 = 존 기준 경도, 옛 'LMT +30' 표·DST 추정 삭제, 일주는 입력
 *       민용일)도 v3 에 함께 실린다(v2 가 마지막 출시 키). E8 만 따로 출시되면 그때 +1.
 *   v4: 첫 대운 전에는 daeWoon.current = null + preDaeun {startsAtAge}(OD-12, 엔진 감사
 *       E14 · SAJU-7). meta 에 civilBirthDate·timeZone 을 실어 /api/saju 가 캐시된 결과의
 *       current 를 요청마다 다시 고른다(SAJU-8). 절입표 1900–1939 확장(SAJU-5, OD-4).
 *   v5: 대운 목록이 만 나이를 덮도록 늘어난다(최소 10칸, 시작 나이 + 100세 이상이면 지금
 *       대운까지 — 재감사 SP-1·SI-5; 예전엔 끝난 91세 대운이 current 였다). opts.timeUnknown
 *       이면 어떤 시각 문자열이든 정오 앵커(SP-2·SDR-08). 없는 음력 날짜는
 *       InvalidLunarDateError(SP-3). 엉터리 unse.monthly 삭제(TP-10).
 *   v6: 子初換日(ST-1·ST-2, 2026-12) — 일주는 평균태양시 23:00 에 바뀐다(사주 날짜 =
 *       평균태양시 + 60분의 날짜, timezone.sajuDayOfInstant). 시주와 같은 meanSolarWallMs·
 *       같은 정수 분 반올림이고 時干은 그 일간에서. 평균태양시 23:00–24:00 출생(1990-12-31
 *       23:59 서울 庚午/丙子 → 辛未/戊子)과 시계만 자정을 넘은 서머타임·서쪽 출생(1987-07-20
 *       00:15 KDT 庚午 → 己巳)의 일주·시주가 바뀐다. lunar-javascript sect 1 외부 대조
 *       (tests/lib/saju/pillars.externalCrossCheck.test.ts). #1704 의 s5 는 子 버그가 남은
 *       엔진이고 프리뷰가 그 키에 썼을 수 있어 그 번호를 다시 쓰지 않는다 — 다음 엔진 변경은 7 이상.
 *   v7: 1970년 전 역사가 Intl 에 합쳐진 존(오슬로·레이캬비크·암스테르담·아프리카·카리브 등 96곳)의
 *       1970년 전 출생은 제 역사의 offset 으로 읽는다(lib/datetime/pre1970Offsets). 1962-07-10
 *       12:10 베르겐 午 → 巳. 그 밖의 존과 1970년 이후 출생은 결과가 같다.
 */
export const SAJU_ENGINE_VERSION = 7
