// src/app/r/[token]/page.tsx
//
// 공개 공유 리딩 페이지 — 로그인 없이 누구나 볼 수 있는 읽기 전용 타로 결과.
// 친구가 카톡/엑스 링크로 들어와 카드+후크를 보고 "나도 뽑기" CTA 로 유입된다.
// 데이터는 토큰으로만 조회(getShareLink, Redis) — 없으면 notFound().
// 개인 리딩 보호를 위해 검색엔진 비색인(robots noindex).

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import {
  getShareLink,
  isCompatShare,
  isCalendarShare,
  isDayShare,
  isLifeShare,
  isReportShare,
  bumpShareViews,
} from '@/lib/tarot/shareLink'
import { recordCounter } from '@/lib/metrics/index'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import { CoupleView, type CoupleReading } from './CoupleView'
import { DayView } from './DayView'
import { LifeView } from './LifeView'
import { MonthView } from './MonthView'
import { TarotView } from './TarotView'
import { TypeView } from './TypeView'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type PageProps = { params: Promise<{ token: string }> }

// 각 분기 제목은 이미 '— DestinyPal' 을 달고 있다 — absolute 로 루트 템플릿('%s | DestinyPal')이
// 브랜드를 한 번 더 붙이지 않게 하고(' — DestinyPal | DestinyPal'), canonical 은 홈('/', 루트 기본값)이
// 아니라 이 공유 주소 자신을 가리킨다(noindex 는 그대로).
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params
  const meta = await shareMetadata(token)
  return {
    ...meta,
    title: typeof meta.title === 'string' ? { absolute: meta.title } : meta.title,
    alternates: { canonical: `/r/${encodeURIComponent(token)}` },
  }
}

