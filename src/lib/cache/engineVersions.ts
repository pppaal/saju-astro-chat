/**
 * 엔진 산식 버전 — 캐시 키 무효화의 단일 출처 (의존성 없는 leaf).
 *
 * 각 값은 그 계산의 출력이 바뀌는 엔진 변경마다 올린다. 캐시 키가 이 값을 접어
 * 옛 결과가 웜 캐시로 나가지 않는다. 여러 엔진 결과를 묶어 캐시하는 소비자(운명상담사
 * 컨텍스트)는 ENGINE_VERSION_TAG 를 키에 넣어, 어느 엔진이 올라가도 함께 무효화된다
 * (엔진 감사 E14 — 예전엔 counselor:ctx 키를 손으로 v13→v14 올리지 않으면 30일 동안
 * 옛 판정이 나갔다).
 *
 * 이 파일은 prisma·swisseph 같은 무거운 모듈을 import 하지 않는다 — 키를 만드는 쪽이
 * 엔진 전체를 끌어오지 않게.
 */
import { SAJU_ENGINE_VERSION } from '@/lib/saju/engineVersion'

export { SAJU_ENGINE_VERSION }

/**
 * 캘린더 엔진(사주/점성 추출기·deriver) 버전 시그니처. extractor·deriver 산식이 출력에
 * 영향 주게 바뀌면 bump → calendar-engine/persistence 의 birthKey 가 달라져
 * NatalContextCache·CalendarBuildCache 가 무효화된다.
 * (dataRetention 스윕이 옛 버전 NatalContextCache 고아 행을 지우는 기준이기도 하다.)
 */
