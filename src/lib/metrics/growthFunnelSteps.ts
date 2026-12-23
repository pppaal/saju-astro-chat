/**
 * 무료 달력 · 무료 2027 미리보기 단계(성장 계획 #3) — 어드민 무료 퍼널의 고정 표 순서와 라벨.
 * 기록이 0 이어도 줄을 보여, 새 이벤트가 배포 뒤 하루 안에 들어오는지 바로 본다.
 * 'calendar.share'(달력 Share my month · Share this day) · 'year.card_saved'(무료 My 2027 카드) — 성장 계획 #5.
 * 'zodiac.table_*'(띠 식탁, /korean-zodiac/table) — '내 자리에 앉음'이 40 이 되면 '보냄'을 본다. 8 이상이면 계속하고,
 * 2 이하면 그림과 문장을 한 번 바꾼다. 그 사이면 아직 모른다.
 */
import type { FunnelEvent } from './trackFunnel'

export interface GrowthFunnelStep {
  event: FunnelEvent
  label: string
}

export const GROWTH_FUNNEL_STEPS: readonly GrowthFunnelStep[] = [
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
  { event: 'zodiac.table_seen', label: '띠 식탁 · 빈 식탁 보임' },
  { event: 'zodiac.table_made', label: '띠 식탁 · 내 자리에 앉음' },
  { event: 'zodiac.table_sent', label: '띠 식탁 · 보냄(공유 · 링크 복사)' },
  { event: 'zodiac.table_opened', label: '띠 식탁 · 받은 링크 열림' },
  { event: 'zodiac.table_joined', label: '띠 식탁 · 받은 사람이 앉음' },
]

export const GROWTH_FUNNEL_EVENTS: ReadonlySet<string> = new Set(
  GROWTH_FUNNEL_STEPS.map((s) => s.event)
)
