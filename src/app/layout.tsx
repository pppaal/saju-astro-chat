//src/app/layout.tsx

import type { Metadata, Viewport } from 'next'
import './globals.css'
import StarrySky from '@/components/ui/StarrySky'
import BackButtonWrapper from '@/components/ui/BackButtonWrapper'
import Footer from '@/components/ui/Footer'
import { ErrorBoundaryProvider } from '@/components/providers/ErrorBoundaryProvider'
import { ConsentProvider } from '@/contexts/ConsentContext'
import { ConsentBanner } from '@/components/consent/ConsentBanner'

import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, SITE_DESCRIPTION } from '@/components/seo/SEO'
import { GoogleAnalytics } from '@/components/analytics/GoogleAnalytics'
import { MicrosoftClarity } from '@/components/analytics/MicrosoftClarity'
import { VisitorBeacon } from '@/components/analytics/VisitorBeacon'
import AuthProvider from '@/components/AuthProvider'
import ScrollRestoration from '@/components/ui/ScrollRestoration'
import GlobalHeader from '@/components/ui/GlobalHeader'
import SkipLink from '@/components/ui/SkipLink'
import { WebVitalsReporter } from '@/components/performance/WebVitalsReporter'
import { ReactNode, Suspense } from 'react'
import localFont from 'next/font/local'
import { headers } from 'next/headers'
import { KO_ENABLED, enabledLocale } from '@/i18n/localeSwitch'
import { v9FontVars } from '@/app/fonts/v9'
import { ClientProviders } from './ClientProviders'

// Fonts are self-hosted (next/font/local) instead of next/font/google so the
// production build never has to reach fonts.googleapis.com at build time —
// that network fetch was failing in CI/sandboxed builds and breaking the
// whole build. Files live in ./fonts (latin subset, sourced from @fontsource).