// v3: cross-activation 산식 변경(profection/zodiacal-releasing 상징 지배성 교차
//     제외, 도화살/역마살 죽은 매핑 제거). 이 로직은 buildCalendar 안에서 돌아
//     캐시 blob 에 구워지므로, 웜 캐시가 옛 교차 신호를 계속 내보내지 않도록 bump.
// v4: 대운 커버리지 확장 매핑(정재×토성·식신×목성·비견×토성·겁재×명왕성) 추가.
//     cross-activation 추출기가 빌드 시 셀에 구우므로, 웜 캐시도 새 교차를 얻도록 bump.
// v5: 일/월 근거 커버리지 확장 — 교차 매핑 31→57쌍(달 5·태양 5·수성 5·금성 3·
//     화성 7·천을귀인×목성). 웜 캐시가 새 교차 근거를 얻도록 bump.
// v6: ZR 정통화(감사 A-1·A-2) — ① 나이 앵커를 출생년 1/1 → 실제 생일로(12월생
//     경계 최대 ~12개월 조기 발화 교정), ② Loosing-of-the-Bond 를 "7번째 사인"
//     오정의에서 Valens 점프(한 바퀴 후 반대편 진입) 규칙으로 재구현. ZR 신호
//     창·이벤트가 셀에 구워지므로 웜 캐시가 옛 경계를 계속 내보내지 않게 bump.
// v7: 자시(子時) 이중계상 교정(감사 C2) — 자시가 자정을 넘겨(23~01시) 두 날 셀에
//     걸려, 매일 셀이 자기 자시 + 전날 자시 새벽 꼬리(다른 時柱 천간) 두 개를 갖고
//     hourly 층을 이중 계상해 일점수를 부풀렸다. 각 셀은 그날 생성 시진만 남기도록
//     dedup — 점수 골격이 이동하므로 웜 캐시가 옛 점수를 계속 내보내지 않게 bump.
// v8: 절입 판정 기준 교정(엔진 감사 E1, OD-1) — 년·월주·대운수를 진경도 보정으로
//     옮긴 instant 가 아니라 생 UT 출생 instant 와 절입 instant 비교로 정한다(보정은
//     시주에만). 만 나이는 민용 생일. 본명 기둥·대운이 NatalContextCache 와 월 셀에
//     구워지므로 절입 근처 출생의 웜 캐시가 옛 기둥을 내보내지 않게 bump.
//     같은 미출시 릴리스의 신살 canon(엔진 감사 E3 — 태극·귀문·천주·도화 교정, 본명
//     삼재 제거; natalShinsal·일진 신살 점수가 바뀜)도 이 v8 에 함께 실린다. E3 만
//     따로 출시되면 그때 +1.
//     판단층 교정(엔진 감사 E4 — 강약 중심 보정, 용신 억부 정합, 화기격국 엄격 규칙;
//     natal strength·yongsin 이 NatalContextCache 에 구워지고 사주 추출기 극성이 모두
//     용신 기준이라 셀 점수가 바뀜)도 같은 미출시 릴리스라 v8 에 함께 실린다. E4 만
//     따로 출시되면 그때 +1.
//     점성 타이밍 교정(엔진 감사 E5 — 프로펙션 whole-sign, 진짜 Solar Arc·자기각
//     제외, 토성·목성 회귀 정확 일시; profection·solar-arc 신호와 lifecycle 마디가
//     셀·인생 흐름에 구워짐)도 같은 미출시 릴리스라 v8 에 함께 실린다. E5 만 따로
//     출시되면 그때 +1. (트랜짓 차트는 TRANSIT_CHART_CACHE_VERSION 으로 따로 센다.)
//     시간 미상 삼주 분석(엔진 감사 E7 — 미상이면 시주 없이 강약·용신·격국·신살·관계·
//     오행, placeUnreliable 이면 ASC·MC·하우스 의존 신호 제외)도 같은 미출시 릴리스라
//     v8 에 함께 실린다. 미상·출생지 미상 플래그는 birthKey 에도 접는다 — 정오 앵커
//     '12:00' 이 실제 정오 출생과 같은 키로 섞이지 않게.
//     출생 instant 단일화(엔진 감사 E8 — 사주·점성 공용 RFC 5545 resolver, 경도 미상 =
//     존 기준 경도, 옛 'LMT +30' 표·DST 추정 삭제; 본명 시주와 시진 경계가 바뀜)도
//     같은 미출시 릴리스라 v8 에 함께 실린다. E8 만 따로 출시되면 그때 +1.
//     (E14 의 첫 대운 전 current=null 은 캘린더와 무관 — 캘린더 대운 창은 이미
//     startYear 부터라 bump 없음. 1900–1939 출생은 예전엔 throw 라 캐시된 행이 없다.)
// v9: 교차 범위 불변(엔진 감사 E9 — X1·X2·X3·F1·X4·X5·X10). 트랜짓·품위·달 위상 창을
//     범위 밖까지 이어 진짜 run 과 그 run 의 최소 orb 로, 子時를 민용일 안 두 조각(같은
//     時柱)으로, 교차 부모는 정통 기둥·시진·신살 × 실제 활성 행성만(오행 흐름·지장간·
//     행성시 제외), 교차 dedup 은 (셀, name, layer). 월 셀·포커스 1일 셀('day:' 키 — birthKey
//     를 접으므로 함께 무효화)에 구워지므로 bump.
// v10: 교차 교리(엔진 감사 E11 — X6·X7·X5·F5, OD-9·OD-10). 교차는 두 부모가 매핑 방향에
//     동의할 때만 부호(반대 부모·0·0 부모는 0), layer 는 좁은 부모 층(시진 교차는 hourly 로
//     남아 톤 밖)·밴드도 그 층에서, 솔라 아크·2차 진행·진행 달은 교차 키 아님, 도화×화성
//     은퇴. 교차 신호가 셀에 구워지므로 bump.
// v11: 점성 일관성(엔진 감사 E13 — ASTRO-5·6·8·10·11·13·12). 행성시는 실제 일출(swe_rise_trans)
//     기준·일출 전은 전날 행성일, ZR L3/L4 는 위 층의 1/12(2.5일·5시간 — L3 결 풀림이 긴 L2
//     에서만), 택일 classifyAspects 는 순서 없는 서로 다른 쌍(택일 신호가 처음 발화),
//     섹트는 태양 고도(극권 출생의 lot·ZR 시작·삼분성 교정), VoC 끝은 실제 달 진입 시각,
//     카이런 회귀 실측. 셀·NatalContext 에 구워지므로 bump.
// v12: 교차 키 정리(오너 결정 14·15) — 솔라·루나 리턴은 교차 키가 아니다(회귀 주기 구간,
//     단독 점성 신호로만 남음 — 2026-11 표본+시드 20명에서 교차의 16.6% 가 회귀 부모였다),
//     천을귀인×목성 매핑 은퇴(일 층 신살 × 월 밴드라 발화 불가였음 — 출력 영향 없음).
//     교차 신호가 셀에 구워지므로 bump. 운명상담사 컨텍스트 키는 ENGINE_VERSION_TAG 로 따라온다.
// v13: 정오 앵커로 섹트를 지어내지 않는다(F5, OD-5). 출생시각 미상이면 NatalContext.astro.sect
//     = null(예전엔 정오 태양이라 거의 늘 'day'), 출생지만 미상이면 존 기준점 태양 |고도| < 3°
//     일 때 null. 섹트가 null 이면 품위 추출기의 삼분성은 참여 지배성만 센다(트랜짓 품위·본명
//     Almuten 신호가 바뀜). NatalContextCache·월 셀에 구워지므로 bump — 시각·출생지를 아는
//     출생은 출력이 같다. 운명상담사 컨텍스트(프로펙션 줄 생략)도 ENGINE_VERSION_TAG 로 함께 무효화.
// v14: 대운 목록이 만 나이를 덮도록 늘어난다(재감사 SP-1·SI-5, G1) — 시작 나이 + 100세
//     이상인 출생은 NatalContext.saju.daeun 에 지금 대운이 들어가 대운 창·Life 현재 대운이
//     생긴다(그 외 출생은 출력이 같다). NatalContextCache·월 셀에 구워지므로 bump.
//     운명상담사 컨텍스트도 ENGINE_VERSION_TAG 로 함께 무효화.
//     같은 웨이브(재감사 G4)의 캘린더 사주 신호 교정 — 반합·국 완성 삼합/방합, 암합 파합자
//     대칭, 천라지망 짝 완성 활성, 현침·괴강 — 도 이 v14 에 함께 실린다(웨이브당 한 번).
//     재감사 G2 의 사주 기간 창(셀 = 출생지 민용 날짜, 절입이 든 현지 날이 새 세운·월운,
//     용신·통근 대운 = 만 나이 생일 경계, periodPillars)도 같은 v14 로 월 셀을 무효화한다.
//     재감사 G5 — 서머타임 전환일의 시진 창(경계 = 절대 instant), 시진 신호의 실제 시계 창
//     (detail.clockStart·clockEnd·centerUtc), 고위도 여름 자정 직후 행성시 — 도 이 v14 에 실린다.
// v15: 점성 신호를 실제 하늘로(재감사 G7). VoC 는 태양~명왕성(노드 제외)·움직이는 위치·실제 달
//     진입(이분법)으로(보이드 날 약 1/5 이 새로 잡히고 끝 시각이 최대 44분 바뀜 — 택일 점수의
//     moonNotVoid 도), 항성 표를 카탈로그 RA·Dec 에서 다시 만듦(Castor·Pollux 30°, Alioth 10°,
//     분→소수 오기 0.07–0.4° 정정 — 항성 합 날짜 이동), 트랜짓 ASC·MC 는 항성 합 대상 아님.
//     같은 스테이지의 창 교정 — 노드 합 창을 오브 밖 날에서 분리, 본명 Almuten 은 교차 부모
//     아님·창은 민용 연도, 하우스 오버레이·앵글 컨택 창은 범위 밖까지 이은 실제 진입·이탈
//     정오(신호·교차 id·창이 빌드 범위와 무관) — 도 이 v15 에 실린다.
//     월 셀·포커스 1일 셀에 구워지므로 bump. 운명상담사 컨텍스트(본명 항성 블록)도
//     ENGINE_VERSION_TAG 로 함께 무효화.
//     재감사 G8 도 이 v15 에 실린다(웨이브당 한 번) — 시간·도시 미상이면 운명상담사 컨텍스트의
//     트랜짓·일식이 본명 ASC/MC·행운점·버텍스를 대상으로 잡지 않고 식점 하우스를 달지 않으며,
//     시간 미상이면 남은 시각 문자열이 아니라 정오 앵커로 NatalContext.input(리턴·진행 입력)을
//     만든다. 운명상담사 컨텍스트 키는 ENGINE_VERSION_TAG 로 따라온다.
// v16: 본명 Almuten 스냅샷이 정적 본명 kind 'natal-dignity'(STATIC_NATAL_KINDS)라 일 점수·근거
//     사다리·수렴 무게에서 빠진다(G13, docs/운흐름.md §0.5.8 '일부러 제외'). 본명 격국명·패턴·
//     일주 archetype 신호의 창·id 가 민용 연도 단위(빌드 범위와 무관), 격국 성패는 범위가 닿는
//     민용 날짜마다. 교차 매핑 meaning.en 머리가 칩 정본 이름(역마 'Traveling Horse', 양인
//     'Blade Edge')을 쓴다 — topReasonsEn 줄이 바뀐다. 월 셀·포커스 1일 셀에 구워지므로 bump.
//     격국 EN 이름 단일 표(saju/geokgukNameEn)로 운명상담사 컨텍스트의 격국 줄도 바뀌며
//     ENGINE_VERSION_TAG 로 함께 무효화된다.
// v17: 교차 신호가 부모 참조를 싣는다(G14 — ActiveSignal.crossParents: 두 부모 id, 점성 부모의
//     행성·종류·층, 트랜짓이면 어스펙트·본명 접점·orb). evidence 를 비운 월 셀에도 남아 '왜'
//     근거의 점성 구조를 이름으로 추정하지 않는다(calendar-view/astroDetail). 신호 판정·점수는
//     그대로지만 셀 모양이 바뀌므로 월 셀·포커스 1일 셀 캐시를 무효화한다.
//     같은 웨이브의 신살 EN 이름 단일화(Life 신살 줄·운명상담사 컨텍스트가 SHINSAL_NAME_EN —
//     'Traveling Horse'·'Blade Edge'·'Heavenly Benefactor')도 이 v17 에 실린다. 운명상담사
//     컨텍스트 키는 ENGINE_VERSION_TAG 로 따라온다.
// v18: 셀에 구워지는 EN 문구를 미국식 철자로(QA R-CA-7 — 교차 매핑 meaning.en 'Favours' →
//     'Favors' · 'licences' → 'licenses' · 'centre' → 'center', 품위 라벨 'honoured' → 'honored',
//     간지 흐름 'colour' → 'color'). 신호 판정 · 점수는 그대로, 월 셀 · 포커스 1일 셀의 문구만 바뀐다.
// v19: 子初換日(ST-1·ST-2, 2026-12) — 본명 일주가 평균태양시 23:00 에 바뀌어(SAJU_ENGINE_VERSION 6)
//     NatalContextCache 의 본명 기둥·십신 기준 일간이 달라질 수 있고, 캘린더 시진(saju-hour)의 時干이
//     조각마다 그 사주 날짜의 일간에서 나온다(자정에서 나뉜 두 子 조각은 서로 다른 時柱, 늦은 조각은
//     다음 날 일간). hourly 신호 id·교차가 월 셀·포커스 1일 셀에 구워지므로 bump. #1704 의 v18 은
//     子 버그가 남은 엔진이고 프리뷰가 그 키에 썼을 수 있어 건너뛴다 — 다음 엔진 변경은 'v20' 이상.
//     운명상담사 컨텍스트 키는 ENGINE_VERSION_TAG 로 따라온다.
// v20: 일식·월식 신호의 정점·±14일 창을 출생 tz 민용 날짜로(캘린더 감사 engine-accuracy-18 —
//     최대식 UTC 날짜를 그대로 써서 서울·시드니에선 하루 이르게 떴다). foundation Eclipse 에
//     peakUtc 가 실리고, 식 신호의 active 창·detail 이 바뀌어 월 셀·포커스 1일 셀에 구워지므로 bump.
//     운명상담사 컨텍스트 키는 ENGINE_VERSION_TAG 로 따라온다.
// v21: 하루 판정을 그날 사실로(cal3 cross-v2-spec · correctness · clarity, 2026-12). 셀에 그날 사실
//     (dayFacts — 일주 × 본명 관계, 그날 십성, 그 현지 날짜 안에서 정확한 빠른 천체 접촉)이 붙고,
//     일 등급 보정 A+B+C(기신 오행을 만드는 합은 −|p| + 해석문 한 문장, 간지 흐름 줄은 용신 부호·
//     중립이면 없음, 일 점수 top-8 의 신살은 하나까지). 트랜짓 층은 실제 창 길이로(달만 daily),
//     ZR L3·느린 행성 로트 접촉도 daily 아님. 출생시각 미상이면 본명 달로 가는 트랜짓을 뺀다.
//     달 위상은 정확한 경계 순간의 현지 날짜(lunations.ts, 극성 0). 일식 문구가 어스펙트를 그대로
//     말하고 '~6개월' 약속을 지웠다. 교차 매핑 meaning 의 돈·건강·법·안전 단정을 경향 문구로.
//     큰 날의 양 체계 수렴은 그날의 하늘 사건이 있어야 한다(convergence). evidence 를 비운
//     월 셀도 시진 창 필드(라벨·시계 구간·한가운데 순간·時柱·십성)를 남겨 하루 시트를 월 셀로
//     만든다. 셀 모양·문구·점수가 바뀌어 월 셀·포커스 1일 셀에 구워지므로 bump. 운명상담사
//     컨텍스트 키는 ENGINE_VERSION_TAG 로 따라온다.
// v22: 출생시각 미상이고 그날 사인을 넘은 행성(NatalContext.astro.signChanges) — 'Your chart in plain
//     words'·인생 흐름 소개가 정오 사인 하나 대신 두 사인을 말한다. NatalContextCache 에 구워지므로
//     bump — 시각을 아는 출생은 출력이 같다.
//     1970년 전 역사가 합쳐진 존의 출생 instant 교정(SAJU_ENGINE_VERSION 7)도 같은 미출시 릴리스라
//     v22 에 함께 실린다. 정류 둘레의 짧은 두 번 통과로 시작하는 생애주기 마디의 첫 날짜도 같다.
export const CALENDAR_ENGINE_VERSION = 'v22'

