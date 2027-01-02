// Sentry error monitoring - re-enabled
import { withSentryConfig } from '@sentry/nextjs'
// Bundle Analyzer - enable with ANALYZE=true npm run build
import bundleAnalyzer from '@next/bundle-analyzer'
// 파일 경로: next.config.ts
//
// PWA(오프라인/푸시): 예전엔 @ducanh2912/next-pwa(withPWA)로 sw.js 를 생성했으나,
// 이 프로젝트의 `next build` 는 Turbopack 으로 돌고 next-pwa 는 webpack 플러그인
// 이라 아무 sw.js 도 생성되지 않았다(설정만 있고 무효). 실제 오프라인 폴백·웹
// 푸시는 정적 통합 SW(public/push-sw.js)를 ServiceWorkerStabilityGuard 가 등록해
// 처리한다. 오도를 유발하던 죽은 withPWA 래퍼/설정은 제거했다.

import path from 'path'
import type { Configuration } from 'webpack'

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
})

const isVercelBuild = process.env.VERCEL === '1' || process.env.VERCEL === 'true'
const resolvedDistDir = process.env.NEXT_DIST_DIR || (isVercelBuild ? '.next' : 'tmp/.next')

// ── Swiss Ephemeris 를 서버리스 함수에 싣기 ─────────────────────────────────
// swisseph 는 네이티브 애드온을 `require(__dirname + '/../build/Release/swisseph.node')` 로
// 부른다. 빌드(Next 16 `next build` = Turbopack)의 파일 추적은 이 경로를 따라가지 못해
// 라우트 추적(.nft.json)에 lib/swisseph.js 만 실리고 swisseph.node 는 빠진다 — 배포 함수에서
// require 가 MODULE_NOT_FOUND 로 죽고, 캘린더 · 인생 흐름 · 통합 리포트 · 신년 리포트 ·
// 상담사의 점성 계산이 통째로 실패한다(2026-12 장애). 그래서 아래 라우트에 직접 싣는다.
//
// 키 모양 주의: Turbopack 은 키를 엔트리 이름('app/calendar/page', 'app/api/calendar/month/route')
// 에, webpack 은 '/app/calendar' 에 "포함" 매칭한다. 예전 키처럼 '/app/' 로 시작하면 webpack
// 에서만 맞고 Turbopack 빌드에선 아무 라우트에도 안 맞아 조용히 무시된다 — 그게 장애 원인.
// '/app' 없이 라우트 경로 조각으로 쓴다('/calendar' 는 /calendar/** 와 /api/calendar/** 를 덮는다).
//
// 빠진 라우트는 두 곳에서 잡는다: tests/config/engineTraceIncludes.test.ts(엔진을 import 하는
// 라우트를 소스에서 찾아 키가 덮는지) · scripts/verify-engine-traces.mjs(빌드 직후 실제 추적
// 파일에서 swisseph 를 쓰는 라우트마다 swisseph.node · 천체력 파일이 있는지 — 없으면 빌드 실패).
export const SWISS_EPHEMERIS_TRACE_FILES = [
  './node_modules/swisseph/build/Release/*.node',
  './public/ephe/**/*',
] as const

export const ENGINE_TRACE_ROUTES = [
  // 캘린더 페이지(본인 · 예시) + /api/calendar/**(다른 달 · 하루 · 공유)
  '/calendar',
  // 인생 흐름(/destiny)
  '/destiny',
  // 통합 리포트(/integrated-report — 라우트 그룹 (main) 은 키에 넣지 않는다)
  '/integrated-report',
  // 신년 리포트 — /2027 미리보기, /year-report/**, /api/year-report/**(유료 구매 · 공유)
  '/2027',
  '/year-report',
  // 점성 API · 궁합 · 상담사 · 타로(교차 모드)
  '/api/astrology',
  '/api/compatibility',
  '/api/counselor',
  '/api/tarot',
  // "오늘의 큰 날" 푸시 크론 — 사람마다 본명 · 월 셀을 만든다
  '/api/cron/keyday-push',
  // 자동 만화 — 작가의 하늘 사실(src/lib/social/toon/writer/brief.ts). 만화를 만드는 두 라우트만
  '/api/cron/social-drafts',
  '/api/admin/social/generate',
  // 엔진 상태 점검(Swiss Ephemeris 가 실제로 로드되는지)
  '/api/health/engine',
] as const

