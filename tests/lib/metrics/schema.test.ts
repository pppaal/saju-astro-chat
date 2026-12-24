/**
 * Tests for src/lib/metrics/schema.ts
 * Unified metrics schema definitions and validation
 */
import { describe, it, expect } from 'vitest'
import {
  MetricLabels,
  SLA_THRESHOLDS,
  DashboardTimeRangeSchema,
  DashboardRequestSchema,
  type DashboardSummary,
  type DashboardTimeRange,
} from '@/lib/metrics/schema'

describe('Metrics Schema', () => {
  describe('SLA_THRESHOLDS', () => {
    it('should have p95 latency threshold of 700ms', () => {
      expect(SLA_THRESHOLDS.P95_LATENCY_MS).toBe(700)
    })

    it('should have error rate threshold of 0.5%', () => {
      expect(SLA_THRESHOLDS.ERROR_RATE_PERCENT).toBe(0.5)
    })

    it('should have test coverage target of 60%', () => {
      expect(SLA_THRESHOLDS.TEST_COVERAGE_PERCENT).toBe(60)
    })
  })

  describe('MetricLabels', () => {
    it('should define service categories', () => {
      // 'dream' service 제거됨.
      expect(MetricLabels.service).toContain('destiny-map')
      expect(MetricLabels.service).toContain('tarot')
      expect(MetricLabels.service).toContain('astrology')
    })

    it('should define operation types', () => {
      expect(MetricLabels.operation).toContain('create')
      expect(MetricLabels.operation).toContain('read')
      expect(MetricLabels.operation).toContain('generate')
    })

    it('should define status codes', () => {
      expect(MetricLabels.status).toContain('success')
      expect(MetricLabels.status).toContain('error')
      expect(MetricLabels.status).toContain('timeout')
    })

    it('should define supported locales', () => {
      expect(MetricLabels.locale).toContain('ko')
      expect(MetricLabels.locale).toContain('en')
      expect(MetricLabels.locale).toContain('ja')
    })

    it('should define auth states', () => {
      expect(MetricLabels.auth).toContain('authenticated')
      expect(MetricLabels.auth).toContain('anonymous')
      expect(MetricLabels.auth).toContain('premium')
    })

    it('should define error categories', () => {
      expect(MetricLabels.errorCategory).toContain('validation')
      expect(MetricLabels.errorCategory).toContain('auth')
      expect(MetricLabels.errorCategory).toContain('rate_limit')
    })
  })

  describe('DashboardTimeRangeSchema', () => {
    it('should validate valid time ranges', () => {
      expect(DashboardTimeRangeSchema.safeParse('1h').success).toBe(true)
      expect(DashboardTimeRangeSchema.safeParse('6h').success).toBe(true)
      expect(DashboardTimeRangeSchema.safeParse('24h').success).toBe(true)
      expect(DashboardTimeRangeSchema.safeParse('7d').success).toBe(true)
      expect(DashboardTimeRangeSchema.safeParse('30d').success).toBe(true)
    })

    it('should reject invalid time ranges', () => {
      expect(DashboardTimeRangeSchema.safeParse('2h').success).toBe(false)
      expect(DashboardTimeRangeSchema.safeParse('invalid').success).toBe(false)
      expect(DashboardTimeRangeSchema.safeParse('').success).toBe(false)
    })
  })

  describe('DashboardRequestSchema', () => {
    it('should validate minimal request', () => {
      const result = DashboardRequestSchema.safeParse({})
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.timeRange).toBe('24h') // default
        expect(result.data.includeRaw).toBe(false) // default
      }
    })

    it('should validate request with timeRange', () => {
      const result = DashboardRequestSchema.safeParse({
        timeRange: '7d',
      })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.timeRange).toBe('7d')
      }
    })

    it('should validate request with services filter', () => {
      const result = DashboardRequestSchema.safeParse({
        services: ['tarot', 'saju'],
      })
      expect(result.success).toBe(true)
    })

    it('should validate request with includeRaw', () => {
      const result = DashboardRequestSchema.safeParse({
        includeRaw: true,
      })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.includeRaw).toBe(true)
      }
    })

    it('should validate full request', () => {
      const result = DashboardRequestSchema.safeParse({
        timeRange: '1h',
        services: ['tarot'],
        includeRaw: true,
      })
      expect(result.success).toBe(true)
    })
  })

  describe('Type exports', () => {
    it('should export DashboardTimeRange', () => {
      const ranges: DashboardTimeRange[] = ['1h', '6h', '24h', '7d', '30d']
      expect(ranges).toHaveLength(5)
    })

    it('should have correct DashboardSummary structure', () => {
      const summary: DashboardSummary = {
        timeRange: '24h',
        timestamp: new Date().toISOString(),
        overview: {
          totalRequests: 1000,
          errorRate: 0.5,
          avgLatencyMs: 150,
          p95LatencyMs: 500,
          activeUsers: 50,
        },
        services: {
          tarot: {
            requests: 500,
            errors: 2,
            avgLatencyMs: 100,
            p95LatencyMs: 300,
          },
        },
        topErrors: [{ service: 'tarot', category: 'validation', count: 2 }],
        credits: {
          totalUsed: 100,
          byService: { tarot: 50, saju: 50 },
        },
      }

      expect(summary.timeRange).toBe('24h')
      expect(summary.overview.p95LatencyMs).toBe(500)
    })
  })
})