/**
 * 본명 차트 캐시(CacheKeys.natalChart, `natal:v${N}:…` — 인스턴스 안에서만, Redis 없음).
 *   v2: timeZone 을 키에 추가.
 *   v3: natalToJD 가 사주와 같은 RFC 5545 resolver 를 쓴다(엔진 감사 E8) — 서머타임
 *       공백·겹침 시각의 차트가 1시간 옮겨 가므로 옛 차트를 버린다.
 *   v4: 1970년 전 역사가 Intl 에 합쳐진 존의 1970년 전 출생 instant(lib/datetime/pre1970Offsets).
 */
export const NATAL_CHART_CACHE_VERSION = 4

/**
 * 트랜짓 차트 버전. 차트는 이제 한 빌드 안에서만 나눠 쓰고 Redis 에 두지 않는다
 * (calendar-engine/ephe-cache) — 값은 ENGINE_VERSION_TAG 로 상담사 컨텍스트 키에만 접힌다.
 *   v2: timeZone 을 키에 추가.
 *   v3: isoToJD 가 'Z'·±hh:mm 접미사를 절대 순간으로 존중(엔진 감사 E5, ASTRO-4).
 *       접미사 없는 벽시계 경로도 natalToJD 와 같은 RFC 5545 resolver 로(F2 — 겹침 시각이
 *       서버 날짜와 무관하게 첫 번째 instant)는 같은 미출시 릴리스라 v3 에 함께 실린다.
 */
