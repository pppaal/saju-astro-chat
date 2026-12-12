import { createHash } from 'node:crypto'
import type {
  ActiveSignal,
  CalendarBuildOptions,
  CalendarCell,
  CalendarRange,
  SignalExtractor,
} from './types'
import type { NatalContext } from './context/types'
import { createCache } from './cache'
import { STATIC_NATAL_KINDS } from './signalTaxonomy'
import { attachDayFacts } from './dayFacts'
import { cellLocationKey } from './cellLocation'

// 등록된 extractor — 새 추출기 추가 시 여기 import + getRegisteredExtractors에 push
import sajuShinsalExtractor from './extractors/saju-shinsal'
import sajuPillarExtractor from './extractors/saju-pillar'
import sajuHyeongchungExtractor from './extractors/saju-hyeongchung'
import sajuTonggeunExtractor from './extractors/saju-tonggeun'
import sajuTwelveStageExtractor from './extractors/saju-twelve-stage'
import sajuYongsinExtractor from './extractors/saju-yongsin'
import sajuPatternExtractor from './extractors/saju-pattern'
import sajuHourExtractor from './extractors/saju-hour'
import sajuElementFlowExtractor from './extractors/saju-element-flow'
import sajuIljuArchetypeExtractor from './extractors/saju-ilju-archetype'
import sajuJohuYongsinExtractor from './extractors/saju-johu-yongsin'
import sajuShinsalActivationExtractor from './extractors/saju-shinsal-activation'
import sajuElementBalanceExtractor from './extractors/saju-element-balance'
import sajuJijangganExtractor from './extractors/saju-jijanggan'
import sajuGeokgukExtractor from './extractors/saju-geokguk'
import sajuGongmangExtractor from './extractors/saju-gongmang'
import sajuAppliedPatternExtractor from './extractors/saju-applied-pattern'
import { extractCrossActivations } from './extractors/cross-activation'
import astroTransitExtractor from './extractors/astro-transit'
import astroEclipseExtractor from './extractors/astro-eclipse'
import astroProfectionExtractor from './extractors/astro-profection'
import astroLifecycleExtractor from './extractors/astro-lifecycle'
import astroZRExtractor from './extractors/astro-zr'
import astroArabicPartExtractor from './extractors/astro-arabic-part'
import astroFixedStarExtractor from './extractors/astro-fixed-star'
import astroReturnExtractor from './extractors/astro-return'
import astroProgressionExtractor from './extractors/astro-progression'
import astroMoonPhaseVocExtractor from './extractors/astro-moon-phase-voc'
import astroElectionalExtractor from './extractors/astro-electional'
import astroDignityExtractor from './extractors/astro-dignity'
import astroMoonNodesExtractor from './extractors/astro-moon-nodes'
import astroHouseTransitExtractor from './extractors/astro-house-transit'
import astroPlanetaryHourExtractor from './extractors/astro-planetary-hour'
import astroSolarArcExtractor from './extractors/astro-solar-arc'

// derivers
import { deriveScore } from './derivers/score'
import { deriveTopReasons, deriveCautions } from './derivers/summary'
import { derivePatterns } from './derivers/patterns'
import { computeBaseRates, cellSurprise } from './derivers/surprise'

/**
 * 캘린더 엔진 진입점.
 *
 * 1. NatalContext + range를 받아
 * 2. 등록된 extractor를 모두 실행해 ActiveSignal[]을 모으고
 * 3. CalendarCell[]로 그룹핑 + derivers로 점수·패턴·요약 계산
 *
 * 점수는 부산물 — 신호 다발 자체가 데이터의 본질.
 */
