// src/lib/config/calendarV2.ts
//
// 쉬운 달력(Fortune calendar v2) 기능 플래그 — 서버에서만 읽는다(페이지 · 레이아웃).
// CALENDAR_V2=on 이면 /calendar · /calendar/preview 가 새 달력(src/components/calendar/fortune)을,
// 아니면(기본) 예전 5-tier 화면을 그린다. 값이 없거나 'on'/'1'/'true' 가 아니면 꺼짐.

export function calendarV2Enabled(env: Record<string, string | undefined> = process.env): boolean {
  const v = (env.CALENDAR_V2 ?? '').trim().toLowerCase()
  return v === 'on' || v === '1' || v === 'true'
}
