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
import { isEditing, queryOf } from '@/components/birth/paper/birthQuery'
import { StartPage } from '@/components/birth/paper/StartPage'
import { getServerLocale } from '@/components/seo/SEO'
import { NoticePage } from '@/components/site/NoticePage'
import { PageLoading } from '@/components/site/PageLoading'
import { getServerSession } from '@/lib/auth/session'
import { isYearReportEnabled, YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { birthPageMetadata } from '../calendar/birthPageMeta'
import { loadLifetimeData, parseBirthOverride } from '../calendar/loadTierData'
import { LifeView } from './LifeView'
import { LIFE_WORDS } from './words'

// 서버 컴포넌트 — 세션/쿼리 기반이라 force-dynamic.
export const dynamic = 'force-dynamic'

type SP = Record<string, string | string[] | undefined>

/** 검색 메타 — 출생 쿼리 보기는 noindex, canonical 은 맨 경로(감사 ui-run-22). */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SP>
}): Promise<Metadata> {
  return birthPageMetadata('destiny', await searchParams, await getServerLocale())
}

export default async function DestinyLifePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const life = <Life sp={sp} />
  // No birth date and nobody signed in, or a birth date to correct: there is nothing to work out, so the
  // headline and the form go out at once. No loading.tsx in this folder: Next would put this page behind
  // the waiting screen too.
  const nothingToWorkOut = !parseBirthOverride(sp) && !(await getServerSession())?.user?.id
  if (isEditing(sp) || nothingToWorkOut) return life
  return (
    <Suspense
      fallback={<PageLoading title={{ en: LIFE_WORDS.en.title, ko: LIFE_WORDS.ko.title }} />}
    >
      {life}
    </Suspense>
  )
}

/** The page with a birth date, or the form when there is none. Only this part takes a moment. */
async function Life({ sp }: { sp: SP }) {
  if (isEditing(sp)) return start(await getServerLocale(), true)
  // ?date=&time=&lat=&lng=&tz=&gender= 가 있으면 로그인 없이 그 사람 기준으로.
  const data = await loadLifetimeData(parseBirthOverride(sp))
  if (data.kind === 'rate-limited') {
    const { action, ...words } = LIFE_WORDS[data.lang].tooMany
    return (
      <NoticePage
        kind="offline"
        locale={data.lang}
        {...words}
        actions={[{ label: action, href: `/destiny?${queryOf(sp)}` }]}
      />
    )
  }
  if (data.kind !== 'ok') return start(data.lang)
  const { user, lifetime, lang, counselorBirth } = data
  return (
    <LifeView
      locale={lang}
      user={user}
      lifetime={lifetime}
      birth={counselorBirth}
      query={queryOf(sp)}
      nextYear={isYearReportEnabled() ? YEAR_REPORT_TARGET_YEAR : null}
    />
  )
}

function start(locale: 'ko' | 'en', editing = false) {
  return (
    <StartPage
      base="/destiny"
      locale={locale}
      {...LIFE_WORDS[locale].start}
      art="waves"
      editing={editing}
    />
  )
}
