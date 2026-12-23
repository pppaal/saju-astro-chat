'use client'

import Script from 'next/script'
import { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { useConsent } from '@/contexts/ConsentContext'
import { ONE_TABLE, countedPath } from '@/lib/analytics/countedPath'
import { ANALYTICS_REDACTED_PARAMS, redactedPagePath } from '@/lib/analytics/redactPageUrl'
import { isAdminPath } from './isAdminPath'

type WindowWithGtag = Window & {
  gtag?: (...args: unknown[]) => void
}

const getGtag = () => {
  if (typeof window === 'undefined') {
    return undefined
  }
  return (window as WindowWithGtag).gtag
}

const GA_ID_RE = /^[A-Z0-9-]+$/i

export function GoogleAnalytics({ gaId, nonce }: { gaId: string; nonce?: string }) {
  const pathname = countedPath(usePathname())
  const searchParams = useSearchParams()
  const { status } = useConsent()
  const consentGranted = status === 'granted'
  const isGaIdValid = !gaId || GA_ID_RE.test(gaId)
  // 어드민(내부 도구)은 외부 분석으로 보내지 않는다.
  const onAdmin = isAdminPath(pathname)

  useEffect(() => {
    if (!gaId || !consentGranted || !isGaIdValid || onAdmin) {
      return
    }

    // 쿼리의 개인 정보(출생 정보·?persons=·질문 텍스트)는 빼고 보낸다 — redactPageUrl.
    // page_location 도 같이 덮어쓴다: GA4 는 기본으로 전체 URL(document.location)을 싣는다.
    const url = redactedPagePath(pathname, searchParams)

    // Send pageview with custom URL
    const gtag = getGtag()
    if (gtag) {
      const home = `${window.location.origin}/`
      gtag('config', gaId, {
        page_path: url,
        page_location: `${window.location.origin}${url}`,
        // The page before, when it was ours, can have a birth date or a family's animals in its address.
        page_referrer: document.referrer.startsWith(home) ? home : document.referrer,
      })
    }
  }, [pathname, searchParams, gaId, consentGranted, isGaIdValid, onAdmin])

  // Keep Google Consent Mode in sync with banner choice
  useEffect(() => {
    if (!isGaIdValid) {
      return
    }
    const gtag = getGtag()
    if (!gtag) {
      return
    }

    const consentState = consentGranted ? 'granted' : 'denied'
    gtag('consent', 'update', {
      ad_storage: consentState,
      analytics_storage: consentState,
      ad_user_data: consentState,
      ad_personalization: consentState,
    })
  }, [consentGranted, status, isGaIdValid])

  if (!gaId || !consentGranted || !isGaIdValid || onAdmin) {
    return null
  }

  return (
    <>
      <Script
        strategy="afterInteractive"
        src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
        nonce={nonce}
      />
      <Script
        id="google-analytics"
        strategy="afterInteractive"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: `
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('consent', 'update', {
              ad_storage: 'granted',
              analytics_storage: 'granted',
              ad_user_data: 'granted',
              ad_personalization: 'granted',
            });
            gtag('js', new Date());

            var dpUrl = new URL(window.location.href);
            dpUrl.pathname = dpUrl.pathname.replace(${ONE_TABLE}, '$1');
            ${JSON.stringify(ANALYTICS_REDACTED_PARAMS)}.forEach(function (k) {
              dpUrl.searchParams.delete(k);
            });
            gtag('config', '${gaId}', {
              page_path: dpUrl.pathname + dpUrl.search,
              page_location: dpUrl.origin + dpUrl.pathname + dpUrl.search,
              page_referrer: document.referrer.startsWith(dpUrl.origin + '/')
                ? dpUrl.origin + '/'
                : document.referrer,
            });
          `,
        }}
      />
    </>
  )
}

// Helper function to track custom events
const trackEvent = (eventName: string, params?: Record<string, unknown>) => {
  const gtag = getGtag()
  if (gtag) {
    gtag('event', eventName, params)
  }
}

// Pre-defined event trackers
export const analytics = {
  // User interactions
  login: () => trackEvent('login'),
  signup: () => trackEvent('sign_up'),
  logout: () => trackEvent('logout'),

  // Content engagement
  likePost: (postId: string) => trackEvent('like_post', { post_id: postId }),
  unlikePost: (postId: string) => trackEvent('unlike_post', { post_id: postId }),
  commentPost: (postId: string) => trackEvent('comment', { post_id: postId }),
  sharePost: (postId: string) => trackEvent('share', { post_id: postId }),
  bookmarkPost: (postId: string) => trackEvent('bookmark', { post_id: postId }),

  // Reading/Fortune features
  generateDestinyMap: () => trackEvent('generate_destiny_map'),
  matrixView: (source: string = 'unknown') => trackEvent('matrix_view', { source }),
  matrixGenerate: (source: string = 'unknown') => trackEvent('matrix_generate', { source }),
  matrixPdfDownload: () => trackEvent('matrix_pdf_download'),
  viewAstrology: () => trackEvent('view_astrology'),
  drawTarot: (category: string) => trackEvent('draw_tarot', { category }),
  checkSaju: () => trackEvent('check_saju'),

  // Search and discovery
  search: (query: string) => trackEvent('search', { search_term: query }),
  filterCategory: (category: string) => trackEvent('filter_category', { category }),

  // Conversion funnel
  viewPricing: () => trackEvent('view_pricing'),
  startTrial: () => trackEvent('begin_checkout'),

  // Free → Premium conversion funnel
  freeResultView: (source: string = 'destiny-map') => trackEvent('free_result_view', { source }),
  premiumCtaClick: (
    location: string,
    target: 'comprehensive' | 'themed' | 'pricing' | 'monthly' | 'yearly'
  ) => trackEvent('premium_cta_click', { location, target }),
  premiumThemeSelect: (theme: string, period?: string) =>
    trackEvent('premium_theme_select', { theme, period: period || 'none' }),
  premiumReportStart: (type: 'comprehensive' | 'themed' | 'monthly' | 'yearly', theme?: string) =>
    trackEvent('premium_report_start', { type, theme: theme || 'none' }),

  // Purchase events (for GA4 conversion tracking)
  purchase: (params: { transaction_id: string; value: number; currency: string; plan: string }) =>
    trackEvent('purchase', {
      transaction_id: params.transaction_id,
      value: params.value,
      currency: params.currency,
      items: [{ item_name: params.plan, price: params.value }],
    }),

  subscribe: (plan: string, value: number, currency: string = 'KRW') =>
    trackEvent('subscribe', { plan, value, currency }),

  cancelSubscription: (plan: string) => trackEvent('cancel_subscription', { plan }),

  // Key conversion points
  completeReading: (service: string) => trackEvent('complete_reading', { service }),

  signupComplete: () => trackEvent('sign_up_complete'),
}