export async function buildCalendar(
  natal: NatalContext,
  range: CalendarRange,
  options: CalendarBuildOptions = {}
): Promise<CalendarCell[]> {
  const cache = createCache()
  // 하루를 세는 곳 — 옵션이 없으면 ctx.cell 도 없다(추출기가 출생지를 그대로 읽는다: 바이트 동일).
  const ctx = options.cellLocation
    ? { natal, range, cache, cell: options.cellLocation }
    : { natal, range, cache }

  // 1) 활성 추출기 결정
  const extractors = getRegisteredExtractors().filter((ex) => {
    if (!options.enabledExtractors) return true
    const kinds = Array.isArray(ex.kind) ? ex.kind : [ex.kind]
    return kinds.some((k) => options.enabledExtractors!.includes(k))
  })

  // 2) 모든 extractor 병렬 실행 → 신호 평탄화
  const signalArrays = await Promise.all(extractors.map((ex) => ex.extract(ctx)))
  // 출생시각/출생지 미상 — ASC·MC·하우스(와 그로부터 계산한 lot)에 기대는 점성 신호는
  // 정오 앵커·기본 좌표 폴백 차트의 날조라 뺀다(CALCULATION_SPEC §6). cross-activation 이 그
  // 신호를 재료로 쓰지 않도록 post-pass 전에 거른다.
  // 출생시각 미상이면 본명 달 위치도 최대 ~6.5° 불확실하다 — 본명 달에 기대는 신호(본명 달로
  // 가는 트랜짓 · 일식/월식, 본명 달 기준의 진행 · 솔라 아크 · 루나 리턴)는 믿을 수 없어 뺀다
  // (v21, cal3 correctness: LA 사례에서 63건이 1월 6일의 점수를 움직였다; 일식이 본명 달에
  // 닿으면 큰 날까지 만들었다). 움직이는 달(트랜짓 달)은 실제 하늘이라 그대로 둔다.
  const timeUnknown = natal.saju.timeUnknown === true
  const allSignals = signalArrays
    .flat()
    .filter(
      (s) =>
        !(natal.astro.placeUnreliable && isPlaceDependentSignal(s)) &&
        !(timeUnknown && isNatalMoonDependentSignal(s))
    )

  // 2b) Cross-activation post-pass — 사주 × 점성 동시 활성 페어 (A·B등급 매핑) 합성.
  //     표준 extractor 와 달리 *다른 추출기들의 결과* 를 입력으로 받기 때문에
  //     extract 패스 이후에 1회 실행. emit 된 cross 신호는 일반 신호처럼 tagger·
  //     groupIntoCells 를 거쳐 cell.signals 에 그대로 들어간다 (matcher 가
  //     conditions.signalKinds: ['cross-activation'] 으로 매칭).
  allSignals.push(...extractCrossActivations(allSignals))

  // 3) 시점별 그룹핑 + derivers
  const cells = groupIntoCells(allSignals, range, options)

  // 4) 하루의 사실(day cross v2 입력) — 일 단위 빌드만. 그날 일주 × 본명 관계와 그 현지 날짜 안의
  //    정확한 빠른 천체 접촉. 천체력은 묶음 전체에 한 번(~수십 ms/월).
  if (range.granularity === 'day') attachDayFacts(natal, cells, { cell: options.cellLocation })
  return cells
}

/**
 * ASC·MC·하우스에 기대는 점성 신호 kind — 하우스 통과·앵글 접촉·프로펙션(ASC 기준
 * whole-sign)·ZR(행운점·정신점 = ASC 기반 lot)·아라비안 lot.
 */
const PLACE_DEPENDENT_KINDS: ReadonlySet<string> = new Set([
  'house-transit',
  'angle-contact',
  'profection',
  'zodiacal-releasing',
  'arabic-part',
])
/** 출생 시각·장소로 정해지는 앵글 — 트랜짓·월교점·진행·일식의 대상이면 그 신호도 뺀다. */
const ANGLE_POINTS: ReadonlySet<string> = new Set([
  'Ascendant',
  'ASC',
  'MC',
  'Midheaven',
  'Descendant',
  'DSC',
  'IC',
])

/** 본명 달로 가는 트랜짓인가(트랜짓 행성 → 본명 점 순서의 evidence.planets). */
export function isTransitToNatalMoon(s: ActiveSignal): boolean {
  return s.source === 'astro' && s.kind === 'transit' && s.evidence?.planets?.[1] === 'Moon'
}

/**
 * 본명 달 위치에 기대는 점성 신호인가 — 출생시각 미상이면 뺀다(본명 달이 ~6.5° 불확실).
 *  · transit(트랜짓 · 월교점): 본명 점 = planets[1]
 *  · eclipse: 닿는 본명 점 = planets[0]
 *  · progression: 진행 행성 → 본명 점 = planets[1]
 *  · progressed-moon: 진행 달 자체가 본명 달에서 나온다(같은 만큼 불확실)
 *  · solar-arc: 아크 행성 또는 본명 점이 달
 *  · lunar-return: 본명 달 자리로 돌아오는 순간(시각이 최대 ~12시간 어긋난다)
 */
