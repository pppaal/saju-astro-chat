import type { FiveElement, SibsinKind } from '@/lib/saju/types'
import type { DayFacts } from './dayFacts'

type SignalSource = 'saju' | 'astro'

type SajuSignalKind =
  | 'shinsal' // 신살 일진 활성
  | 'hyeongchung' // 형충회합 (현재 일주 vs 본명)
  | 'pillar-sibsin' // 대운/세운/월운/일주의 십신 발현
  | 'tonggeun-shift' // 대운 진입에 따른 통근 강약 변화
  | 'saju-pattern' // 격국·패턴 컨텍스트화
  | 'jijanggan' // 시기 지지의 지장간(여기·중기·정기) 본명 일간 대비 통근/암합/충
  | 'geokguk-status' // 본명 격국 성패(成敗) 상태 — 매일 점수 frame (saju-pattern 필터 통과)
  | 'gongmang' // 본명 일주 공망 2지지가 시기 지지(대운/세운/월운/일진)에 닿을 때 활성
  | 'applied-pattern' // 응용 격국 동적 매칭 (상관견관·식신제살·관인상생 등 본명+시기 페어)

type AstroSignalKind =
  | 'transit' // 트랜짓 어스펙트 (본명 → 트랜짓 행성)
  | 'natal-dignity' // 본명 5-tier Almuten 스냅샷 — 정적 본명(STATIC_NATAL_KINDS), 점수 제외
  | 'eclipse' // 일식·월식 임팩트
  | 'progression' // 2차 진행 + Solar Arc
  | 'progressed-moon' // 진행 달 어스펙트
  | 'solar-return' // Solar Return 차트
  | 'lunar-return' // Lunar Return 차트
  | 'profection' // 연주술 활성 하우스
  | 'zodiacal-releasing' // ZR 챕터
  | 'lifecycle' // 라이프사이클 마일스톤 (Saturn Return 등)
  | 'electional' // 택일 점수
  | 'moon-phase' // 달 위상 (삭/상현/보름/하현)
  | 'planetary-hour' // 행성시 (예약 — Chaldean order, 미구현)
  | 'void-of-course' // VoC
  | 'fixed-star' // 항성 컨정션
  | 'arabic-part' // 아라빅 파츠 활성
  | 'house-transit' // 트랜짓 행성의 본명 하우스 오버레이
  | 'angle-contact' // 느린 행성의 ASC/MC 컨택
  | 'midpoint' // 중점 활성
  | 'asteroid' // 4대 소행성 (Ceres/Pallas/Juno/Vesta) 본명·트랜짓 어스펙트
  | 'solar-arc' // Solar Arc directions (본명 행성 1°/년 이동 → 본명 컨택)
  | 'draconic' // 드라코닉 차트 (영혼 결) 트랜짓 컨택
  | 'harmonic' // 하모닉 차트 (특정 결 패턴 — 4/5/7/9) 트랜짓 컨택

type CrossSignalKind = 'cross-activation' // 사주-점성 동시 활성 페어 (A·B등급 매핑 사전 기반 의미 신호)

export type SignalKind = SajuSignalKind | AstroSignalKind | CrossSignalKind

export type SignalLayer =
  | 'decadal' // 대운 / ZR 메이저 / outer transit (10년대)
  | 'yearly' // 세운 / Solar Return / Profection (1년)
  | 'monthly' // 월운 / Lunar Return / Prog Moon (1달)
  | 'daily' // 일진 / 신살 / inner transit (1~7일)
  | 'hourly' // 시운 / 행성시 (1시간)
  | 'instant' // 컨정션 정점

export type Polarity = -3 | -2 | -1 | 0 | 1 | 2 | 3

export interface ActiveWindow {
  start: string // ISO datetime
  peak: string // ISO datetime — 가장 강한 순간
  end: string // ISO datetime
}

