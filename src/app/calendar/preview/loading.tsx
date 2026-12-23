import CalendarFrame from '@/components/calendar/fortune/CalendarFrame'
import DestinyShellSkeleton from '@/components/calendar/DestinyShellSkeleton'
import { calendarV2Enabled } from '@/lib/config/calendarV2'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'
import { detectServerLocale } from '@/i18n/server'

// 예시 달력을 기다리는 동안 보이는 화면 — 쉬운 달력과 같은 크기 · 같은 바탕의 틀이라 달력이 와도 자리가
// 뛰지 않는다. 미리 받아 두는 화면이라 날짜는 넣지 않는다(자정을 넘기면 어제가 남는다). 킬 스위치
// (CALENDAR_V2=off)면 예전 5-tier 셸 스켈레톤. /calendar 의 대기 화면은 다르다 — 까닭은 그 page.tsx 머리말.
export default async function Loading() {
  if (!calendarV2Enabled()) return <DestinyShellSkeleton />
  return <CalendarFrame locale={plainLocale(await detectServerLocale())} />
}
