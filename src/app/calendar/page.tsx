/* ============================================================
   /calendar — Phase D 정식 라우트 (실 사용자 본명)
   ───────────────────────────────────────────────────────────
   세션·본명 가드 + NatalContext + cells + tier 어셈블은 loadTierData()
   로 공유한다. 이 라우트는 월/일 surface 만 렌더한다 — 인생 전체는
   /destiny 로 분리(10년·1년 티어는 제거됨).

   항상 '그 달'만 빌드한다(저비용).

   CALENDAR_V2(기본 켜짐, 'off' 가 킬 스위치)면 쉬운 달력 — loadPlainCalendar 가 같은 가드를 거쳐
   그 달의 PlainMonth(캐시 행 우선)만 만든다. 하루는 지금 있는 곳의 시계로 센다(dp_tz 쿠키 → IP 존,
   보는 사람이 고르면 태어난 곳). 예전 5-tier 화면(킬 스위치)은 태어난 곳 그대로다.
   캐시 쓰기는 두 화면 모두 응답 뒤로(deferToAfter).

   쉬운 달력은 틀을 먼저 보낸다(CalendarFrame — 내 차트 줄 · 달 이름 · 날짜 숫자, 사이트 머리와 꼬리는
   그 바깥 SitePage). 표시와 이유는 준비되는 대로 같은 자리에 흘러 들어온다.

   무엇이 먼저 보일지는 이 페이지가 안다(생일이 있는지). 첫 화면마다 FirstScreenReady 를 달아 둔다 —
   그래야 주소로 바로 들어온 사람에게 loading.tsx 의 회색 화면이 먼저 뜨지 않는다(firstScreen.tsx).
   ============================================================ */

import { Suspense, type ReactNode } from 'react'
import type { Metadata } from 'next'
import { birthPageMetadata } from './birthPageMeta'
import { getServerLocale } from '@/components/seo/SEO'
import { DailyFortunePushBanner, PreviewClient } from './preview/tierView'
import BirthRequiredFallback from './birth-required'
import ColdCalendarGate from './ColdCalendarGate'
import CounselorCTA from '@/components/report/CounselorCTA'
import { monthCounselorSuggestions } from '@/lib/funnel/counselorSuggestions'
import { loadTierData, overridePlace, parseBirthOverride, type BirthOverride } from './loadTierData'
import { calendarV2Enabled } from '@/lib/config/calendarV2'
import FortuneCalendar from '@/components/calendar/fortune/FortuneCalendar'
import CalendarFrame, { type CalendarFrameProps } from '@/components/calendar/fortune/CalendarFrame'
import DestinyShellSkeleton from '@/components/calendar/DestinyShellSkeleton'
import { MAIN_ID } from '@/components/site/RootParts'
import { SitePage } from '@/components/site/SitePage'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'
import { detectServerLocale } from '@/i18n/server'
import type { AppLocale } from '@/i18n/localeSwitch'
import { getServerSession } from '@/lib/auth/session'
import { loadPlainCalendar, plainToday, plainWho, viewerTodayIso } from './plainMonthServer'
import { deferToAfter } from './deferWrite'
import { letFirstPageOut, letPageOut } from './letPageOut'
import { FirstScreenReady } from './firstScreen'
import { pageDayZoneInput, type RequestDayZoneInput } from './dayBasisRequest'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'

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

/**
 * 쉬운 달력 한 장 — 가드(IP 한도 · 세션 본명)와 그 달을 기다린다. 페이지는 이걸 Suspense 로 감싸
 * 틀(CalendarFrame)을 먼저 보낸다. frame: 그 틀 — 있으면 이미 SitePage 안이라 안내에 머리 · 꼬리가 또
 * 필요 없고, 안내가 이 기기의 생일을 보는 동안에도 같은 틀이 선다.
 */
async function PlainCalendar({
  override,
  viewer,
  now,
  frame,
}: {
  override: BirthOverride | null
  viewer: RequestDayZoneInput
  now: Date
  frame?: ReactNode
}) {
  await letFirstPageOut()
  const plain = await loadPlainCalendar(override, now, {
    deferWrite: deferToAfter,
    beforeBuild: letPageOut,
    viewer,
  })
  if (plain.kind === 'no-birth')
    return <BirthRequiredFallback reason="no-birth" locale={plain.lang} waiting={frame} />
  if (plain.kind === 'rate-limited')
    return <BirthRequiredFallback reason="rate-limited" locale={plain.lang} waiting={frame} />
  // 처음 온 사람 — 약속 한 줄 · 예시 달(실제 엔진 출력) · 폼(성장 계획 #4, ColdCalendarGate).
  if (plain.kind === 'guest') return <ColdCalendarGate lang={plain.lang} />
  return (
    <>
      {/* key = 하루를 세는 존 — 시계를 바꾸거나 기기 존을 맞춰 새로 그리면 처음부터 다시 그린다. */}
      <FortuneCalendar
        key={plain.model.timeZone}
        model={plain.model}
        counselorBirth={plain.counselorBirth}
        fetchParams={plain.fetchParams}
        // 성장 계획 #2 — 무료 2027 미리보기로 가는 길(판매 플래그가 꺼지면 /2027 이 404 라 숨긴다).
        yearHref={isYearReportEnabled() ? '/2027' : undefined}
      />
      <DailyFortunePushBanner locale={plain.lang} />
    </>
  )
}

