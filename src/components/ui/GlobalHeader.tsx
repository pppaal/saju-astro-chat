'use client'

import { Suspense, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useI18n } from '@/i18n/I18nProvider'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import { AppHeader, AppHeaderIconButton } from './AppHeader'
import { MenuDrawerPanel } from './MenuDrawerPanel'

// 비-메인/비-상담사/비-타로 페이지(블로그·정책·FAQ·요금제 등)의 상단 헤더.
// 메인/타로/운명상담사/궁합과 동일한 공용 AppHeader 컴포넌트를 사용해서
// 햄버거(왼쪽) + 워드마크(가운데) + EN/KO 토글(오른쪽)이 모든 페이지에서
// 같은 X 좌표에 위치하도록 통일한다. 드로어 내용은 MenuDrawerPanel 이
// 위임받아 처리(타로 경로일 땐 자동으로 "타로 리딩 기록" 항목 추가).

function GlobalHeaderContent() {
  const { locale, setLocale } = useI18n()
  const pathname = usePathname()
  const [drawerOpen, setDrawerOpen] = useState(false)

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

  // 라이트 페이지 위에 떴을 땐 ink 톤(흰 배경) 으로, 다크 cosmic 페이지에선
  // cosmic 변형(투명 배경). AppHeader 의 theme 토큰으로 직접 전달.
  const LIGHT_PAGE_PREFIXES = ['/profile', '/compatibility', '/policy', '/contact']
  const isLightPage = Boolean(
    pathname && LIGHT_PAGE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  )
  const theme: 'cosmic' | 'light' = isLightPage ? 'light' : 'cosmic'
  const drawerVariant: 'dark' | 'light' = isLightPage ? 'light' : 'dark'

  return (
    <>
      {/* fixed 컨테이너로 viewport 상단에 고정. AppHeader 자체는 layout:home 으로
          max-w 860 가운데 정렬 → 메인 페이지 햄버거와 정확히 같은 X 좌표. */}
      <div
        className="fixed top-0 inset-x-0 z-[var(--z-sticky-header)]"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
        role="banner"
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
      <GlobalHeaderContent />
    </Suspense>
  )
}
