// src/components/destiny-map/chat-types.ts
// Type definitions for Chat component - replacing 'any' types

import type { ReactNode } from 'react'
import type { LangKey } from './chat-i18n'
import type { Message, UserContext } from './chat-constants'

// 운명상담사 데이터 소스 — 사용자가 사주+점성 / 사주만 / 점성만 중 무엇을 이번
// 답변에 넣을지 고른다. 최소 하나는 항상 켜져 있어야 한다(UI 가 보장).
export interface DestinySources {
  saju: boolean
  astro: boolean
}

/**
 * 차트 데이터를 쓰지 않은 답(인라인 타로 결과 요약 등)에 다는 태그. 서버는 이 턴을 어떤 범위(사주만/
 * 점성만)에서도 그대로 재생한다 — 태그가 없으면 '둘 다'로 읽혀 단일 소스 답변에서 가려졌다
 * (scopePriorTurns). 배지도 달리지 않고(singleSourceOf), 재개 범위 복원에서도 건너뛴다(lastTurnSources).
 */
export const NO_CHART_SOURCES: DestinySources = { saju: false, astro: false }

/**
 * 불러온 대화의 마지막 소스 태그 — 재개한 채팅을 그 대화가 쓰던 범위(사주만/점성만/둘 다)로
 * 이어 가게 한다. 예전엔 재개하면 늘 둘 다로 돌아가, 점성만으로 하던 대화가 갑자기 사주를 섞었다.
 * 태그가 하나도 없으면(옛 저장본) null — 호출부가 현재 선택을 그대로 둔다.
 */
export function lastTurnSources(
  messages: ReadonlyArray<{ role?: string; sources?: unknown }> | null | undefined
): DestinySources | null {
  if (!messages) return null
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m?.role !== 'user' && m?.role !== 'assistant') continue
    const s = m.sources as Partial<DestinySources> | undefined
    if (!s || typeof s.saju !== 'boolean' || typeof s.astro !== 'boolean') continue
    if (!s.saju && !s.astro) continue
    return { saju: s.saju, astro: s.astro }
  }
  return null
}

// Profile type for chat component
export interface ChatProfile {
  name?: string
  birthDate?: string
  birthTime?: string
  birthTimeUnknown?: boolean
  city?: string
  gender?: string
  latitude?: number
  longitude?: number
  /** 출생지 미상(도시 미입력 — 좌표는 존 기준점 폴백). 상담사가 위치 의존 결론을 내지 않게. */
  birthCityUnknown?: boolean
  /** 출생지 시간대 — 세션 저장 시 subject 에 담아 재개 때 같은 사람 사주를
   *  정확히 복원하기 위함(시주는 출생 시간대 기준). */
  timeZone?: string
}

// Saju (Four Pillars) data structure
export interface SajuPillar {
  stem: string
  branch: string
  stemKo?: string
  branchKo?: string
  element?: string
  animal?: string
}

export interface SajuData {
  yearPillar?: SajuPillar
  monthPillar?: SajuPillar
  dayPillar?: SajuPillar
  hourPillar?: SajuPillar
  dayMaster?: string
  dayMasterElement?: string
  fiveElements?: Record<string, number>
  dominantElement?: string
  weakElement?: string
  tenGods?: Record<string, string>
  compatibility?: {
    harmonies?: string[]
    clashes?: string[]
  }
}

// Planet data for astrology
export interface Planet {
  name: string
  sign: string
  signKo?: string
  degree?: number
  house?: number
  retrograde?: boolean
}

// House data for astrology
export interface House {
  number: number
  sign: string
  degree?: number
  planets?: string[]
}

// Aspect data for astrology
export interface Aspect {
  planet1: string
  planet2: string
  type: string
  degree?: number
  orb?: number
}

// Main astrology data structure
export interface AstroData {
  planets?: Planet[]
  houses?: House[]
  aspects?: Aspect[]
  ascendant?: {
    sign: string
    degree?: number
  }
  midheaven?: {
    sign: string
    degree?: number
  }
  sunSign?: string
  moonSign?: string
  risingSign?: string
}

// Advanced astrology features
export interface AdvancedAstroData {
  draconic?: {
    planets?: Planet[]
    ascendant?: { sign: string; degree?: number }
  }
  harmonics?: {
    harmonic: number
    planets?: Planet[]
  }[]
  progressions?: {
    type: string
    date: string
    planets?: Planet[]
  }
  solarReturn?: {
    year: number
    planets?: Planet[]
    houses?: House[]
  }
  lunarReturn?: {
    month: string
    planets?: Planet[]
  }
  compositeChart?: AstroData
}

// Life prediction context for AI counselor
export interface PredictionContext {
  eventType?: string
  eventLabel?: string
  optimalPeriods?: Array<{
    startDate: string
    endDate: string
    score: number
    grade: string
    reasons: string[]
  }>
  avoidPeriods?: Array<{
    startDate: string
    endDate: string
    score: number
    reasons: string[]
  }>
  advice?: string
  tierAnalysis?: {
    tier6?: { reasons: string[]; penalties: string[] }
    tier7to10?: { reasons: string[]; penalties: string[]; confidence: number }
  }
}

