/**
 * 통합 명식 리포트 페이지 — chart.zip 껍데기 + 우리 엔진/데이터.
 * 쿼리: ?date=YYYY-MM-DD&time=HH:mm&lat=&lng=&tz=&gender=male|female
 * 미지정 시 샘플 출생정보로 폴백.
 *
 * 2026-06-06 buildNatalContext (fat wrapper) 폐기 Phase 1: 통합 리포트만
 * 자기 전용 buildReportContext 호출. 안 쓰는 hellenistic 5개
 * (Profection/Lots/ZR/Almuten/5-tier dignity) 계산 안 함.
 */
import { Suspense } from 'react'
import type { Metadata } from 'next'
import { birthPageMetadata } from '@/app/calendar/birthPageMeta'
import { buildReportContext } from './buildReportContext'
import ReportSkeleton from './ReportSkeleton'
import { resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { natalToReportData, buildCrossRows } from '@/components/report/integrated/adapter'
import { IntegratedReport } from '@/components/report/integrated/IntegratedReport'
import CounselorCTA from '@/components/report/CounselorCTA'
import ReferralInviteButton from '@/components/referral/ReferralInviteButton'
import ReportInviteTracker from '@/components/report/integrated/viral/ReportInviteTracker'
import BirthGate from '@/components/birth/BirthGate'
import { getServerLocale } from '@/components/seo/SEO'
import { enabledLocale } from '@/i18n/localeSwitch'
import { cookies } from 'next/headers'
import { resolveBirthInstantFromDate } from '@/lib/datetime/resolveBirthInstant'
import { parseHourMinute } from '@/lib/saju/timeParse'
import { defaultLatitudeFor, defaultLongitudeFor } from '@/lib/saju/timezone'
import { resolveBirthTimezone } from '@/lib/datetime/resolveTimezone'
import { recordCounter } from '@/lib/metrics/index'

export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** What the page says before it has a birth date. It is in the first answer of the server. */
const INTRO = {
  en: {
    title: 'Your Korean destiny reading, free',
    subtitle:
      'Your birth date read by Korean saju, also called the Four Pillars of Destiny, and by Western astrology, side by side. No sign-in needed.',
  },
  ko: {
    title: '무료 사주 풀이',
    subtitle:
      '생년월일 하나를 한국 사주(사주팔자)와 서양 점성술로 나란히 읽어 드려요. 로그인은 필요 없어요.',
  },
} as const

/** Own title and address. A view that holds someone's birth details stays out of search. */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SP>
}): Promise<Metadata> {
  return birthPageMetadata('report', await searchParams, await getServerLocale())
}

export default async function IntegratedReportPage({
  searchParams,
}: {
  searchParams: Promise<SP>
}) {
  const sp = await searchParams
  // 요청 경계에서 '지금'을 한 번만 읽어 아래로 내린다 — 현재 대운·미성년 모드(만 나이)가
  // 계산 깊은 곳에서 서버 시계를 읽지 않게(CLAUDE.md 결정론, G13).
  const now = new Date()
  // 로케일 — 메인화면(I18nProvider/언어토글)이 쓰는 'locale' 쿠키를 그대로 따라감.
  // ?lang/?locale 쿼리가 있으면 그게 우선, 없으면 쿠키, 그것도 없으면 헤더(getServerLocale).
  const langOverride = one(sp.lang) ?? one(sp.locale)
  // 결과는 로케일 스위치(enabledLocale)를 거친다 — 영어 전용 중엔 ?lang=ko · ko 쿠키도 'en'.
  const cookieLocale = (await cookies()).get('locale')?.value
  const lang: 'ko' | 'en' = enabledLocale(
    langOverride === 'en'
      ? 'en'
      : langOverride === 'ko'
        ? 'ko'
        : cookieLocale === 'ko'
          ? 'ko'
          : cookieLocale === 'en'
            ? 'en'
            : await getServerLocale()
  )
  // 생년월일 입력이 없으면(쿼리에 ?date= 없음) 임의 샘플로 풀이를 띄우지 않고
  // 입력 게이트를 보여준다. localStorage 에 저장된 생일이 있으면 클라이언트가
  // 자동으로 ?date=... 를 붙여 다시 연다.
  if (!one(sp.date)) {
    // 초대 랜딩 계측 — 생일 입력 전 단계에서도 ?invite= 를 잡아 플래그를 저장해,
    // 게이트→결과 네비게이션을 넘어 전환까지 귀속되게 한다.
    return (
      <>
        <ReportInviteTracker hasResult={false} />
        <BirthGate base="/integrated-report" locale={lang} {...INTRO[lang]} />
      </>
    )
  }
  return (
    <Suspense fallback={<ReportSkeleton lang={lang} />}>
      <Report sp={sp} lang={lang} now={now} />
    </Suspense>
  )
}