export const TRANSIT_CHART_CACHE_VERSION = 3

/**
 * Hellenistic 정적 분석 캐시(destiny/astroFacts, `hellenistic:v${N}:…` — 인스턴스 안에서만).
 *   v2: 섹트를 태양 고도로(엔진 감사 E13, ASTRO-10) — 섹트가 lot·ZR 시작·삼분성을 정하므로
 *       극권 출생의 옛 결과를 버린다. ZR L3/L4 단위(OD-11)도 함께.
 *   v3: NATAL_CHART_CACHE_VERSION v4 와 같은 출생 instant 교정.
 */
export const HELLENISTIC_CACHE_VERSION = 3

/**
 * 엔진 버전 묶음 태그 — 여러 엔진 결과를 함께 캐시하는 키에 넣는다.
 * 예: 's7.cv22.n4.t3.h3'(현재 값). 어느 값이 올라가도 태그가 바뀐다.
 */
export const ENGINE_VERSION_TAG = [
  `s${SAJU_ENGINE_VERSION}`,
  `c${CALENDAR_ENGINE_VERSION}`,
  `n${NATAL_CHART_CACHE_VERSION}`,
  `t${TRANSIT_CHART_CACHE_VERSION}`,
  `h${HELLENISTIC_CACHE_VERSION}`,
].join('.')