/**
 * 한 신호 = 한 시점에 활성화된 raw 단위 하나.
 * 캘린더의 모든 점수·해석은 ActiveSignal[]에서 파생됨.
 */
export interface ActiveSignal {
  id: string // 'saju.shinsal.도화.2026-05-15' 같은 고유 키
  source: SignalSource
  kind: SignalKind
  name: string // 표시명 — '도화살' / 'Saturn □ Sun'
  korean?: string // KO 표시 해석문 (흐름 한 줄)
  english?: string // EN 표시 해석문. 없으면 translateSignalLabel(name) 폴백.
  polarity: Polarity // -3 ~ +3 길흉 강도
  layer: SignalLayer // 시간 스케일
  active: ActiveWindow
  weight: number // 0~1 — layer 가중치 × intrinsic 강도
  evidence: SignalEvidence
  /**
   * 교차(kind 'cross-activation')만 — 두 부모의 작은 참조. cross-activation 이 부모 신호에서
   * 직접 적는다(추정·이름 역해석 없음). evidence 와 달리 최상위 필드라 월 셀 캐시
   * (stripEvidence — evidence 를 비움)에도 남는다. 교차가 아닌 신호에는 없다.
   */
  crossParents?: CrossParentRef
}

/**
 * 교차 신호의 부모 참조 — 사주·점성 부모 id 와 점성 부모의 구조(행성·종류·층, 트랜짓이면
 * 어스펙트·본명 접점·orb). 전체 evidence 가 아니라 '왜' 근거의 STARS 칸이 쓰는 값만 — 월 셀
 * 캐시에 교차마다 실리므로 키를 짧게 둔다.
 */
export interface CrossParentRef {
  /** 사주 부모 신호 id. */
  saju: string
  /** 점성 부모 신호 id. */
  astro: string
  /** 점성 부모의 하늘에서 움직이는 행성 — 교차의 점성 키 'Sun'. */
  planet: string
  /** 점성 부모 종류 — 신호 kind('transit' · 'lifecycle' · 'house-transit' …), 트랜짓 품위는 'dignity'. */
  kind: string
  /** 점성 부모 층. */
  layer: SignalLayer
  /** 트랜짓 부모만 — 어스펙트 키 'square'. */
  aspect?: string
  /** 트랜짓 부모만 — 본명 접점 'Moon'. */
  natal?: string
  /** 트랜짓 부모만 — 그 트랜짓 구간의 가장 좁은 orb(°, 소수 둘째 자리). */
  orb?: number
}

/**
 * 신호의 추적·디버깅용 raw 컨텍스트.
 * derivers나 UI 모달에서 "왜 이 신호가 떴는지" 풀어 보일 때 사용.
 */
export interface SignalEvidence {
  module: string // 추출기 모듈명 'saju-shinsal' 등
  detail: Record<string, unknown>
  // 자주 쓰이는 필드들 (선택)
  planets?: string[]
  houses?: number[]
  pillars?: string[]
  element?: FiveElement
  sibsin?: SibsinKind
  shinsalName?: string
  aspectType?: string
  orbDegrees?: number
}

// ============================================================================
// 캘린더 셀 — 한 (날짜, 시간) 단위의 모든 활성 신호 + 파생값
// ============================================================================

