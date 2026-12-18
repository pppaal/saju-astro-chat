/* ============================================================
   /calendar/preview — Phase F (adapters 완전 wire-up) 실데이터 검증 페이지
   ───────────────────────────────────────────────────────────
   본명 1995-02-09 06:40 Asia/Seoul Male — 진짜 NatalContext +
   2026년 CalendarCell 으로 5 tier UI 를 자동으로 채운다.

   tier 어셈블은 정식 라우트(/calendar/page.tsx)와 assembleTiers() 를 공유.
   본명·cells 계산은 DB 캐시(getOrBuildNatalContext / getOrBuildMonthCells) 우선.

   임시 처리 / `as unknown as` 캐스팅 0건 — adapter 가 NatalContext →
   destinypal tier props 까지 100% 책임.
   ============================================================ */

import type { Metadata } from 'next'
import { detectServerLocale } from '@/i18n/server'
import { generateLocalizedMetadata } from '@/components/seo/SEO'
import PreviewClient from './PreviewClient'
import { SAMPLE_BIRTH, previewTarget, samplePlace, sampleWhoLine, sampleNote } from './sample'

import {
  getOrBuildNatalContext,
  getOrBuildMonthCells,
  getFocusDayCell,
} from '@/lib/calendar-engine/persistence'
import { assembleTiers } from '../assembleTiers'
import { calendarV2Enabled } from '@/lib/config/calendarV2'
import FortuneCalendar from '@/components/calendar/fortune/FortuneCalendar'
import { headers } from 'next/headers'
import {
  allowSampleZoneBuild,
  loadPlainMonth,
  memoizedSampleMonth,
  natalLoader,
  plainCalendarModel,
} from '../plainMonthServer'
import { getClientIp } from '@/lib/request-ip'
import { deferToAfter } from '../deferWrite'
import { pageDayZoneInput } from '../dayBasisRequest'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'
import { resolveDayZone } from '@/lib/datetime/dayBasis'
import { getNowInTimezone, formatDateString } from '@/lib/datetime/timezone'

// Server component: 빌드 비용(Swiss Ephemeris) 을 서버에서 한 번만 치름.
export const dynamic = 'force-dynamic'

// 본명 입력 — 1995-02-09 06:40 Asia/Seoul Male (sample.ts). 예전엔 2026년 6월
// 고정이라 'today, June 15' 로 남의 6월을 보여 줬다(감사 ui-run-18) — 이제 오늘의 달.
const BIRTH = SAMPLE_BIRTH
const BIRTH_YEAR = 1995

// 성장 계획 #2 — sitemap 에 싣는 예시 달. 메타데이터가 없으면 루트 canonical('/')과 홈 제목을
// 물려받아 "이 페이지는 홈"이라고 말하게 된다 — 제 경로 canonical 과 예시라는 제목을 단다.
// (링크 미리보기 이미지 등 나머지는 다음 팩 #5.)
export async function generateMetadata(): Promise<Metadata> {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
  return generateLocalizedMetadata(
    {
      en: {
        title: 'Example fortune calendar',
        description:
          'An example month for a sample person: good days, take-it-easy days and the reason for each. Make your own calendar free, no sign-in.',
        keywords: ['fortune calendar', 'example', 'saju calendar', 'good days', 'DestinyPal'],
      },
      ko: {
        title: '운세 달력 예시',
        description:
          '예시 인물의 한 달 — 좋은 날 · 쉬어 갈 날과 그 이유. 내 달력은 무료, 로그인 없이 만들어요.',
        keywords: ['운세 달력', '예시', '좋은 날', '사주', 'DestinyPal'],
      },
      canonicalUrl: `${baseUrl}/calendar/preview`,
    },
    await detectServerLocale()
  )
}

