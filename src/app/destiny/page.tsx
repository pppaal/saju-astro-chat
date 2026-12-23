/* ============================================================
   /destiny — 인생 흐름 (인생 전체)
   ───────────────────────────────────────────────────────────
   운흐름 캘린더(/calendar, 월/일)와 분리된 "인생 스케일" surface.
   세션·본명 가드는 loadLifetimeData 로 캘린더와 규약을 공유하되, 빌드는
   연 cells 없는 경량 경로다 — 인생 티어는 natal + 인생곡선 + now 로 완결
   (감사: 연 풀빌드 ~8s 중 이 화면에 닿는 산출물이 없었다). 올해(세운)
   부터는 캘린더가 담당 — 인생에서 좁히면 /calendar 로 건너간다.
   ============================================================ */

import { Suspense } from 'react'
import type { Metadata } from 'next'
import { birthPageMetadata } from '../calendar/birthPageMeta'
import { getServerLocale } from '@/components/seo/SEO'
import { getServerSession } from '@/lib/auth/session'
import BirthRequiredFallback from '../calendar/birth-required'
import BirthGate from '@/components/birth/BirthGate'
import { loadLifetimeData, parseBirthOverride, type BirthOverride } from '../calendar/loadTierData'
import DestinyShellSkeleton from '@/components/calendar/DestinyShellSkeleton'
import DestinyLifeClient from './DestinyLifeClient'
import CounselorCTA from '@/components/report/CounselorCTA'
import YearReportEntry from '@/components/yearReport/YearReportEntry'
import { lifetimeCounselorSuggestions } from '@/lib/funnel/counselorSuggestions'

// 서버 컴포넌트 — 세션/쿼리 기반이라 force-dynamic.
export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

/** What the page says before it has a birth date. It is in the first answer of the server. */
const INTRO = {
  en: {
    title: 'Your life on one curve',
    subtitle:
      'A destiny timeline from your birth date: 10-year cycles and your next turning point, by Korean saju and Western astrology. Free, no sign-in.',
  },
  ko: {
    title: '내 인생을 한 곡선으로',
    subtitle:
      '생년월일로 그리는 인생 흐름이에요. 10년 단위 큰 흐름과 다음 전환점을 사주와 서양 점성술로 보여 드려요. 무료이고 로그인은 필요 없어요.',
  },
} as const

/** 검색 메타 — 출생 쿼리 보기는 noindex, canonical 은 맨 경로(감사 ui-run-22). */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SP>
}): Promise<Metadata> {
  return birthPageMetadata('destiny', await searchParams, await getServerLocale())
}

export default async function DestinyLifePage({ searchParams }: { searchParams: Promise<SP> }) {
  // ?date=&time=&lat=&lng=&tz=&gender= 가 있으면 로그인 없이 그 사람 기준으로.
  const override = parseBirthOverride(await searchParams)
  const life = <Life override={override} />
  // No birth date and nobody signed in: there is nothing to work out, so the headline and the form go out at
  // once. No loading.tsx in this folder: Next would put this page behind the waiting screen too.
  if (!override && !(await getServerSession())?.user?.id) return life
  return <Suspense fallback={<DestinyShellSkeleton />}>{life}</Suspense>
}

async function Life({ override }: { override: BirthOverride | null }) {
  const data = await loadLifetimeData(override)
  if (data.kind === 'login') return <BirthRequiredFallback reason="login" locale={data.lang} />
  if (data.kind === 'no-birth')
    return <BirthRequiredFallback reason="no-birth" locale={data.lang} />
  if (data.kind === 'rate-limited')
    return <BirthRequiredFallback reason="rate-limited" locale={data.lang} />
  if (data.kind === 'guest')
    return <BirthGate base="/destiny" locale={data.lang} signedIn={false} {...INTRO[data.lang]} />

  const { topbar, user, lifetime, lang, counselorBirth } = data
  return (
    <>
      <DestinyLifeClient topbar={topbar} user={user} lifetime={lifetime} />
      {/* 추천 첫 질문 — 이 화면이 그린 엔진 결과(올해 세운·지금 대운·곡선 다음 마디)에서만.
          누르면 상담사 입력창에 채워질 뿐 자동 전송하지 않는다. */}
      <CounselorCTA
        lang={lang}
        birth={counselorBirth}
        funnelEvent="destiny.counselor_cta"
        suggestions={lifetimeCounselorSuggestions(lifetime)}
        suggestionEvent="destiny.counselor_question"
        question={{
          ko: '제 인생 큰 흐름(대운)을 더 깊이 짚어주세요.',
          en: 'Walk me through my life’s larger flow and luck cycles.',
        }}
      />
      {/* 2027 신년 리포트 무료 미리보기 — 플래그 꺼짐이면 렌더하지 않는다. */}
      <YearReportEntry lang={lang} />
    </>
  )
}