export function isNatalMoonDependentSignal(s: ActiveSignal): boolean {
  if (s.source !== 'astro') return false
  const pl = s.evidence?.planets ?? []
  switch (s.kind) {
    case 'transit':
    case 'progression':
      return pl[1] === 'Moon'
    case 'eclipse':
      return pl[0] === 'Moon'
    case 'progressed-moon':
    case 'lunar-return':
      return true
    case 'solar-arc':
      return pl.includes('Moon')
    default:
      return false
  }
}

/** placeUnreliable(출생시각/출생지 미상) 일 때 버릴 신호인가. */
export function isPlaceDependentSignal(s: ActiveSignal): boolean {
  if (s.source !== 'astro') return false
  if (PLACE_DEPENDENT_KINDS.has(s.kind)) return true
  return (s.evidence?.planets ?? []).some((p) => ANGLE_POINTS.has(p))
}

/**
 * 추출기 레지스트리.
 * Wave 2~3에서 saju-shinsal, astro-transit 등이 여기 추가됨.
 * 각 추출기는 독립이라 하나씩 붙여도 캘린더가 점진 풍부해짐.
 */
function getRegisteredExtractors(): SignalExtractor[] {
  return [
    // ── saju (7) ──
    sajuShinsalExtractor,
    sajuPillarExtractor,
    sajuHyeongchungExtractor,
    sajuTonggeunExtractor,
    sajuTwelveStageExtractor,
    sajuYongsinExtractor,
    sajuPatternExtractor,
    sajuHourExtractor,
    sajuElementFlowExtractor,
    sajuIljuArchetypeExtractor,
    sajuJohuYongsinExtractor,
    // ── 본명 fact-layer 활성화 (natalShinsal / natalRelations / fiveElements) ──
    sajuShinsalActivationExtractor,
    sajuElementBalanceExtractor,
    sajuJijangganExtractor,
    sajuGeokgukExtractor,
    sajuGongmangExtractor,
    sajuAppliedPatternExtractor,

    // ── astro (13) ──
    astroTransitExtractor,
    astroEclipseExtractor,
    astroProfectionExtractor,
    astroLifecycleExtractor,
    astroZRExtractor,
    astroArabicPartExtractor,
    astroFixedStarExtractor,
    astroReturnExtractor,
    astroProgressionExtractor,
    astroMoonPhaseVocExtractor,
    astroElectionalExtractor,
    astroDignityExtractor,
    astroMoonNodesExtractor,
    astroHouseTransitExtractor,
    astroPlanetaryHourExtractor,
    // ── 정통 단일화 (Hellenistic) — modern esoteric 차단 ──
    // asteroid(19세기+)/midpoint(Uranian 1923)/soul-pattern(draconic+harmonic,
    // Addey 1976) 추출기는 2026-06 등록 해제 후 소비처가 없어 코드째 제거됨
    // (git 히스토리 astro-{asteroid,midpoint,soul-pattern}.ts 에서 복원 가능).
    astroSolarArcExtractor,
  ]
}

/**
 * 신호 배열을 (date, hour?) 셀로 그룹핑.
 * derivers는 다음 wave에서 채움 — 일단 구조만.
 *
 * ── Timezone / day-bucketing contract (server-TZ-independent) ──
 * 셀 키는 항상 UTC midnight(day) 또는 UTC hour 로 정규화한다. extractor 가
 * 내보내는 active window ISO 가 (1) `...Z` UTC, (2) tz-less `...T12:00:00`
 * 둘 다 들어올 수 있는데, 어느 쪽이든 **문자열 prefix slice** 로만 키를 만든다.
 * `new Date()` 파싱을 거치지 않으므로 process.env.TZ(서버 타임존)에 무관하게
 * 같은 입력 → 같은 버킷이 보장된다. (옛 버그: tz-less 문자열을 `new Date()` 로
 * 파싱하면 서버 로컬로 해석돼 Seoul/LA 서버에서 ±1일 버킷이 달라졌다.)
 */