// 자동 만화의 타로 카드 그림(src/lib/social/toon/stage/cards.ts 가 요청 때 읽는다). 만화를 그리는 세 라우트:
// 만드는 둘(그림을 한 번씩 그려 본다)과 그림을 내주는 하나. 빠지면 카드가 간단한 그림으로 나간다.
export const TOON_CARD_TRACE_FILES = ['./public/images/tarot/ink-v1/*.webp'] as const
export const TOON_MAKER_ROUTES: readonly string[] = [
  '/api/cron/social-drafts',
  '/api/admin/social/generate',
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: resolvedDistDir,
  // 이 옵션은 swisseph가 node_modules를 참조할 수 있도록 도와줍니다.
  outputFileTracingRoot: path.join(__dirname),
  // Performance optimizations
  poweredByHeader: false, // Remove X-Powered-By header
  compress: true, // Enable gzip compression
  reactStrictMode: true,

  // 클라이언트 번들에 빌드 때 인라인하는 공개 값(비밀 아님).
  // SOCIAL_IG_HANDLE: 스토리(9:16) 공유 이미지 하단 @핸들 — 비우면 핸들 줄 생략
  // (src/lib/share/storyBrand.ts). 바꾸면 재배포해야 반영된다.
  env: {
    SOCIAL_IG_HANDLE: process.env.SOCIAL_IG_HANDLE ?? '',
  },

  typescript: {
    ignoreBuildErrors: false,
  },
  // Note: ESLint config removed - no longer supported in next.config.ts for Next.js 16+
  // ESLint is enforced separately via CI (see .github/workflows/ci.yml)

  // Native Node.js modules that should not be bundled
  // This is required for Turbopack compatibility with native modules like swisseph
  serverExternalPackages: ['swisseph', '@ffmpeg-installer/ffmpeg'],

  // Swiss Ephemeris(네이티브 애드온 + 천체력 파일)를 엔진을 부르는 모든 서버리스 함수에 싣는다.
  // 키 · 파일 목록과 그 이유는 위 ENGINE_TRACE_ROUTES 주석 참고.
  outputFileTracingIncludes: {
    ...Object.fromEntries(
      ENGINE_TRACE_ROUTES.map((route) => [
        route,
        [
          ...SWISS_EPHEMERIS_TRACE_FILES,
          ...(TOON_MAKER_ROUTES.includes(route) ? TOON_CARD_TRACE_FILES : []),
        ],
      ])
    ),
    '/api/social/toon': [...TOON_CARD_TRACE_FILES],
    // 공유 링크의 미리보기 그림 — 요청 때 잉크 카드 그림(src/lib/share/deckCardArt.ts)과 날의 종류
    // 그림(src/lib/share/kindArt.ts)을 읽는다.
    '/opengraph-image': [
      './public/images/tarot/ink-v1/small/*.webp',
      './public/ink/kinds/v1/*-small.webp',
    ],
  },
  outputFileTracingExcludes: {
    '/app/api/**': [
      './public/images/**/*',
      './artifacts/**/*',
      './qa-dumps/**/*',
      './reports/**/*',
      './tmp/**/*',
      './htmlcov/**/*',
      './playwright-report/**/*',
      './package-lock.json',
      './tmp/tsconfig.tsbuildinfo',
    ],
  },

  // Experimental performance features
  experimental: {
    optimizeCss: false, // Avoid critters/CSS post-processing failures in local and CI environments
    scrollRestoration: true, // Remember scroll position
    optimizePackageImports: [
      'framer-motion',
      'chart.js',
      '@vercel/speed-insights',
      'react-markdown',
      'remark-gfm',
      'zod',
    ], // Tree-shake large packages
  },

  // Turbopack: alias swisseph to a browser stub on the client bundle.
  // serverExternalPackages + the webpack() externals above handle server &
  // legacy-webpack builds, but Turbopack ignores the webpack() function and
  // still statically traces require('swisseph') in ephe.ts into client
  // graphs (FreeReport → lifeReport builder → extraPoints → ephe). The
  // `browser` condition swaps in a Proxy stub for client targets only;
  // server builds keep the real native binding via serverExternalPackages.
  turbopack: {
    resolveAlias: {
      swisseph: {
        browser: './src/lib/astrology/foundation/swisseph.client-stub.ts',
      },
    },
  },

  // Security and cache headers
  async headers() {
    // Security headers for all routes
    // NOTE: CSP is handled exclusively by proxy.ts (nonce-based).
    // Do NOT add CSP headers here to avoid duplication and conflicts.
    const isProd = process.env.NODE_ENV === 'production'

    const securityHeaders = [
      // Prevent MIME type sniffing
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      // Prevent clickjacking attacks
      { key: 'X-Frame-Options', value: 'DENY' },
      // Legacy XSS protection (modern browsers use CSP)
      { key: 'X-XSS-Protection', value: '1; mode=block' },
      // Control referrer information
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      // Restrict browser features
      {
        key: 'Permissions-Policy',
        value:
          'camera=(), microphone=(), geolocation=(), interest-cohort=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), autoplay=(self)',
      },
      // Prevent DNS prefetch attacks
      { key: 'X-DNS-Prefetch-Control', value: 'on' },
      // Disable content type guessing
      { key: 'X-Download-Options', value: 'noopen' },
      // Prevent Adobe Flash and PDF from accessing content
      { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
      // HSTS - enforce HTTPS (production only)
      ...(isProd
        ? [
            {
              key: 'Strict-Transport-Security',
              value: 'max-age=31536000; includeSubDomains; preload',
            },
          ]
        : []),
    ]

    const marketingCacheHeaders = [
      { key: 'Cache-Control', value: 'public, s-maxage=900, stale-while-revalidate=86400' },
    ]

    return [
      {
        // Apply security headers to all routes
        source: '/:path*',
        headers: securityHeaders,
      },
      {
        // Cache anonymous marketing pages at the CDN edge. Not '/': the main screen knows who is looking
        // at it, so no copy of it may be kept for everybody.
        source: '/pricing',
        headers: marketingCacheHeaders,
      },
      {
        source: '/blog',
        headers: marketingCacheHeaders,
      },
      {
        source: '/blog/:slug*',
        headers: marketingCacheHeaders,
      },
      {
        source: '/about',
        headers: marketingCacheHeaders,
      },
      {
        source: '/contact',
        headers: marketingCacheHeaders,
      },
      {
        source: '/faq',
        headers: marketingCacheHeaders,
      },
      {
        source: '/:all*(svg|jpg|jpeg|png|gif|ico|webp|avif)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/:all*(js|css)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/:all*(woff|woff2|ttf|otf)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        // API routes are never cached — except the social card image (/api/social/card), which sets its
        // own Cache-Control: a day on a rendered card (Instagram/Threads fetch the same URL again), no-store
        // on 429/500. A matching rule here overrides the route's header, so the card route is left out
        // (a later, narrower rule could not tell a rendered card from a 429). Every other /api path,
        // /api itself included, keeps no-store. The pictures of the automatic comics (/api/social/toon/…)
        // set their own header in the same way, and so does the card after a free result (/api/next-card): the
        // same answer for everybody, kept for a minute.
        source: '/api/:path((?!social/card/?$|social/toon/|next-card/?$).*)?',
        headers: [{ key: 'Cache-Control', value: 'no-store, max-age=0' }],
      },
    ]
  },

  async redirects() {
    return [
      // The couple counselor's old entry. There was a page here that jumped after a second, and search
      // engines took it for a real one.
      { source: '/compatibility', destination: '/compatibility/counselor', permanent: true },
      // Every tarot card had a second page in the blog with nearly the same text. The card page stays.
      {
        source: '/blog/:card([a-z0-9-]+)-tarot-card-meaning',
        destination: '/tarot/cards/:card',
        permanent: true,
      },
      // The article of the year is gone. The page that works out 2027 from a birth date takes its place.
      { source: '/blog/saju-2026-year-of-red-horse', destination: '/2027', permanent: true },
      // Old names of pages that live on in another form.
      { source: '/saju', destination: '/integrated-report', permanent: true },
      { source: '/astrology', destination: '/integrated-report', permanent: true },
      { source: '/destiny-pal', destination: '/', permanent: true },
      {
        source: '/blog/numerology-life-path-numbers-explained',
        destination: '/blog',
        permanent: true,
      },
      {
        source: '/blog/numerology-:slug',
        destination: '/blog',
        permanent: true,
      },
      // 제품 명칭 통일: 캘린더(운흐름) 라우트의 canonical 을 /calendar 로 확정.
      // 옛 canonical /destinypal (5-tier 뷰)·외부 링크·북마크가 끊기지 않도록
      // edge-level 308(permanent)로 /calendar 에 흡수. (이전엔 반대 방향이었음.)
      {
        source: '/destinypal',
        destination: '/calendar',
        permanent: true,
      },
      {
        source: '/destinypal/:path*',
        destination: '/calendar/:path*',
        permanent: true,
      },
      // 옛 라우트 /destiny-map/* → 현재 /destiny-counselor 로 통합.
      // SEO 자산 + 외부 링크 보호 위해 영구 redirect. 옛 /destiny-counselor 도
      // 다른 path 였다가 (PR #1026) 다시 본래 라우트로 복원 (자동 통과).
      {
        source: '/destiny-map',
        destination: '/destiny-counselor',
        permanent: true,
      },
      {
        source: '/destiny-map/counselor',
        destination: '/destiny-counselor',
        permanent: true,
      },
      {
        source: '/destiny-map/:path*',
        destination: '/destiny-counselor',
        permanent: true,
      },
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.destinypal.com' }],
        destination: 'https://destinypal.com/:path*',
        permanent: true,
      },
    ]
  },

  // 이미지 최적화 설정
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'storage.googleapis.com',
        pathname: '/**',
      },
      {
        // Vercel Blob — 프로필 사진 (스토어별 서브도메인이라 wildcard).
        // 예: <store-id>.public.blob.vercel-storage.com
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
        pathname: '/**',
      },
    ],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 365, // 1 year for optimized images
  },

  webpack: (config: Configuration, { isServer }: { isServer: boolean }) => {
    // swisseph는 서버와 클라이언트 빌드 모두에서 외부 모듈로 처리해야 합니다.
    // 서버: 번들링에서 제외하고 런타임에 Node.js가 require() 하도록 합니다.
    // 클라이언트: 번들링에서 제외하여, 클라이언트 코드에서 실수로 import하는 것을 막습니다.

    // 기존 externals 설정을 안전하게 확장합니다.
    const externals = config.externals || []

    // Client-side: exclude Node.js-only modules from browser bundle
    if (!isServer) {
      const clientExternals = ['swisseph']
      if (Array.isArray(externals)) {
        config.externals = [...externals, ...clientExternals]
      } else {
        config.externals = [externals, ...clientExternals]
      }
    } else {
      // Server-side: only exclude swisseph
      if (Array.isArray(externals)) {
        config.externals = [...externals, 'swisseph']
      } else {
        config.externals = [externals, 'swisseph']
      }
    }

    // Performance optimizations - code splitting and caching
    config.optimization = {
      ...config.optimization,
      moduleIds: 'deterministic', // Better long-term caching
      splitChunks: {
        chunks: 'all',
        minSize: 30 * 1024,
        maxInitialRequests: 18,
        maxAsyncRequests: 30,
        cacheGroups: {
          // Separate large data files
          iching: {
            test: /[\\/]src[\\/]lib[\\/]iChing[\\/]/,
            name: 'iching-lib',
            priority: 10,
            minChunks: 2,
            reuseExistingChunk: true,
          },
          tarot: {
            test: /[\\/]src[\\/]lib[\\/]Tarot[\\/]/,
            name: 'tarot-lib',
            priority: 10,
            minChunks: 2,
            reuseExistingChunk: true,
          },
          saju: {
            test: /[\\/]src[\\/]lib[\\/]Saju[\\/]/,
            name: 'saju-lib',
            priority: 10,
            minChunks: 2,
            reuseExistingChunk: true,
          },
          // Vendor libraries
          react: {
            test: /[\\/]node_modules[\\/](react|react-dom)[\\/]/,
            name: 'react-vendor',
            priority: 20,
            reuseExistingChunk: true,
          },
          vendors: {
            test: /[\\/]node_modules[\\/]/,
            name: 'vendors',
            priority: 5,
            minChunks: 2,
            reuseExistingChunk: true,
          },
          common: {
            name: 'common',
            minChunks: 2,
            priority: 1,
            reuseExistingChunk: true,
          },
        },
      },
    }

    config.ignoreWarnings = [
      ...(config.ignoreWarnings || []),
      { module: /@opentelemetry\/instrumentation/ },
      { message: /Critical dependency: the request of a dependency is an expression/ },
    ]
    return config
  },
}

// Apply wrappers: Bundle Analyzer + Sentry. (PWA 는 withPWA 대신 정적
// public/push-sw.js + ServiceWorkerStabilityGuard 로 처리 — 상단 주석 참조.)
export default withBundleAnalyzer(
  withSentryConfig(nextConfig, {
    org: 'destinypal',
    project: 'javascript-nextjs',
    silent: !process.env.CI,
    widenClientFileUpload: true,
    tunnelRoute: '/monitoring',
    bundleSizeOptimizations: {
      excludeDebugStatements: true,
    },
    webpack: {
      // Updated per Sentry deprecation: use webpack.automaticVercelMonitors
      automaticVercelMonitors: true,
    },
  })
)