// Primary fonts with optimized loading
const montserrat = localFont({
  src: [
    { path: './fonts/montserrat-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/montserrat-latin-700-normal.woff2', weight: '700', style: 'normal' },
    { path: './fonts/montserrat-latin-800-normal.woff2', weight: '800', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-montserrat',
})

const notoKr = localFont({
  src: [
    { path: './fonts/noto-sans-kr-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/noto-sans-kr-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-noto-kr',
})

// Secondary fonts for specific pages
const cinzel = localFont({
  src: [
    { path: './fonts/cinzel-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/cinzel-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-cinzel',
})

const lora = localFont({
  src: [
    { path: './fonts/lora-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/lora-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-lora',
  preload: false,
})

// `themeColor` drives the mobile status bar / browser chrome tint. The v9 paper
// routes (/, /destiny, /calendar) override it with their own `viewport` export.
//
// `interactiveWidget: 'resizes-content'` tells the browser to shrink the
// layout viewport when the on-screen keyboard opens instead of pushing fixed
// elements upward. Without this, iOS Safari shifts Toast/CreditDepletedModal
// /InlineTarotModal/ShareButton/CounselorSidebar/ConsentBanner above the
// keyboard, often off-screen. Next's Viewport type doesn't yet expose this
// field, so we widen with an intersection type.
export const viewport: Viewport & { interactiveWidget?: string } = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: '#07091a',
}

// 한국어 메타 키워드 — KO_ENABLED 일 때만 metadata.keywords 에 싣는다.
const KO_KEYWORDS = [
  '데스티니팔',
  '사주',
  '사주풀이',
  'AI 사주',
  '운세',
  '오늘의 운세',
  '운세 캘린더',
  '타로',
  'AI 타로',
  '궁합',
  'AI 궁합',
  '점성술',
  'AI 상담',
  '운명 상담',
]

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_BASE_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://destinypal.com')
  ),
  title: {
    default: 'DestinyPal — AI Korean Astrology, Tarot, Compatibility & Fortune Calendar',
    template: '%s | DestinyPal',
  },
  // 155자 이하, 엔진이 계산한다는 말로(SITE_DESCRIPTION — QA R-CA-9 · triage A5).
  description: SITE_DESCRIPTION.en,
  keywords: [
    // Core brand
    'DestinyPal',
    'destinypal',
    // English — primary (영어 시장 우선)
    'ai saju',
    'saju reading',
    'four pillars of destiny',
    'korean fortune telling',
    'ai astrology',
    'birth chart reading',
    'natal chart',
    'ai tarot reading',
    'free tarot online',
    'horoscope today',
    'daily horoscope',
    'compatibility test',
    'astrology compatibility',
    'synastry chart',
    'fortune calendar',
    'ai fortune teller',
    'ai life counselor',
    'ai destiny',
    'destiny matrix',
    'destiny reading',
    // Korean — 영어 전용(KO_ENABLED=false) 중엔 싣지 않는다.
    ...(KO_ENABLED ? KO_KEYWORDS : []),
  ],
  applicationName: 'DestinyPal',
  authors: [{ name: 'DestinyPal' }],
  creator: 'DestinyPal',
  publisher: 'DestinyPal',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'DestinyPal',
  },
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    // 영어 전용(KO_ENABLED=false) 중엔 ko_KR 대체 로케일을 광고하지 않는다.
    ...(KO_ENABLED ? { alternateLocale: ['ko_KR'] } : {}),
    url: '/',
    siteName: 'DestinyPal',
    title: 'DestinyPal — AI Korean Astrology, Tarot & Fortune Calendar',
    description: SITE_DESCRIPTION.en,
    images: [
      {
        url: '/og-card-v2.png',
        width: 1200,
        height: 630,
        alt: 'DestinyPal — AI Korean Astrology, Tarot & Fortune Calendar',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'DestinyPal — AI Korean Astrology, Tarot & Fortune Calendar',
    description: SITE_DESCRIPTION.en,
    images: ['/og-card-v2.png'],
    creator: '@destinypal',
    site: '@destinypal',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  alternates: {
    canonical: '/',
    languages: {
      // /ko 경로 프리픽스(proxy.ts 리라이트)로 한국어가 고유 URL 을 갖는다.
      // 같은 URL 을 en/ko 가 공유하면 hreflang 이 무력해 서로 경쟁했다.
      // 영어 전용(KO_ENABLED=false) 중엔 /ko 가 영어 URL 로 308 이라 ko 대안을 싣지 않는다.
      'en-US': '/',
      ...(KO_ENABLED ? { 'ko-KR': '/ko' } : {}),
      'x-default': '/',
    },
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION,
    yandex: process.env.NEXT_PUBLIC_YANDEX_VERIFICATION,
    // 네이버 서치어드바이저 소유 확인 — 한국어 운세 검색 유입의 핵심 엔진.
    // 등록 시 발급되는 메타태그 content 값을 env 로 넣으면 <meta name="naver-site-verification">가 렌더된다.
    ...(process.env.NEXT_PUBLIC_NAVER_VERIFICATION
      ? { other: { 'naver-site-verification': process.env.NEXT_PUBLIC_NAVER_VERIFICATION } }
      : {}),
  },
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Get nonce + server-resolved locale from middleware
  const headersList = await headers()
  const nonce = headersList.get('x-nonce') || ''
  // 로케일 스위치를 거친다 — 영어 전용(KO_ENABLED=false) 중엔 x-locale 과 무관하게 'en'.
  const serverLocale = enabledLocale(headersList.get('x-locale'))

  const websiteJsonLd = generateJsonLd({
    type: 'WebSite',
    name: 'DestinyPal',
    // 서버 로캘로 고른다 — EN 우선 사이트에 KO 설명만 있던 문제(triage A5).
    description: SITE_DESCRIPTION[serverLocale === 'ko' ? 'ko' : 'en'],
  })

  const organizationJsonLd = generateJsonLd({
    type: 'Organization',
  })

  return (
    // 배경/color-scheme 은 globals.css 의 html 규칙에 있다(인라인 style 은
    // html:has([data-surface='paper']) 규칙까지 이겨 v9 화면을 navy 로 덮는다).
    <html lang={serverLocale} data-theme="dark" data-scroll-behavior="smooth">
      <head>
        {/* manifest 링크는 metadata.manifest 가 낸다 — 손으로 또 쓰면 <link rel="manifest"> 가 두 개 */}
        <link rel="apple-touch-icon" href="/logo/logo.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="DestinyPal" />
        <JsonLd data={websiteJsonLd} />
        <JsonLd data={organizationJsonLd} />
      </head>
      {/* v9 글꼴 변수(--font-v9-sans/mono/serif)도 <body> 에 — 포털(document.body 로 그리는 시트 ·
          모달)이 V9Root 밖에서도 v9 글꼴을 읽게(V9Scope). 변수 정의만 얹을 뿐, 이 변수를 읽는 건
          v9 토큰 루트(V9Root · V9Scope) 안뿐이라 navy 화면 글꼴은 그대로다. */}
      <body
        className={`
          ${montserrat.variable}
          ${notoKr.variable}
          ${cinzel.variable}
          ${lora.variable}
          ${v9FontVars}
        `}
        style={{
          fontFamily:
            "var(--font-noto-kr), var(--font-montserrat), 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif",
        }}
      >
        {/* 첫 Tab — 본문의 시작으로(<main> 안에 상단 바를 그리는 화면은 그 바 뒤의 SkipTarget, K1). */}
        <SkipLink locale={serverLocale} />

        <ConsentProvider>
          {/* Analytics */}
          <Suspense fallback={null}>
            <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_ID || ''} nonce={nonce} />
          </Suspense>
          <Suspense fallback={null}>
            <MicrosoftClarity clarityId={process.env.NEXT_PUBLIC_CLARITY_ID || ''} nonce={nonce} />
          </Suspense>

          <ErrorBoundaryProvider>
            <AuthProvider>
              <WebVitalsReporter />
              <Suspense fallback={null}>
                <VisitorBeacon />
              </Suspense>
              <ScrollRestoration />
              <ClientProviders initialLocale={serverLocale}>
                <StarrySky />
                <BackButtonWrapper />
                <GlobalHeader />
                <main id="main-content">{children}</main>
                <Footer />
                <ConsentBanner />
              </ClientProviders>
            </AuthProvider>
          </ErrorBoundaryProvider>
        </ConsentProvider>
      </body>
    </html>
  )
}
