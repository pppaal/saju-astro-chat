'use client'

import { Suspense, useEffect, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { useI18n } from '@/i18n/I18nProvider'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import { AppHeader, AppHeaderIconButton } from './AppHeader'
import { MenuDrawerPanel } from './MenuDrawerPanel'
import { headerThemeForPath, type HeaderTheme } from './headerTheme'

/** 이만큼 내려가면 헤더에 바탕을 깐다 — 본문 글자가 워드마크 · ☰ 밑으로 지나가며 겹쳐 읽히지 않게. */
const SCROLLED_AT_PX = 8

/** 스크롤했는지 — 바탕 없는 헤더가 본문 위에 겹치는 순간만 바탕을 깐다(맨 위에선 투명 그대로). */
function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > SCROLLED_AT_PX)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])
  return scrolled
}

// 비-메인/비-상담사/비-타로 페이지(블로그·정책·FAQ·요금제 등)의 상단 헤더.
// 메인/타로/운명상담사/궁합과 동일한 공용 AppHeader 컴포넌트를 사용해서
// 햄버거(왼쪽) + 워드마크(가운데) + EN/KO 토글(오른쪽)이 모든 페이지에서
// 같은 X 좌표에 위치하도록 통일한다. 드로어 내용은 MenuDrawerPanel 이
// 위임받아 처리(타로 경로일 땐 자동으로 "타로 리딩 기록" 항목 추가).

function GlobalHeaderContent({ pageTheme }: { pageTheme?: HeaderTheme }) {
  const { locale, setLocale } = useI18n()
  const pathname = usePathname()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const scrolled = useScrolled()

  const isKo = locale === 'ko'
  const nextLocaleLabel = isKo ? 'EN' : 'KO'
  const localeAriaLabel = isKo ? 'Switch to English' : '한국어로 전환'

  // 자기 상단 네비를 가진 페이지에서는 글로벌 헤더를 숨긴다 — 두 헤더가 겹쳐
  // 보이는 사고 방지. 메인/타로/상담사 페이지가 여기에 해당.
  const isMainPage = !pathname || pathname === '/' || pathname === ''
  const hasCustomPageHeader = Boolean(
    pathname &&
    ['/destiny-counselor', '/astrology/counselor', '/compatibility/counselor', '/tarot'].includes(
      pathname
    )
  )
  const isAdminPage = Boolean(pathname && pathname.startsWith('/admin'))
  // 캘린더(destinypal 5-tier)는 자체 상단 chrome(브랜드·EN 토글·티어 라벨)을
  // 가진 몰입형 화면 — 글로벌 헤더의 "DestinyPal" 워드마크가 캘린더 토프바 위에
  // 겹쳐 뜨므로 /calendar* 에선 글로벌 헤더를 숨긴다.
  const isCalendarPage = Boolean(pathname && pathname.startsWith('/calendar'))
  // "나의 2027 달력"(/2027 미리보기 · /year-report/[id])도 자체 상단 바(브랜드 · 나의 2027 · tz)를 가진다.
  const isYearCalendarPage = Boolean(
    pathname && (pathname === '/2027' || pathname.startsWith('/year-report/'))
  )
  if (isMainPage || hasCustomPageHeader || isAdminPage || isCalendarPage || isYearCalendarPage) {
    return null
  }

  // 밝은(크림 · 흰) 페이지 위에선 진한 글자(light), 어두운 cosmic 페이지에선 흰 글자(cosmic).
  // 목록은 headerThemeForPath(헤더 대비 — 사이트 점검 FX-11).
  const theme = pageTheme ?? headerThemeForPath(pathname)
  const isLightPage = theme === 'light'
  const drawerVariant: 'dark' | 'light' = isLightPage ? 'light' : 'dark'

  // 맨 위(스크롤 0)에선 헤더 막대가 투명이라, 막대의 빈 곳이 그 밑 링크(빵부스러기 'Home' 등)의
  // 클릭을 가로채지 않게 통과시킨다 — 버튼만 받는다. 스크롤하면 바탕을 깔아 본문 글자와 겹치지 않게 하고,
  // 그땐 가려진 본문이 눌리지 않도록 막대 전체가 받는다.
  const barClass = scrolled
    ? isLightPage
      ? 'bg-[rgba(250,248,243,0.92)] shadow-[0_1px_0_rgba(28,25,23,0.08)] backdrop-blur-md'
      : 'bg-[rgba(10,12,28,0.82)] shadow-[0_1px_0_rgba(212,181,114,0.14)] backdrop-blur-md'
    : 'pointer-events-none [&_button]:pointer-events-auto [&_a]:pointer-events-auto'

  return (
    <>
      {/* fixed 컨테이너로 viewport 상단에 고정. AppHeader 자체는 layout:home 으로
          max-w 860 가운데 정렬 → 메인 페이지 햄버거와 정확히 같은 X 좌표. */}
      <div
        className={`fixed top-0 inset-x-0 z-[var(--z-sticky-header)] transition-[background-color,box-shadow] duration-200 ${barClass}`}
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
        role="banner"
        data-header-theme={theme}
        data-scrolled={scrolled ? 'true' : 'false'}
      >
        <AppHeader
          layout="home"
          theme={theme}
          onMenuClick={() => setDrawerOpen(true)}
          menuLabel={isKo ? '메뉴 열기' : 'Open menu'}
          centerSlot="DestinyPal"
          rightSlot={
            // 영어 전용(KO_ENABLED=false, i18n/localeSwitch) 중엔 EN/KO 토글을 숨긴다 — AppHeader
            // 가 빈 우측 슬롯 폭을 유지해 워드마크는 그대로 가운데. 재활성화 시 그대로 돌아온다.
            KO_ENABLED ? (
              <AppHeaderIconButton
                onClick={() => setLocale(isKo ? 'en' : 'ko')}
                label={localeAriaLabel}
                isText
              >
                {nextLocaleLabel}
              </AppHeaderIconButton>
            ) : null
          }
        />
      </div>

      <MenuDrawerPanel
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        locale={locale === 'ko' ? 'ko' : 'en'}
        variant={drawerVariant}
      />
    </>
  )
}

/**
 * /integrated-report 는 한 주소가 두 화면이다 — 생일(?date=)이 있으면 크림색 결과, 없으면 어두운 생일 창.
 * useSearchParams 는 여기서만 부른다(공용 머리글에서 부르면 정적 페이지의 머리글이 서버 HTML 에서 빠진다).
 */
function ReportHeader() {
  return <GlobalHeaderContent pageTheme={useSearchParams().has('date') ? 'light' : 'cosmic'} />
}

function HeaderForPage() {
  return usePathname() === '/integrated-report' ? <ReportHeader /> : <GlobalHeaderContent />
}

// Suspense fallback — 헤더 영역의 reserved 공간만 표시(레이아웃 점프 방지).
function GlobalHeaderSkeleton() {
  return (
    <div
      className="fixed top-0 inset-x-0 z-[var(--z-sticky-header)] h-12"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
      role="banner"
      aria-busy="true"
      aria-label="Loading header"
    />
  )
}

export default function GlobalHeader() {
  return (
    <Suspense fallback={<GlobalHeaderSkeleton />}>
      <HeaderForPage />
    </Suspense>
  )
}