function groupIntoCells(
  signals: ActiveSignal[],
  range: CalendarRange,
  options: CalendarBuildOptions
): CalendarCell[] {
  const cells = new Map<string, CalendarCell>()
  // 셀 키 정규화 — 순수 문자열 prefix slice. tz-less / `...Z` 모두 동일 처리.
  // day:  'YYYY-MM-DD' + 'T00:00:00.000Z'
  // hour: 'YYYY-MM-DDTHH' + ':00:00.000Z'
  // (slice(0,13) 은 'YYYY-MM-DDTHH' 까지 — tz-less·Z 무관하게 wall-clock hour
  //  prefix 를 그대로 키로 쓴다. 서버 TZ 미사용.)
  const isoForCell = (iso: string) =>
    range.granularity === 'hour'
      ? iso.slice(0, 13) + ':00:00.000Z'
      : iso.slice(0, 10) + 'T00:00:00.000Z'

  // 각 셀 timestamp 초기화
  for (const day of iterateRange(range)) {
    cells.set(day, {
      datetime: day,
      signals: [],
      derivedScore: 50,
      salience: 0,
      matchedPatterns: [],
      topReasons: [],
      cautions: [],
    })
  }

  // 신호를 활성 윈도우의 모든 셀에 push
  // 걷는 구간을 빌드 범위로 자른다 — 긴 창(대운·외행성)은 몇 년짜리라 범위 밖 수만 칸을 걸으며
  // cells.get 미스만 냈다(cal3 perf: 월 빌드 self time 11%, 10~16배 낭비). 같은 step 격자를
  // 지키므로(clampBounds) 붙는 셀은 예전과 바이트 그대로다.
  const cellKeys = Array.from(cells.keys())
  const clampBounds =
    cellKeys.length > 0
      ? { min: toUtcMs(cellKeys[0]), max: toUtcMs(cellKeys[cellKeys.length - 1]) }
      : undefined
  for (const signal of signals) {
    const startCell = isoForCell(signal.active.start)
    const endCell = isoForCell(signal.active.end)
    for (const cellKey of cellsBetween(startCell, endCell, range.granularity, clampBounds)) {
      const cell = cells.get(cellKey)
      if (!cell) continue
      cell.signals.push(options.includeEvidence ? signal : stripEvidence(signal))
    }
  }

  // 신살 이중발화 dedup — saju-shinsal(룰 재평가)과 saju-shinsal-activation
  // (본명 신살 활성)이 같은 신살을 같은 날 각자 emit 했다. 이름이 'X' vs 'X 활성'
  // 으로 달라 summary dedup(문자열 일치)을 빠져나가 점수 이중계산 + 라인 중복이
  // 났다. 같은 (kind 'shinsal', 기저 신살명)은 1개만 — impact(|polarity|×weight)
  // 큰 쪽을 첫 등장 위치에 남긴다. 한쪽 lens 만 잡은 신살은 그대로 보존.
  for (const cell of cells.values()) {
    cell.signals = dedupeShinsalSignals(cell.signals)
  }

  // 자시(子時) — saju-hour 가 민용일 안에서 子 를 두 조각(자정 직후·직전)으로 내므로
  // 어느 시진 창도 자정을 넘지 않는다(CONVENTIONS §1, 엔진 감사 X3·F1). 子初換日이라 두 조각은
  // 서로 다른 사주 날짜의 時柱다(자정 직전 조각은 다음 날 일간의 時干). 예전의 '그날 생성
  // 시진만 남기는' 꼬리 필터(감사 C2)는 시진 신호만 걷어 내고 그 꼬리로 만든 교차는 남겨,
  // 셀에 없는 부모를 가리키는 교차가 생겼다 — 원인을 없앴으니 필터도 지운다.

  // 교차 dedup — (셀, 교차 name, layer) 당 가장 센 1개(cross-activation 문서). 교차는
  // 부모 창의 교집합이라 여러 날에 걸쳐 각 셀에 들어오는데, 같은 페어가 다른 부모 조합
  // 으로 한 셀에 여러 번 붙어 toneNet·top-k 에 이중 합산됐다(엔진 감사 X2).
  for (const cell of cells.values()) {
    cell.signals = dedupeCrossSignals(cell.signals)
  }

  // derivers — 점수·패턴·요약 계산 (점수는 부산물)
  // 패턴을 먼저 검출하고, 점수 계산에 패턴 보너스 반영.
  //
  // score/pattern *및 사유 칩*(topReasons/cautions) 입력에서 *정적 본명*(명사)
  // 신호를 제외한다. 그날 가변 신호가 아니라 본명 자체 표지라 매일 같은 줄·impact
  // 를 깔아 점수를 오염시키고(강한 사주만 매일 좋음 inflate) 칩 목록도 매일 같은
  // 줄로 도배한다(예: 'geokguk-status' 가 daily·±1 로 매일 같은 칩). 본명 표지는
  // 일 tier 의 전체 signal stream(cell.signals 그대로)에 남아 카드에서 확인 가능.
  // 흐름/리포트 분리는 docs/운흐름.md §0.5.8 / RAW_DISTRIBUTION.md §2.5(🔴) 참조.
  // STATIC_NATAL_KINDS 정의: signalTaxonomy.ts (SSOT).
  for (const cell of cells.values()) {
    const scoreSignals = cell.signals.filter((s) => !STATIC_NATAL_KINDS.has(s.kind))
    cell.matchedPatterns = options.enablePatterns === false ? [] : derivePatterns(scoreSignals)
    cell.derivedScore = deriveScore(scoreSignals, cell.matchedPatterns)
    cell.topReasons = deriveTopReasons(scoreSignals, 5, 'ko')
    cell.cautions = deriveCautions(scoreSignals, 5, 'ko')
    cell.topReasonsEn = deriveTopReasons(scoreSignals, 5, 'en')
    cell.cautionsEn = deriveCautions(scoreSignals, 5, 'en')
  }

  // 현저도(salience) — derivedScore(우호도)와 직교하는 "큰 날" 축. base-rate 는
  // *이 빌드 청크* 셀 전체를 모집단으로 1회 측정 후 각 셀에 cellSurprise 적용.
  // 셀당 독립 계산이 아니라 묶음 통계가 필요해서 deriver 루프와 분리한다.
  const cellList = Array.from(cells.values())
  const rates = computeBaseRates(cellList)
  for (const cell of cellList) {
    cell.salience = cellSurprise(cell, rates).total
  }

  return cellList.sort((a, b) => a.datetime.localeCompare(b.datetime))
}

