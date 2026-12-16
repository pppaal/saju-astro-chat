// src/lib/config/calendarV2.ts
//
// 쉬운 달력(Fortune calendar v2) 기능 플래그 — 서버에서만 읽는다(페이지 · 레이아웃 · 월 라우트).
// 기본은 켜짐: /calendar · /calendar/preview 가 새 달력(src/components/calendar/fortune)을 그린다.
// CALENDAR_V2 가 정확히 'off' · '0' · 'false'(앞뒤 공백 · 대소문자 무시)일 때만 꺼진다 — 끄면
// 예전 5-tier 화면을 그리고 GET /api/calendar/month 는 404(긴급 스위치). 다른 값 · 빈 값 · 없음은 켜짐.

const OFF_VALUES = new Set(['off', '0', 'false'])

export function calendarV2Enabled(env: Record<string, string | undefined> = process.env): boolean {
  const v = (env.CALENDAR_V2 ?? '').trim().toLowerCase()
  return !OFF_VALUES.has(v)
}