export interface CalendarCell {
  datetime: string // ISO
  signals: ActiveSignal[] // 그 시점 활성 신호 전체
  derivedScore: number // 0~100 — polarity 가중합 (우호도: 좋다/나쁘다)
  /**
   * 현저도("큰 날") — 드문(−logP) × 강한(|polarity|·weight) 신호의 지배 top-k 기여 합.
   * derivedScore(우호도)와 *직교*하는 축: 이 날이 얼마나 두드러지는가(좋고나쁨 무관).
   * groupIntoCells 가 빌드된 셀 묶음(=base-rate 모집단) 기준으로 계산. derivers/surprise.ts.
   * 모집단이 빌드 청크(보통 한 달)라 cross-chunk 절대비교엔 주의 — 청크 내 상대 현저도.
   */
  salience: number
  matchedPatterns: SignalPattern[] // 신호 조합 → 명명 패턴
  topReasons: string[] // 상위 3~5개 우호 사유 텍스트 (KO)
  cautions: string[] // 상위 3~5개 주의 사유 텍스트 (KO, topReasons mirror)
  topReasonsEn?: string[] // 우호 사유 (EN)
  cautionsEn?: string[] // 주의 사유 (EN)
  /**
   * 하루의 사실 — 그날 일주 × 본명 관계, 그날 십성, 그 현지 날짜 안에서 정확한 빠른 천체 접촉.
   * 일 단위 빌드에만 붙는다(dayFacts.ts). day cross v2(plain/dayCross.ts)의 입력.
   */
  dayFacts?: DayFacts
}

export interface SignalPattern {
  id: string
  name: string // '재성통근격', '재물 황금주간 #3'
  matchedSignalIds: string[]
  strength: number // 0~100
  description?: string // 근거 (어떤 신호 조합에서 나온 패턴)
  /** 사용자한테 보여줄 한 줄 액션 추천 */
  action?: string
  /** 패턴 발동 강조 — UI에서 "오늘 발동!" 형식으로 노출 */
  headline?: string
  // EN 표기 (없으면 KO 폴백)
  nameEn?: string
  descriptionEn?: string
  actionEn?: string
  headlineEn?: string
  /**
   * 패턴 부가 메타 — 다층 정렬 패턴이 *몇 개 층이 같은 방향인지* 카운트.
   * "5층 정렬 발동(yes/no)"이 아니라 "사주 4/5, 점성 3/4" 처럼 정밀 노출용.
   */
  meta?: { sajuLayers?: number; astroLayers?: number }
}

// ============================================================================
// 입력 / 옵션
// ============================================================================

export interface CalendarRange {
  start: string // ISO
  end: string // ISO
  granularity: 'day' | 'hour' // 기본 'day'; 'hour'는 비싼 모드
}

export interface CalendarBuildOptions {
  /** 활성화할 추출기. 미지정 시 전부 사용 */
  enabledExtractors?: SignalKind[]
  /** 패턴 매칭 활성화 (비용 있음) */
  enablePatterns?: boolean
  /** 디버그용 — evidence를 응답에 포함 */
  includeEvidence?: boolean
  /**
   * 하루를 세는 곳(date basis) — 지금 있는 곳의 존 + 좌표. 없으면 출생지(예전 그대로).
   * 일진 · 트랜짓 · 시진 · 달 위상 · 정확한 접촉의 현지 날짜와 시각이 이 존을 따른다.
   * 본명(기둥 · 차트 · 회귀 · 진행 · 프로펙션 · ZR · 대운 생일)은 늘 출생지다(cellLocation.ts).
   */
  cellLocation?: CellLocation
}

// ============================================================================
// 추출기 인터페이스 — 모든 extractor가 구현
// ============================================================================

import type { NatalContext } from './context/types'
import type { CellLocation } from './cellLocation'

export interface ExtractorContext {
  natal: NatalContext
  range: CalendarRange
  /** Swiss Ephemeris 등 무거운 호출의 캐시 핸들 */
  cache: ExtractorCache
  /**
   * 하루를 세는 곳 — 없으면 출생지. 추출기는 cellLocationOf / cellTimeZoneOf 로만 읽는다.
   */
  cell?: CellLocation
}

export interface ExtractorCache {
  get<T>(key: string): T | undefined
  set<T>(key: string, value: T): void
}

export interface SignalExtractor {
  kind: SignalKind | SignalKind[] // 한 추출기가 여러 kind 낼 수 있음
  source: SignalSource
  /** range 내 모든 활성 신호를 한 번에 뱉음 */
  extract(ctx: ExtractorContext): Promise<ActiveSignal[]> | ActiveSignal[]
}