/**
 * ISO 문자열을 UTC epoch ms 로 — server-TZ 무관.
 * `...Z` / `+09:00` 등 오프셋이 명시된 문자열은 그대로 `Date.parse`.
 * tz-less(예 `2026-03-15T12:00:00`, `2026-03-15`) 는 명시적으로 UTC 로 간주
 * (`Z` 부착) 해서 서버 로컬 파싱(±tzOffset 드리프트)을 막는다.
 */
function toUtcMs(iso: string): number {
  const hasOffset = /[zZ]$|[+\-]\d{2}:?\d{2}$/.test(iso)
  if (hasOffset) return Date.parse(iso)
  // tz-less → UTC 강제. 'YYYY-MM-DD' 만 오면 'T00:00:00' 채워 자정 UTC.
  const normalized = iso.length <= 10 ? `${iso}T00:00:00Z` : `${iso}Z`
  return Date.parse(normalized)
}

function* iterateRange(range: CalendarRange): Generator<string> {
  const start = toUtcMs(range.start)
  // 경계 해석 — date-only('YYYY-MM-DD') end 는 "그 날의 끝까지"로 본다. 그래야
  // hour granularity 의 단일일 범위({start:'…', end:'…', 같은 날})가 00:00 한 칸이
  // 아니라 00~23시 전부로 펼쳐진다(시진·행성시 신호가 시각별 셀에 들어가도록).
  // 시각이 명시된 end(길이>10, 예: '…T23:00:00.000Z')는 그대로 존중하므로
  // 프로덕션(date-detail 라우트)·day granularity 동작은 바뀌지 않는다.
  const end = range.end.length <= 10 ? toUtcMs(range.end) + 86_400_000 - 1 : toUtcMs(range.end)
  const step = range.granularity === 'hour' ? 3600_000 : 86_400_000
  for (let t = start; t <= end; t += step) {
    yield new Date(t).toISOString()
  }
}

