/**
 * 홈 · 무료 달력 · 무료 2027 미리보기 단계(성장 계획 #3) — 어드민 무료 퍼널의 고정 표 순서와 라벨.
 * 기록이 0 이어도 줄을 보여, 새 이벤트가 배포 뒤 하루 안에 들어오는지 바로 본다.
 * 'calendar.share'(달력 Share my month · Share this day) · 'year.card_saved'(무료 My 2027 카드) — 성장 계획 #5.
 */
import type { FunnelEvent } from './trackFunnel'

export interface GrowthFunnelStep {
  event: FunnelEvent
  label: string
}

export const GROWTH_FUNNEL_STEPS: readonly GrowthFunnelStep[] = [
  { event: 'home_new.view', label: '홈(처음) · 화면 보임' },
  { event: 'home_new.calendar', label: '홈(처음) → 달력' },
  { event: 'home_new.door_ask', label: '홈(처음) → AI 상담' },
  { event: 'home_new.door_tarot', label: '홈(처음) → 타로' },
  { event: 'home_new.door_year', label: '홈(처음) → 2027' },
  { event: 'home_new.door_pair', label: '홈(처음) → 두 사람' },
  { event: 'home_new.more', label: '홈(처음) → 아래 목록' },
  { event: 'home_back.view', label: '홈(생일 있음) · 화면 보임' },
  { event: 'home_back.calendar', label: '홈(생일 있음) → 달력' },
  { event: 'home_back.door_ask', label: '홈(생일 있음) → AI 상담' },
  { event: 'home_back.door_tarot', label: '홈(생일 있음) → 타로' },
  { event: 'home_back.door_year', label: '홈(생일 있음) → 2027' },
  { event: 'home_back.door_pair', label: '홈(생일 있음) → 두 사람' },
  { event: 'home_back.more', label: '홈(생일 있음) → 아래 목록' },
  { event: 'home_back.not_you', label: '홈(생일 있음) · 지우기' },
  { event: 'calendar.form_view', label: '달력 · 생일 폼 보임' },
  { event: 'calendar.shown', label: '달력 · 내 달력 보임' },
  { event: 'calendar.day_open', label: '달력 · 날짜 열기' },
  { event: 'calendar.why_open', label: "달력 · '왜' 펼침" },
  { event: 'calendar.month_switch', label: '달력 · 다른 달로' },
  { event: 'calendar.add_to_calendar', label: '달력 · 내 캘린더에 넣기' },
  { event: 'calendar.share', label: '달력 · 공유' },
  { event: 'calendar.year_click', label: '달력 → 2027 링크' },
  { event: 'year.form_view', label: '2027 · 생일 폼 보임' },
  { event: 'year.preview_view', label: '2027 · 무료 미리보기 보임' },
  { event: 'year.unlock_click', label: "2027 · '열기' 누름" },
  { event: 'year.card_saved', label: '2027 · 카드 저장' },
  { event: 'year.calendar_click', label: '2027 → 달력 링크' },
]

export const GROWTH_FUNNEL_EVENTS: ReadonlySet<string> = new Set(
  GROWTH_FUNNEL_STEPS.map((s) => s.event)
)
