//src/app/layout.tsx

import type { Metadata, Viewport } from 'next'
import './globals.css'
import '../styles/mobile-touch.css'
import '../components/site/tokens.css'
import { OldShell, PaperHead, RootMain } from '@/components/site/RootParts'
import { Toasts } from '@/components/site/Toast'
import StarrySky from '@/components/ui/StarrySky'
import Footer from '@/components/ui/Footer'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { ConsentProvider } from '@/contexts/ConsentContext'
import { ConsentBanner } from '@/components/consent/ConsentBanner'

import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd } from '@/components/seo/SEO'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { HOME_DESCRIPTION, HOME_TITLE, HOME_PICTURE_ALT } from '@/lib/seo/siteText'
import { cardLookNow } from '@/lib/tarot/table/flag'
import { GoogleAnalytics } from '@/components/analytics/GoogleAnalytics'
import { MicrosoftClarity } from '@/components/analytics/MicrosoftClarity'
import { VisitorBeacon } from '@/components/analytics/VisitorBeacon'
import AuthProvider from '@/components/AuthProvider'
import { CardLookProvider } from '@/components/tarot/cards/CardLook'
import ScrollRestoration from '@/components/ui/ScrollRestoration'
import { WebVitalsReporter } from '@/components/performance/WebVitalsReporter'
import { ReactNode, Suspense } from 'react'
import localFont from 'next/font/local'
import { headers } from 'next/headers'
import { KO_ENABLED, enabledLocale } from '@/i18n/localeSwitch'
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
  // Not in the first screen of any page (measured on phone and desktop), so nobody waits for it.
  preload: false,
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

const merriweather = localFont({
  src: [
    { path: './fonts/merriweather-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/merriweather-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-merriweather',
  preload: false,
})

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
}

// 한국어 메타 키워드 — KO_ENABLED 일 때만 metadata.keywords 에 싣는다(i18n/localeSwitch).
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

// Our name on X, only when it is set. Nothing in this repo proves that an account is ours, so none is
// written here by hand. SEO.tsx follows the same rule for the pages.
const X_HANDLE = process.env.NEXT_PUBLIC_TWITTER_HANDLE?.trim()

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_BASE_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://destinypal.com')
  ),
  title: {
    default: HOME_TITLE.en,
    template: '%s | DestinyPal',
  },
  description: HOME_DESCRIPTION.en,
  // Google does not read these words. The list is short and names only what the site really has.
  keywords: [
    'DestinyPal',
    'Destiny Pal',
    'saju reading',
    'four pillars of destiny',
    'korean astrology',
    'birth chart reading',
    'destiny calendar',
    'compatibility by birthday',
    'ai tarot reading',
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
    siteName: 'DestinyPal',
    title: HOME_TITLE.en,
    description: HOME_DESCRIPTION.en,
    images: [
      {
        url: '/og/home',
        width: 1200,
        height: 630,
        alt: HOME_PICTURE_ALT,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: HOME_TITLE.en,
    description: HOME_DESCRIPTION.en,
    images: ['/og/home'],
    ...(X_HANDLE ? { creator: X_HANDLE, site: X_HANDLE } : {}),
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
  // No `alternates` and no openGraph.url here. Every page below takes over what stands here, so a page
  // without its own address told Google that it was the home page. Each page names itself instead
  // (tests/app/ownAddress.guard.test.ts).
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

  const websiteJsonLd = generateJsonLd({ type: 'WebSite' })
  const organizationJsonLd = generateJsonLd({ type: 'Organization', locale: serverLocale })

  return (
    <html
      lang={serverLocale}
      data-theme="dark"
      data-scroll-behavior="smooth"
      // /2027 is switched off: the menu, which runs in the browser, does not name it then.
      data-year-closed={isYearReportEnabled() ? undefined : ''}
      style={{ colorScheme: 'dark', backgroundColor: '#07091a' }}
    >
      <head>
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/logo/logo.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="DestinyPal" />
        <PaperHead />
        <JsonLd data={websiteJsonLd} />
        <JsonLd data={organizationJsonLd} />
      </head>
      <body
        className={`
          ${montserrat.variable}
          ${notoKr.variable}
          ${cinzel.variable}
          ${lora.variable}
          ${merriweather.variable}
        `}
        style={{
          fontFamily:
            "var(--font-noto-kr), var(--font-montserrat), 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif",
        }}
      >
        <a href="#main-content" className="skip-to-main">
          Skip to main content
        </a>

        <ConsentProvider>
          {/* Analytics */}
          <Suspense fallback={null}>
            <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_ID || ''} nonce={nonce} />
          </Suspense>
          <Suspense fallback={null}>
            <MicrosoftClarity clarityId={process.env.NEXT_PUBLIC_CLARITY_ID || ''} nonce={nonce} />
          </Suspense>

          <ErrorBoundary>
            <AuthProvider>
              <WebVitalsReporter />
              <Suspense fallback={null}>
                <VisitorBeacon />
              </Suspense>
              <ScrollRestoration />
              <ClientProviders initialLocale={serverLocale}>
                <OldShell>
                  <StarrySky />
                </OldShell>
                {/* Which deck of tarot cards is shown: the browser cannot read the switch. */}
                <CardLookProvider look={cardLookNow()}>
                  <RootMain>{children}</RootMain>
                </CardLookProvider>
                <OldShell>
                  <Footer />
                  <Toasts locale={serverLocale} />
                </OldShell>
                <ConsentBanner />
              </ClientProviders>
            </AuthProvider>
          </ErrorBoundary>
        </ConsentProvider>
      </body>
    </html>
  )
}