function* cellsBetween(
  startIso: string,
  endIso: string,
  granularity: 'day' | 'hour',
  clamp?: { min: number; max: number }
): Generator<string> {
  // startIso/endIso 는 이미 isoForCell 로 `...Z` 정규화된 키지만, 방어적으로
  // toUtcMs 를 거쳐 어떤 입력이 와도 서버 TZ 에 흔들리지 않게 한다.
  let start = toUtcMs(startIso)
  let end = toUtcMs(endIso)
  const step = granularity === 'hour' ? 3600_000 : 86_400_000
  if (clamp) {
    // 시작을 clamp.min 이상인 첫 격자점(start + k·step)으로 — 격자를 지켜야 예전과 같은 키만 낸다.
    if (start < clamp.min) start += Math.ceil((clamp.min - start) / step) * step
    if (end > clamp.max) end = clamp.max
  }
  for (let t = start; t <= end; t += step) {
    yield new Date(t).toISOString()
  }
}

/**
 * evidence 를 비운 셀(월 셀)에도 남기는 시진 창 필드(v21) — 하루 시트의 시간대 줄(라벨·
 * 상승궁 순간)을 월 셀만으로 만들 수 있게 한다. 예전엔 이 몇 글자 때문에 날마다 evidence 를
 * 실은 1일 빌드를 다시 돌렸다(cal3 perf: 하루 72.8ms → 월 셀에서 7.4ms). 시진 십성은
 * evidence.sibsin 이 아니라 detail.hourSibsin 으로 남긴다 — 패턴 deriver 가 evidence.sibsin 을
 * 보므로 그 자리에 두면 월 셀 점수가 바뀐다.
 */
const HOUR_WINDOW_KEYS = [
  'hourStem',
  'hourBranch',
  'windowLabel',
  'clockStart',
  'clockEnd',
  'pieceStart',
  'pieceEnd',
  'centerUtc',
  'segment',
] as const

export function stripEvidence(signal: ActiveSignal): ActiveSignal {
  const detail: Record<string, unknown> = {}
  if (signal.evidence.module === 'saju-hour' && signal.layer === 'hourly') {
    const d = (signal.evidence.detail ?? {}) as Record<string, unknown>
    for (const k of HOUR_WINDOW_KEYS) if (d[k] !== undefined) detail[k] = d[k]
    if (signal.evidence.sibsin) detail.hourSibsin = signal.evidence.sibsin
  }
  return { ...signal, evidence: { module: signal.evidence.module, detail } }
}

/**
 * 한 셀 안 신살(kind 'shinsal') 이중발화 제거. saju-shinsal 과
 * saju-shinsal-activation 이 같은 신살을 'X' / 'X 활성' 두 이름으로 emit 해
 * 점수·라인이 중복됐다. 기저 신살명(접미사 '활성' 제거)으로 묶어 impact 큰 쪽만
 * 첫 등장 위치에 남긴다. shinsal 이 아닌 신호는 순서·내용 그대로 통과.
 */
function dedupeShinsalSignals(signals: ActiveSignal[]): ActiveSignal[] {
  const impact = (s: ActiveSignal) => Math.abs(s.polarity) * s.weight
  const keyOf = (s: ActiveSignal): string | null =>
    s.kind === 'shinsal' ? `shinsal:${s.name.replace(/\s*활성\s*$/, '').trim()}` : null

  // 1차 — 키별 최강 신호 선택(동점이면 weight, 그래도 동점이면 id 로 결정론).
  const best = new Map<string, ActiveSignal>()
  for (const s of signals) {
    const k = keyOf(s)
    if (!k) continue
    const cur = best.get(k)
    if (
      !cur ||
      impact(s) > impact(cur) ||
      (impact(s) === impact(cur) &&
        (s.weight > cur.weight || (s.weight === cur.weight && s.id < cur.id)))
    ) {
      best.set(k, s)
    }
  }

  // 2차 — 원래 순서 보존, 각 키 첫 등장에서 최강 신호를 emit, 이후 동일 키는 skip.
  const emitted = new Set<string>()
  const out: ActiveSignal[] = []
  for (const s of signals) {
    const k = keyOf(s)
    if (!k) {
      out.push(s)
      continue
    }
    if (emitted.has(k)) continue
    emitted.add(k)
    out.push(best.get(k)!)
  }
  return out
}

/**
 * 한 셀 안 교차(kind 'cross-activation')를 (name, layer) 당 1개로 — 가장 센 것
 * (|polarity|×weight, 동점이면 weight, 그다음 id). 순서는 셀마다 같은 전순서라 같은
 * 후보 묶음이면 어느 범위로 빌드해도 같은 교차가 남는다(범위 불변). 교차가 아닌 신호는
 * 순서·내용 그대로 통과.
 */