// Chat component props
export interface ChatProps {
  profile: ChatProfile
  initialContext?: string
  lang?: LangKey
  seedEvent?: string
  saju?: SajuData
  astro?: AstroData
  advancedAstro?: AdvancedAstroData
  // Life prediction context (TIER 1-10 분석 결과)
  predictionContext?: PredictionContext
  // Premium features
  userContext?: UserContext
  chatSessionId?: string
  onSaveMessage?: (userMsg: string, assistantMsg: string) => void
  autoScroll?: boolean
  // RAG session ID from /counselor/init prefetch
  ragSessionId?: string
  // Auto-send initial seeded question
  autoSendSeed?: boolean
  // 마운트 시 입력창에 미리 채울 문자열(자동 전송 안 함). /destiny-counselor?draft= 용.
  initialInput?: string
  // Auto-focus the chat input on mount (pops mobile keyboard where the
  // platform allows it, e.g. Android/desktop).
  autoFocus?: boolean
  // When set, the chat resumes a past CounselorChatSession by id on
  // mount — same effect as clicking the row in the sidebar's history
  // modal. Used by the destiny counselor page to honor `?session=…` in
  // the URL (e.g. when navigating from the sidebar's past-chats list).
  initialSessionId?: string
  // 마운트 시 데이터 소스 토글 초기값(메인에서 고른 사주/점성). 미지정 시 둘 다.
  // 이후엔 사용자가 입력창 토글로 자유롭게 바꾼다.
  initialSources?: DestinySources
  // 소스 선택이 바뀔 때(입력창 토글, 또는 불러온 대화의 마지막 범위로 복원) 부모에 알린다 —
  // 사람 전환·새 채팅으로 Chat 이 다시 마운트돼도 같은 선택으로 시작하게.
  onSourcesChange?: (sources: DestinySources) => void
  // 페이지 헤더가 현재 채팅의 제목 + ⋮ 메뉴(Rename/Delete) 를 표시할 수
  // 있도록 활성 세션 정보를 노출. id 는 항상 있고, title 은 저장 전이거나
  // 아직 로드 안 됐을 때 null.
  onSessionChange?: (info: { sessionId: string; title: string | null }) => void
  // 전송 직전 부모가 가로채는 가드. true 를 반환하면 전송을 막는다(입력은
  // 그대로 보존). 운명 상담사에서 생년월일·출생시간이 없는 채로 첫 메시지를
  // 보내려 할 때 BirthInfoModal 을 대신 띄우는 용도. 미지정 시 항상 전송.
  onSendBlocked?: (text: string) => boolean
  // 입력창(.inputBox)에 줄 view-transition-name. 메인 홈 입력창과 같은 이름을
  // 주면 라우트 전환 시 입력창이 하나로 이어져(morph) 보인다. 운명 상담사
  // 페이지에서만 넘기고, 타로/궁합 인라인처럼 입력창이 여러 개인 곳엔 넘기지 말 것.
  inputViewTransitionName?: string
  // 빈 채팅(메시지 0개) 인사말 아래에 덧붙일 안내 — 비로그인 방문자용 '무엇을 해 주는지 ·
  // 진행 순서 · 예시 질문'(CounselorGuestIntro). fillInput 은 입력창에만 채운다(자동 전송 없음).
  emptyStateExtra?: (api: { fillInput: (text: string) => void }) => ReactNode
}

// Chat API request payload
export interface ChatPayload {
  name?: string
  birthDate?: string
  birthTime?: string
  birthTimeUnknown?: boolean
  latitude?: number
  longitude?: number
  /** 출생지 미상 — 서버가 ASC·MC·하우스 등 위치 의존 블록을 빼고 [Meta] 에 표시. */
  birthCityUnknown?: boolean
  /** 출생 시간대(IANA, 프로필 timeZone) — 화면(/api/saju)과 같은 존으로 기둥을 계산. */
  timezone?: string
  gender?: string
  city?: string
  /** 기기(브라우저) 현재 시간대 — 서버가 "오늘"/일진을 사용자 로컬 날짜로 계산. */
  userTimezone?: string
  lang: LangKey
  messages: Message[]
  cvText?: string
  /** 이번 답변에 넣을 데이터 소스(사주+점성/사주만/점성만). 누락 시 서버가 둘 다로 폴백. */
  sources?: DestinySources
  saju?: SajuData
  astro?: AstroData
  advancedAstro?: AdvancedAstroData
  userContext?: UserContext
  // Life prediction context
  predictionContext?: PredictionContext
  // 새로고침/탭 복제 등으로 같은 turn 이 재진입할 때 크레딧 중복 차감
  // 방지용 멱등 키. 클라이언트가 매 user 메시지 보낼 때 UUID 생성, 같은
  // payload 가 재시도되면 그대로 재사용 → 서버는 한 번만 차감.
  idempotencyKey?: string
  /** 이 턴의 고유 id. 연결이 끊겨도 서버가 끝까지 생성해 이 키로 캐시에
   *  저장해 두면, 돌아왔을 때 result 엔드포인트로 완성 답을 복원한다. */
  turnId?: string
}

// PDF text content item (from pdfjs-dist)
export interface PDFTextItem {
  str: string
  dir?: string
  transform?: number[]
  width?: number
  height?: number
  fontName?: string
}