/**
 * 틀에 넣을 것 — 계산도 조회도 없이 아는 것만. 주소에 생일이 있으면 머리글 한 줄과 오늘까지, 세션
 * 본명이면 지금 있는 곳의 오늘까지(태어난 곳 시계를 골랐으면 그 존을 아직 몰라 날짜 없이).
 */
function frameOf(
  override: BirthOverride | null,
  viewer: RequestDayZoneInput,
  lang: AppLocale,
  now: Date
): CalendarFrameProps {
  const locale = plainLocale(lang)
  if (override) {
    const { todayIso } = plainToday(override.timeZone, viewer, now)
    const who = plainWho(override, override.timeUnknown, overridePlace(override, lang), lang)
    return { locale, todayIso, who, timeUnknown: override.timeUnknown }
  }
  return { locale, todayIso: viewerTodayIso(viewer, now) }
}

export default async function DestinypalPage({ searchParams }: { searchParams: Promise<SP> }) {
  // ?date=&time=&lat=&lng=&tz=&gender= 가 있으면 로그인 없이 그 사람 기준으로.
  const override = parseBirthOverride(await searchParams)

  // 쉬운 달력(CALENDAR_V2 기본 켜짐) — 같은 가드, 그 달의 PlainMonth 만. 상담사 'Ask about this day' 도
  // 이 화면이 그린 사람(counselorBirth)을 싣는다(consistency-10).
  // 하루 기준(date basis): 지금 있는 곳(dp_tz 쿠키 → IP 존) 또는 고른 태어난 곳(dp_basis).
  if (calendarV2Enabled()) {
    // 여기서 기다리는 것은 요청 안에 있는 것뿐(쿠키 · 헤더 · JWT) — 네트워크 왕복이 없다. 그래서 틀이
    // 첫 바이트와 함께 나간다. 시계는 한 번만 읽는다(틀과 달력의 오늘이 같게).
    const now = new Date()
    const [viewer, lang, session] = await Promise.all([
      pageDayZoneInput(),
      detectServerLocale(),
      override ? null : getServerSession(),
    ])
    const of = { override, viewer, now }
    // 생일도 로그인도 없으면 기다릴 달이 없다 — 바로 처음 화면(예시 달만 따로 흘려 보낸다).
    if (!override && !session?.user?.id) return <PlainCalendar {...of} />
    const frame = <CalendarFrame {...frameOf(override, viewer, lang, now)} />
    return (
      <SitePage locale={plainLocale(lang)} action={null}>
        <Suspense fallback={frame}>
          <PlainCalendar {...of} frame={frame} />
        </Suspense>
        <FirstScreenReady />
      </SitePage>
    )
  }

  return (
    <>
      <Suspense fallback={<DestinyShellSkeleton />}>
        <TierCalendar override={override} />
      </Suspense>
      <FirstScreenReady />
    </>
  )
}

/** 예전 5 티어 화면(킬 스위치 CALENDAR_V2=off). */
async function TierCalendar({ override }: { override: BirthOverride | null }) {
  const data = await loadTierData(override, undefined, { deferWrite: deferToAfter })
  if (data.kind === 'login') return <BirthRequiredFallback reason="login" locale={data.lang} />
  if (data.kind === 'no-birth')
    return <BirthRequiredFallback reason="no-birth" locale={data.lang} />
  if (data.kind === 'rate-limited')
    return <BirthRequiredFallback reason="rate-limited" locale={data.lang} />
  if (data.kind === 'guest') return <ColdCalendarGate lang={data.lang} />

  const { topbar, user, lifetime, month, day, lang, counselorBirth } = data

  // 상담사 CTA 는 티어 스크롤 *안* (월·일 끝)에 — 셸이 100dvh · overflow hidden 이라
  // 셸 뒤에 두면 스크롤로 닿지 않았다(캘린더 감사 ui-run-01). CTA 는 이 화면이 그린
  // 사람(override/세션)을 싣는다 — localStorage 의 다른 사람이 아니라(consistency-10).
  return (
    <main id={MAIN_ID}>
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
    </main>
  )
}
