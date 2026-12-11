/* ============================================================
   /calendar — Phase D 정식 라우트 (실 사용자 본명)
   ───────────────────────────────────────────────────────────
   세션·본명 가드 + NatalContext + cells + tier 어셈블은 loadTierData()
   로 공유한다. 이 라우트는 월/일 surface 만 렌더한다 — 인생 전체는
   /destiny 로 분리(10년·1년 티어는 제거됨).

   항상 '그 달'만 빌드한다(저비용).
   ============================================================ */

import type { Metadata } from 'next'
import { birthPageMetadata } from './birthPageMeta'
import { getServerLocale } from '@/components/seo/SEO'
import PreviewClient from './preview/PreviewClient'
import BirthRequiredFallback from './birth-required'
import BirthGate from '@/components/birth/BirthGate'
import CounselorCTA from '@/components/report/CounselorCTA'
import { monthCounselorSuggestions } from '@/lib/funnel/counselorSuggestions'
import DailyFortunePushBanner from '@/components/push/DailyFortunePushBanner'
import { loadTierData, parseBirthOverride } from './loadTierData'
import { calendarV2Enabled } from '@/lib/config/calendarV2'
import FortuneCalendar from '@/components/calendar/fortune/FortuneCalendar'
import { plainCalendarModel, plainMonthFromAssembled } from './plainMonthServer'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'

// 서버 컴포넌트 — Swiss Ephemeris 비용 서버에서 한 번에 치름.
// 세션/쿼리 기반이므로 force-dynamic 필수 (정적 캐시 금지).
export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

/** 검색 메타 — 출생 쿼리 보기는 noindex, canonical 은 맨 경로(감사 ui-run-22). */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SP>
}): Promise<Metadata> {
  return birthPageMetadata('calendar', await searchParams, await getServerLocale())
}

export default async function DestinypalPage({ searchParams }: { searchParams: Promise<SP> }) {
  // ?date=&time=&lat=&lng=&tz=&gender= 가 있으면 로그인 없이 그 사람 기준으로.
  const override = parseBirthOverride(await searchParams)
  const v2 = calendarV2Enabled()
  const data = await loadTierData(override, undefined, { plain: v2 })
  if (data.kind === 'login') return <BirthRequiredFallback reason="login" locale={data.lang} />
  if (data.kind === 'no-birth')
    return <BirthRequiredFallback reason="no-birth" locale={data.lang} />
  if (data.kind === 'rate-limited')
    return <BirthRequiredFallback reason="rate-limited" locale={data.lang} />
  if (data.kind === 'guest')
    return <BirthGate base="/calendar" locale={data.lang} signedIn={false} />

  const { topbar, user, lifetime, month, day, lang, counselorBirth } = data

  // 쉬운 달력(CALENDAR_V2=on) — 같은 가드 · 같은 빌드에서 그 달을 PlainMonth 로. 상담사
  // 'Ask about this day' 도 이 화면이 그린 사람(counselorBirth)을 싣는다(consistency-10).
  if (v2) {
    const locale = plainLocale(lang)
    const { engine } = data
    const model = plainCalendarModel({
      locale,
      todayIso: engine.todayIso,
      timeZone: engine.birth.timeZone,
      timeUnknown: engine.timeUnknown,
      sample: false,
      who: [topbar.whoBirthLine, topbar.place].filter(Boolean).join(' · '),
      months: [
        plainMonthFromAssembled({
          locale,
          month,
          cells: engine.cells,
          dayMasterStem: user.ilgan.hanja,
          timeZone: engine.birth.timeZone,
          timeUnknown: engine.timeUnknown,
        }),
      ],
    })
    return (
      <>
        <FortuneCalendar model={model} counselorBirth={counselorBirth} />
        <DailyFortunePushBanner locale={lang} />
      </>
    )
  }

  // 상담사 CTA 는 티어 스크롤 *안* (월·일 끝)에 — 셸이 100dvh · overflow hidden 이라
  // 셸 뒤에 두면 스크롤로 닿지 않았다(캘린더 감사 ui-run-01). CTA 는 이 화면이 그린
  // 사람(override/세션)을 싣는다 — localStorage 의 다른 사람이 아니라(consistency-10).
  return (
    <>
      <PreviewClient
        topbar={topbar}
        user={user}
        lifetime={lifetime}
        month={month}
        day={day}
        footer={
          <CounselorCTA
            lang={lang}
            birth={counselorBirth}
            funnelEvent="calendar.counselor_cta"
            // 추천 첫 질문 — 이달 엔진 결과(최고의 날·사주×점성 큰 날·주의일)에서만. 입력창만 채움.
            // 오늘(month.focusDay = 펼침 기준일) 이후 날짜만 — 월 총평과 같은 규칙.
            suggestions={monthCounselorSuggestions(month, month.focusDay)}
            suggestionEvent="calendar.counselor_question"
            question={{
              ko: '이번 달 제 운 흐름을 더 자세히 봐주세요.',
              en: 'Help me read my fortune timing this month.',
            }}
          />
        }
      />
      {/* 매일 아침 오늘의 운세 푸시 옵트인 — 화면 하단 고정(position: fixed)이라 셸 밖에
          둬도 보인다. 티어마다 넣으면 고정 배너가 두 벌 생긴다. VAPID 미설정/미지원이면 숨음. */}
      <DailyFortunePushBanner locale={lang} />
    </>
  )
}
