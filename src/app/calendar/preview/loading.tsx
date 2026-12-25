import CalendarFrame from '@/components/calendar/fortune/CalendarFrame'
import DestinyShellSkeleton from '@/components/calendar/DestinyShellSkeleton'
import { SitePage } from '@/components/site/SitePage'
import { calendarV2Enabled } from '@/lib/config/calendarV2'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'
import { detectServerLocale } from '@/i18n/server'
import { FirstScreenReady } from '../firstScreen'

// 예시 달력을 기다리는 동안 보이는 화면 — 쉬운 달력과 같은 크기 · 같은 바탕의 틀이라 달력이 와도 자리가
// 뛰지 않는다. 미리 받아 두는 화면이라 날짜는 넣지 않는다(자정을 넘기면 어제가 남는다). 킬 스위치
// (CALENDAR_V2=off)면 예전 5-tier 셸 스켈레톤. 이 틀이 이 페이지의 첫 화면이다(firstScreen.tsx).
export default async function Loading() {
  const locale = plainLocale(await detectServerLocale())
  if (!calendarV2Enabled()) {
    return (
      <>
        <DestinyShellSkeleton />
        <FirstScreenReady />
      </>
    )
  }
  return (
    <SitePage locale={locale} action={null}>
      <CalendarFrame locale={locale} />
      <FirstScreenReady />
    </SitePage>
  )
}
