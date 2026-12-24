/**
 * Web Vitals Reporter
 *
 * Reports Core Web Vitals to analytics
 * - LCP (Largest Contentful Paint)
 * - FID (First Input Delay)
 * - CLS (Cumulative Layout Shift)
 * - FCP (First Contentful Paint)
 * - TTFB (Time to First Byte)
 * - INP (Interaction to Next Paint)
 */

import { logger } from '@/lib/logger'

/** The subset of web-vitals' `Metric` that reportWebVitals reads. */
interface Metric {
  name: string
  value: number
  rating: 'good' | 'needs-improvement' | 'poor'
  id: string
  navigationType: string
}

// Thresholds for Core Web Vitals (Google's recommended values)
const VITALS_THRESHOLDS = {
  LCP: { good: 2500, poor: 4000 },
  FID: { good: 100, poor: 300 },
  CLS: { good: 0.1, poor: 0.25 },
  FCP: { good: 1800, poor: 3000 },
  TTFB: { good: 800, poor: 1800 },
  INP: { good: 200, poor: 500 },
} as const

type VitalName = keyof typeof VITALS_THRESHOLDS

/**
 * Get rating for a metric value
 */
function getRating(name: VitalName, value: number): 'good' | 'needs-improvement' | 'poor' {
  const threshold = VITALS_THRESHOLDS[name]
  if (value <= threshold.good) {
    return 'good'
  }
  if (value <= threshold.poor) {
    return 'needs-improvement'
  }
  return 'poor'
}

/**
 * Report Web Vital to analytics
 */
export function reportWebVitals(metric: Metric) {
  const { name, value, rating, id, navigationType } = metric

  // Log to console in development
  if (process.env.NODE_ENV === 'development') {
    const vitalRating = name in VITALS_THRESHOLDS ? getRating(name as VitalName, value) : rating

    logger.debug(`[Web Vitals] ${name}:`, {
      value: Math.round(value),
      rating: vitalRating,
      id,
      navigationType,
    })
  }

  // Send to analytics in production
  if (process.env.NODE_ENV === 'production') {
    try {
      // Send to Google Analytics
      if (typeof window !== 'undefined' && 'gtag' in window) {
        window.gtag!('event', name, {
          event_category: 'Web Vitals',
          event_label: id,
          value: Math.round(value),
          metric_rating: rating,
          navigation_type: navigationType,
          non_interaction: true,
        })
      }

      // Send to Vercel Analytics
      if (typeof window !== 'undefined' && 'va' in window) {
        window.va!('track', 'Web Vitals', {
          metric: name,
          value: Math.round(value),
          rating,
          id,
        })
      }

      // Log warnings for poor vitals
      if (rating === 'poor') {
        logger.warn(`Poor Web Vital: ${name}`, {
          value: Math.round(value),
          id,
          navigationType,
        })
      }
    } catch (error) {
      logger.error('Failed to report web vitals', error)
    }
  }
}

// Export for use in _app.tsx