async function shareMetadata(token: string): Promise<Metadata> {
  const reading = await getShareLink(token)
  if (!reading) {
    return { title: 'DestinyPal Tarot', robots: { index: false, follow: false } }
  }
  // 화면 문구 언어 — 공유한 사람의 언어(isKo)를 따르되, 영어 전용(KO_ENABLED=false) 중엔
  // 옛 한국어 공유도 UI 문구는 영어로. 저장된 본문(헤드라인 등)은 공유 당시 언어 그대로다.
  const isKo = KO_ENABLED && reading.isKo
  if (isCompatShare(reading)) {
    const headline = reading.verdict || (isKo ? 'DestinyPal 궁합' : 'DestinyPal Compatibility')
    const between = (reading as CoupleReading).friends ? '&' : '\u2665'
    const compatTitle = `${reading.nameA} ${between} ${reading.nameB} — DestinyPal`
    const compatDesc = (reading.verdict || reading.headline || '').slice(0, 160)
    return {
      title: headline.length > 60 ? compatTitle : `${headline} — DestinyPal`,
      description: compatDesc,
      robots: { index: false, follow: false },
      openGraph: { title: compatTitle, description: compatDesc, type: 'article' },
      twitter: { card: 'summary_large_image', title: compatTitle, description: compatDesc },
    }
  }
  if (isCalendarShare(reading)) {
    const calTitle = reading.headline
      ? `${reading.headline} — DestinyPal`
      : `${reading.periodLabel} — DestinyPal`
    const calDesc = (reading.headline || reading.periodLabel).slice(0, 160)
    return {
      title: calTitle,
      description: calDesc,
      robots: { index: false, follow: false },
      openGraph: { title: calTitle, description: calDesc, type: 'article' },
      twitter: { card: 'summary_large_image', title: calTitle, description: calDesc },
    }
  }
  if (isDayShare(reading)) {
    const dayTitle = `${reading.headline} — DestinyPal`
    const dayDesc = (reading.subline || reading.headline).slice(0, 160)
    return {
      title: dayTitle,
      description: dayDesc,
      robots: { index: false, follow: false },
      openGraph: { title: dayTitle, description: dayDesc, type: 'article' },
      twitter: { card: 'summary_large_image', title: dayTitle, description: dayDesc },
    }
  }
  if (isLifeShare(reading)) {
    const lifeTitle = `${reading.headline} — DestinyPal`
    const lifeDesc = (reading.subline || reading.headline).slice(0, 160)
    return {
      title: lifeTitle,
      description: lifeDesc,
      robots: { index: false, follow: false },
      openGraph: { title: lifeTitle, description: lifeDesc, type: 'article' },
      twitter: { card: 'summary_large_image', title: lifeTitle, description: lifeDesc },
    }
  }
  if (isReportShare(reading)) {
    const repTitle = `${reading.emoji} ${reading.typeName} — DestinyPal`
    const repDesc = reading.oneLiner.slice(0, 160)
    return {
      title: repTitle,
      description: repDesc,
      robots: { index: false, follow: false },
      openGraph: { title: repTitle, description: repDesc, type: 'article' },
      twitter: { card: 'summary_large_image', title: repTitle, description: repDesc },
    }
  }
  const title = reading.keyMessage
    ? `${reading.keyMessage} — DestinyPal`
    : isKo
      ? 'DestinyPal 타로 리딩'
      : 'DestinyPal Tarot Reading'
  const description = (reading.body || reading.question || '').slice(0, 160)
  // OG 이미지는 같은 세그먼트의 opengraph-image.tsx 가 자동 연결된다.
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: 'article' },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function SharedReadingPage({ params }: PageProps) {
  const { token } = await params
  const reading = await getShareLink(token)
  if (!reading) notFound()

  // 퍼널 측정 — 공유 링크가 실제로 열린 총 횟수(바이럴 도달, 종류 무관 총량).
  // 예전엔 이 kind-무관 총량을 'tarot.share.viewed' 로 찍어, 아래 종류별
  // (compatibility/calendar/day/life/report).share.viewed 가 다 여기에도 더해져
  // 타로 조회수가 전체 조회수로 뻥튀기됐다. 종류 무관 총량은 'share.viewed' 로,
  // 타로 고유 조회는 종류 분기(레거시 타로 = kind 미매치)에서 따로 세게 둔다.
  recordCounter('share.viewed', 1)

  // 화면 문구 언어 — 공유한 사람의 언어(isKo)를 따르되, 영어 전용(KO_ENABLED=false) 중엔
  // 옛 한국어 공유도 UI 문구는 영어로. 저장된 본문(헤드라인 등)은 공유 당시 언어 그대로다.
  const isKo = KO_ENABLED && reading.isKo
  const locale = isKo ? 'ko' : 'en'

  if (isCompatShare(reading)) {
    recordCounter('compatibility.share.viewed', 1)
    return (
      <CoupleView
        reading={reading}
        token={token}
        isKo={isKo}
        socialProof={await openedLine(token, isKo)}
      />
    )
  }
  if (isCalendarShare(reading)) {
    recordCounter('calendar.share.viewed', 1)
    return <MonthView reading={reading} locale={locale} />
  }
  if (isReportShare(reading)) {
    recordCounter('report.share.viewed', 1)
    return <TypeView reading={reading} token={token} locale={locale} />
  }
  if (isDayShare(reading)) {
    recordCounter('calendar.dayShare.viewed', 1)
    return <DayView reading={reading} locale={locale} />
  }
  if (isLifeShare(reading)) {
    recordCounter('life.share.viewed', 1)
    return <LifeView reading={reading} locale={locale} />
  }

  // 여기까지 오면 타로(레거시 포함, kind 미매치) — 다른 종류처럼 고유 조회수를
  // 따로 센다(총량은 위 share.viewed). 예전엔 타로 전용 카운터가 없어 위의
  // 'tarot.share.viewed' 총량이 타로 값으로 오인됐다.
  recordCounter('tarot.share.viewed', 1)
  return <TarotView reading={reading} locale={locale} />
}

/**
 * 소셜 증거 — 이 결과(토큰)가 지금까지 몇 번 열렸나. 너무 작은 수(<5)는 오히려 빈약해 보여
 * 숨긴다. best-effort 라 실패하면 0 → 표시 안 함. 미리보기 로봇과 새로고침도 세는 수라 궁합 말고는
 * 더 보여 주지 않는다.
 */
async function openedLine(token: string, isKo: boolean): Promise<string | null> {
  const views = await bumpShareViews(token)
  if (views < 5) return null
  return isKo
    ? `지금까지 ${views.toLocaleString()}번 열린 결과예요`
    : `Opened ${views.toLocaleString()} times so far`
}