export default async function DestinypalPreview() {
  // 서버 로케일 — 헤더 → 쿠키 → Accept-Language 정식 해석(클라이언트 로케일과 일치).
  const lang = await detectServerLocale()
  // 한 번 읽은 now 로 오늘·natal·deriver 를 맞춘다(정식 라우트와 같은 규약).
  const now = new Date()
  const target = previewTarget(now)
  const TARGET_YEAR = target.year
  const TARGET_MONTH = target.month
  const TARGET_DAY_ISO = target.iso

  // 예시 인물 override 쿼리 — 다른 달 · 다른 날 fetch 가 세션 본명/401 로 새지 않게.
  const sampleQuery = {
    date: BIRTH.birthDate,
    time: BIRTH.birthTime,
    gender: BIRTH.gender,
    lat: String(BIRTH.latitude),
    lng: String(BIRTH.longitude),
    tz: BIRTH.timeZone,
  }
  // 쉬운 달력(CALENDAR_V2 기본 켜짐) — 예시 인물의 그 달 PlainMonth 만(일 티어 · 하루 근거 · 다음 달
  // 셀 없음 — 하루 시트는 월 셀에서, 다음 달은 클라이언트가 필요할 때 받는다). 예시는 모든
  // 같은 시계로 보는 방문자에게 같아 서버 인스턴스가 (달, 로케일, 하루 존)마다 한 번만 만든다(perf 권고 7).
  // 예시도 보는 사람의 시계로 센다(정식 화면과 같은 하루 기준) — LA 에서 보면 LA 날짜 · 시각.
  if (calendarV2Enabled()) {
    const locale = plainLocale(lang)
    const zoneInput = await pageDayZoneInput()
    const at = (z: ReturnType<typeof resolveDayZone>) => {
      const t = getNowInTimezone(z.timeZone, now)
      const iso = formatDateString(t.year, t.month, t.day)
      return { iso, key: `${iso.slice(0, 7)}|${locale}|${z.timeZone}` }
    }
    let dayZone = resolveDayZone({ ...zoneInput, birthZone: BIRTH.timeZone })
    let day = at(dayZone)
    // 태어난 곳이 아닌 존의 새 빌드는 IP 당 분당 한도 — 넘으면 태어난 곳 시계로(쿠키로 존을 바꿔 가며
    // 빌드 · 캐시 행을 늘리는 남용 방지, 리뷰 CR5). 예시는 그대로 뜬다.
    if (dayZone.differs && !(await allowSampleZoneBuild(day.key, getClientIp(await headers())))) {
      dayZone = resolveDayZone({ ...zoneInput, basisCookie: 'birth', birthZone: BIRTH.timeZone })
      day = at(dayZone)
    }
    const todayIso = day.iso
    const ym = todayIso.slice(0, 7)
    const month = await memoizedSampleMonth(day.key, () =>
      loadPlainMonth({
        birth: BIRTH,
        natal: natalLoader(BIRTH, now, deferToAfter),
        ym,
        locale,
        timeUnknown: false,
        now,
        deferWrite: deferToAfter,
        dayZone: dayZone.timeZone,
      })
    )
    const model = plainCalendarModel({
      locale,
      todayIso,
      timeZone: dayZone.timeZone,
      dayZone,
      timeUnknown: false,
      balanceStable: true,
      sample: true,
      who: `${sampleWhoLine(lang)} · ${samplePlace(lang)}`,
      months: [month],
    })
    return <FortuneCalendar key={model.timeZone} model={model} fetchParams={sampleQuery} />
  }

  // ─── NatalContext + 그 달 cells (DB 캐시 우선) ────────────────────────
  const natal = await getOrBuildNatalContext({ ...BIRTH, now })
  const [cells, focusDayCell, nextMonthCells] = await Promise.all([
    getOrBuildMonthCells(BIRTH, natal, TARGET_YEAR, TARGET_MONTH, { includeEvidence: false }),
    getFocusDayCell(BIRTH, natal, TARGET_DAY_ISO),
    target.nextMonth
      ? getOrBuildMonthCells(BIRTH, natal, target.nextMonth.year, target.nextMonth.month, {
          includeEvidence: false,
        })
      : Promise.resolve(undefined),
  ])

  // ─── 월/일 tier 어셈블 (정식 라우트와 공유) ───────────────────────────
  const TARGET_DAY = Number(TARGET_DAY_ISO.split('-')[2])
  const { topbar, user, lifetime, month, day } = await assembleTiers({
    natal,
    cells,
    lang,
    birthYear: BIRTH_YEAR,
    targetYear: TARGET_YEAR,
    targetMonth: TARGET_MONTH,
    targetDay: TARGET_DAY,
    targetDayIso: TARGET_DAY_ISO,
    sex: '남',
    birthDisplay: '1995-02-09 06:40',
    whoBirthLine: sampleWhoLine(lang),
    place: samplePlace(lang),
    focusDayCell,
    now,
    // 정식 라우트와 동일 규약 — 캘린더는 인생 곡선(90년) 계산 생략.
    scope: 'month',
    nextMonthCells,
  })

  return (
    <PreviewClient
      topbar={topbar}
      user={user}
      lifetime={lifetime}
      month={month}
      day={day}
      // preview 는 세션이 아닌 고정 본명 — 일 티어 재빌드 fetch 도 같은 본명으로
      // (override 쿼리 규약). 없으면 세션 본명/401 로 새서 다른 사람 하루가 뜬다.
      dayFetchParams={sampleQuery}
      footer={
        <p
          style={{
            margin: '24px 16px',
            fontSize: 13,
            lineHeight: 1.5,
            color: '#54585f',
            textAlign: 'center',
          }}
        >
          {sampleNote(lang)}{' '}
          <a href="/calendar" style={{ color: '#6f592a', fontWeight: 700 }}>
            {lang === 'ko' ? '내 달력 보기' : 'See my calendar'}
          </a>
        </p>
      }
    />
  )
}
