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

import { detectServerLocale } from '@/i18n/server'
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
import { plainCalendarModel, plainMonthFromAssembled } from '../plainMonthServer'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'

// Server component: 빌드 비용(Swiss Ephemeris) 을 서버에서 한 번만 치름.
export const dynamic = 'force-dynamic'

// 본명 입력 — 1995-02-09 06:40 Asia/Seoul Male (sample.ts). 예전엔 2026년 6월
// 고정이라 'today, June 15' 로 남의 6월을 보여 줬다(감사 ui-run-18) — 이제 오늘의 달.
const BIRTH = SAMPLE_BIRTH
const BIRTH_YEAR = 1995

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
  // 쉬운 달력(CALENDAR_V2=on) — 하루 시트를 월 셀에서 만들어 그 하루 evidence · 다음 달 셀을
  // 빌드하지 않는다(다음 달은 클라이언트가 필요할 때 받는다).
  const v2 = calendarV2Enabled()

  // ─── NatalContext + 그 달 cells (DB 캐시 우선) ────────────────────────
  const natal = await getOrBuildNatalContext({ ...BIRTH, now })
  const [cells, focusDayCell, nextMonthCells] = await Promise.all([
    getOrBuildMonthCells(BIRTH, natal, TARGET_YEAR, TARGET_MONTH, { includeEvidence: false }),
    v2 ? Promise.resolve(null) : getFocusDayCell(BIRTH, natal, TARGET_DAY_ISO),
    target.nextMonth && !v2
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

  if (v2) {
    const locale = plainLocale(lang)
    const model = plainCalendarModel({
      locale,
      todayIso: TARGET_DAY_ISO,
      timeZone: BIRTH.timeZone,
      timeUnknown: false,
      sample: true,
      who: `${sampleWhoLine(lang)} · ${samplePlace(lang)}`,
      months: [
        plainMonthFromAssembled({
          locale,
          month,
          cells,
          dayMasterStem: user.ilgan.hanja,
          timeZone: BIRTH.timeZone,
          timeUnknown: false,
        }),
      ],
    })
    return <FortuneCalendar model={model} fetchParams={sampleQuery} />
  }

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