/** The report itself. Only this part takes a moment, so only this part has a waiting screen. */
async function Report({ sp, lang, now }: { sp: SP; lang: 'ko' | 'en'; now: Date }) {
  const birthDate = one(sp.date) ?? '1992-03-15'
  // 출생시각 미상 — 정오 앵커로 차트 계산(진태양시 보정이 날짜 경계를 못 넘게 +
  // 달 오차 최소화)하되, birthTimeUnknown 플래그를 세워 ASC/MC/하우스 의존 해석을
  // 신뢰불가로 처리·경고. 판정·앵커는 birthTimeAnchor SSOT(tri-state) —
  // ?tu=1|0 명시 플래그(buildReportBirthQuery)가 있으면 신뢰(tu=0 + time=00:00 =
  // 실제 자정 출생), 없으면 레거시 휴리스틱(?time 생략/'00:00' = 미상).
  const tuRaw = one(sp.tu)
  const tuFlag = tuRaw === '1' ? true : tuRaw === '0' ? false : undefined
  const { time: birthTime, timeUnknown: birthTimeUnknown } = resolveBirthTimeAnchor(
    one(sp.time),
    tuFlag
  )
  // 출생지 미상 — 좌표가 없으면 기본(서울)로 계산되므로 ASC/MC/하우스·profection
  // 군주를 신뢰불가로 처리해야 한다(시각만 알아도 위치 모르면 앵글/하우스 날조).
  const rawLat = one(sp.lat)
  const rawLng = one(sp.lng)
  // 좌표 파싱 — 존재만 보면 ?lat=abc 같은 비숫자가 Number()→NaN 으로 엔진의
  // Swiss Ephemeris 앵글/하우스 계산까지 흘러간다(공유·수기편집 URL로 도달 가능).
  // 유한수가 아니면 타임존 기본값 + 미상 처리로 폴백해 NaN 주입을 막는다.
  const parsedLat = Number(rawLat)
  const parsedLng = Number(rawLng)
  const hasValidCoords = Number.isFinite(parsedLat) && Number.isFinite(parsedLng)
  const birthCityUnknown = !hasValidCoords
  // 출생 타임존 resolver — ?tz → 출생 좌표(?lat·?lng)의 tz → 사주 기준 존.
  const timeZone = resolveBirthTimezone(
    {
      timezone: one(sp.tz),
      latitude: hasValidCoords ? parsedLat : undefined,
      longitude: hasValidCoords ? parsedLng : undefined,
    },
    { context: 'integrated-report' }
  )
  // 좌표 미상 → 출생 타임존 기준점(Asia/Seoul = 서울 기본값, OD-2). 비한국 tz + 서울
  // 경도 조합은 시주를 ~15시간 밀었다(SAJU-9).
  const latitude = hasValidCoords ? parsedLat : defaultLatitudeFor(timeZone)
  const longitude = hasValidCoords ? parsedLng : defaultLongitudeFor(timeZone)
  const gender = one(sp.gender) === 'female' ? 'female' : 'male'

  const ctx = (await buildReportContext({
    birthDate,
    birthTime,
    gender,
    latitude,
    longitude,
    timeZone,
    birthTimeUnknown,
    birthCityUnknown,
    now,
  })) as unknown as Record<string, unknown>

  // 사용자 입력 메타 (이름·장소 등 raw 엔진이 안 알아채는 표시 전용 필드).
  ctx.input = {
    ...(ctx.input as object),
    birthTimeUnknown,
    birthCityUnknown,
    name: one(sp.name) ?? (lang === 'en' ? 'Client' : '내담자'),
    gender,
    place: one(sp.place) ?? (lang === 'en' ? 'Seoul, Republic of Korea' : '대한민국 서울'),
    timeZone,
    isoUTC: (() => {
      try {
        // 출생 현지시각(birthDate+birthTime, timeZone) → UTC 환산 표시. 엔진과 같은
        // resolver(OD-3) — 서머타임 공백·겹침 시각도 사주·점성과 같은 순간을 보여 준다.
        const { h, m } = parseHourMinute(birthTime || '00:00')
        const utc = resolveBirthInstantFromDate(birthDate, h, m, timeZone).utc
        return `${utc.toISOString().slice(0, 16).replace('T', ' ')} UTC`
      } catch {
        return ''
      }
    })(),
  }

  const data = natalToReportData(ctx, lang, now)
  const cross = buildCrossRows(ctx, lang, now)

  // 퍼널 — 무료 통합 리포트 결과 노출(date 가 있어 실제 풀이가 렌더되는 경우만).
  // 허브(funnel.free_hub.viewed) → 리포트 노출 → 상담사 CTA 클릭 으로 단계를 잇는다.
  recordCounter('funnel.integrated_report.viewed', 1)

  return (
    <>
      {/* 결과 렌더 — 초대에서 온 흐름이면 invite_converted 를 1회 쏜다(K 계산). */}
      <ReportInviteTracker hasResult />
      <IntegratedReport data={data} cross={cross} lang={lang} />
      <CounselorCTA
        lang={lang}
        funnelEvent="integrated_report.counselor_cta"
        question={{
          ko: '지금 시기에 제 리포트가 어떻게 작동하는지, 무엇부터 하면 좋을지 짚어주세요.',
          en: 'Show me how my report plays out in this season, and what to do first.',
        }}
      />
      <div style={{ display: 'flex', justifyContent: 'center', margin: '0 auto 48px' }}>
        <ReferralInviteButton isKo={lang === 'ko'} />
      </div>
    </>
  )
}