export function dedupeCrossSignals(signals: ActiveSignal[]): ActiveSignal[] {
  const best = new Map<string, ActiveSignal>()
  for (const s of signals) {
    if (s.kind !== 'cross-activation') continue
    const k = `${s.name}|${s.layer}`
    const cur = best.get(k)
    if (!cur || crossOutranks(s, cur)) best.set(k, s)
  }
  if (best.size === 0) return signals
  const emitted = new Set<string>()
  const out: ActiveSignal[] = []
  for (const s of signals) {
    if (s.kind !== 'cross-activation') {
      out.push(s)
      continue
    }
    const k = `${s.name}|${s.layer}`
    if (emitted.has(k)) continue
    emitted.add(k)
    out.push(best.get(k)!)
  }
  return out
}

/** 교차 전순서 — strength(|polarity|×weight) → weight → id. */
function crossOutranks(a: ActiveSignal, b: ActiveSignal): boolean {
  const sa = Math.abs(a.polarity * a.weight)
  const sb = Math.abs(b.polarity * b.weight)
  if (sa !== sb) return sa > sb
  if (a.weight !== b.weight) return a.weight > b.weight
  return a.id < b.id
}

/**
 * 빌드 옵션을 캐시 키용 결정론적 해시로 정규화.
 *
 * `getOrBuildMonth` / 인-프로세스 memCache 는 본래 (birthKey, monthKey) 만으로
 * 키를 잡았는데, 실제 빌드된 cells 는 `includeEvidence`(evidence 포함 여부) ·
 * `enablePatterns`(패턴 매칭 on/off) · `enabledExtractors` 옵션에
 * 따라 달라진다 (index.ts groupIntoCells 참고). 지금은 모든 caller 가
 * `{ includeEvidence: true }` 한 가지만 넘겨서 충돌이 잠복해 있을 뿐이다.
 * 다른 옵션을 넘기는 미래 caller 가 잘못된 캐시 cell 을 받지 않도록 옵션을
 * 캐시 키에 접는다.
 *
 * 키만 짧고 안정적이면 되므로:
 *  - 결정론을 위해 객체 키를 정렬해 정준(canonical) JSON 으로 만든다.
 *  - cells 결과에 실제로 영향을 주는 옵션만 포함한다.
 *  - 배열 옵션(enabledExtractors)도 정렬해 순서 무관 동일 키.
 * 기존 단일 옵션 형태 `{ includeEvidence: true }` 의 해시는 안정적으로 고정된다.
 */
export function makeOptionsKey(options: CalendarBuildOptions = {}): string {
  const sortStrings = (xs?: readonly string[]) => (xs ? [...xs].sort() : undefined)
  // 정준 형태 — 키 알파벳 순, 미지정(undefined) 필드는 생략해 안정성 확보.
  const canonical: Record<string, unknown> = {}
  if (options.enabledExtractors !== undefined)
    canonical.enabledExtractors = sortStrings(options.enabledExtractors)
  if (options.enablePatterns !== undefined) canonical.enablePatterns = options.enablePatterns
  if (options.includeEvidence !== undefined) canonical.includeEvidence = options.includeEvidence
  // 셀 위치는 넘겼을 때만 — 출생지 빌드(옵션 없음)의 키는 예전과 같다.
  if (options.cellLocation !== undefined)
    canonical.cellLocation = cellLocationKey(options.cellLocation)
  const keys = Object.keys(canonical).sort()
  const json = JSON.stringify(canonical, keys)
  return createHash('sha1').update(json).digest('hex').slice(0, 16)
}

export type { ActiveSignal, CalendarCell, CalendarRange, CalendarBuildOptions } from './types'
export type { NatalContext } from './context/types'

/**
 * Test-only surface for the pure, deterministic day/hour bucketing.
 *
 * Exposed so `tests/lib/calendar-engine/calendar-tz.*` can pin that
 * signal→cell bucketing is server-TZ-independent (process.env.TZ has no
 * effect) without paying the Swiss Ephemeris cost of a full
 * `buildCalendar`. NOT part of the engine's public API — do not import
 * from product code.
 */
export const __bucketingInternals = {
  groupIntoCells,
  toUtcMs,
}
