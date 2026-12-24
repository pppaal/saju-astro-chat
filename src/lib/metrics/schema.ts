/**
 * Unified Metrics Schema
 *
 * Standardized metric names, labels, and types for consistent
 * monitoring across the application.
 */

import { z } from 'zod'

// ============================================================
// Standard Label Values
// ============================================================

export const MetricLabels = {
  // Service categories
  service: [
    'destiny-map',
    'tarot',
    'astrology',
    'compatibility',
    'iching',
    'calendar',
    'counselor',
  ] as const,

  // Operation types
  operation: ['create', 'read', 'update', 'delete', 'generate', 'interpret', 'analyze'] as const,

  // Status codes
  status: ['success', 'error', 'timeout', 'rate_limited', 'validation_error'] as const,

  // Locales
  locale: ['ko', 'en', 'ja', 'zh', 'vi', 'th', 'id', 'de', 'fr', 'es'] as const,

  // Auth states
  auth: ['authenticated', 'anonymous', 'premium'] as const,

  // Error categories
  errorCategory: ['validation', 'auth', 'rate_limit', 'internal', 'external', 'timeout'] as const,
} as const

// ============================================================
// SLA Thresholds (Acceptance Criteria)
// ============================================================

export const SLA_THRESHOLDS = {
  /** p95 API response time must be under 700ms */
  P95_LATENCY_MS: 700,
  /** Error rate must be under 0.5% */
  ERROR_RATE_PERCENT: 0.5,
  /** Test coverage target */
  TEST_COVERAGE_PERCENT: 60,
} as const

// ============================================================
// Dashboard Data Schema
// ============================================================

export const DashboardTimeRangeSchema = z.enum(['1h', '6h', '24h', '7d', '30d'])
export type DashboardTimeRange = z.infer<typeof DashboardTimeRangeSchema>

export const DashboardRequestSchema = z.object({
  timeRange: DashboardTimeRangeSchema.default('24h'),
  services: z.array(z.string()).optional(),
  includeRaw: z.boolean().default(false),
})

export interface DashboardSummary {
  timeRange: DashboardTimeRange
  timestamp: string
  overview: {
    totalRequests: number
    errorRate: number
    avgLatencyMs: number
    p95LatencyMs: number
    activeUsers: number
    /** 모든 API 라우트의 오류 응답 수(errorHandler 의 'api.error' 카운터). */
    totalErrors?: number
  }
  /**
   * 집계 범위 안내 — 이 요약은 서버 인스턴스별 메모리 카운터라 범위가 좁다.
   * 숫자를 읽는 쪽이 오해하지 않도록 무엇을 세는지 같이 내려준다.
   */
  coverage?: {
    requests: string
    errors: string
    timeRange: string
    credits: string
  }
  services: Record<
    string,
    {
      requests: number
      errors: number
      avgLatencyMs: number
      p95LatencyMs?: number
    }
  >
  topErrors: Array<{
    service: string
    category: string
    count: number
  }>
  credits: {
    totalUsed: number
    byService: Record<string, number>
  }
}
