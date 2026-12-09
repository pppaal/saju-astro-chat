/**
 * Admin Metrics Dashboard API
 *
 * GET /api/admin/metrics - Get metrics dashboard data
 * GET /api/admin/metrics?format=prometheus - Get Prometheus format
 * GET /api/admin/metrics?format=otlp - Get OTLP JSON format
 */

import { NextRequest, NextResponse } from 'next/server'
import {
  withApiMiddleware,
  createAdminGuard,
  apiError,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import {
  getMetricsSnapshot,
  toPrometheus,
  toOtlp,
  DashboardRequestSchema,
  type DashboardSummary,
  type DashboardTimeRange,
} from '@/lib/metrics/index'
import { logger } from '@/lib/logger'

export const GET = withApiMiddleware(
  async (req: NextRequest, _context: ApiContext) => {
    try {
      const { searchParams } = new URL(req.url)
      const format = searchParams.get('format') || 'json'
      const timeRange = (searchParams.get('timeRange') || '24h') as DashboardTimeRange

      const validationResult = DashboardRequestSchema.safeParse({
        timeRange,
        includeRaw: searchParams.get('includeRaw') === 'true',
      })

      if (!validationResult.success) {
        return apiError(ErrorCodes.VALIDATION_ERROR, 'Invalid parameters')
      }

      // Return raw formats (these need NextResponse directly for custom content types)
      if (format === 'prometheus') {
        const prometheusData = toPrometheus()
        return new NextResponse(prometheusData, {
          status: 200,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        }) as unknown as ReturnType<typeof apiError>
      }

      if (format === 'otlp') {
        const otlpData = toOtlp()
        return NextResponse.json(otlpData) as unknown as ReturnType<typeof apiError>
      }

      const snapshot = getMetricsSnapshot()
      const summary = generateDashboardSummary(snapshot, timeRange)

      const response: {
        success: boolean
        data: DashboardSummary
        raw?: ReturnType<typeof getMetricsSnapshot>
      } = {
        success: true,
        data: summary,
      }

      if (validationResult.data.includeRaw) {
        response.raw = snapshot
      }

      return NextResponse.json(response) as unknown as ReturnType<typeof apiError>
    } catch (err) {
      logger.error('[Metrics API Error]', err)
      return apiError(ErrorCodes.INTERNAL_ERROR, 'Internal server error')
    }
  },
  createAdminGuard({
    route: '/api/admin/metrics',
    limit: 30,
    windowSeconds: 60,
  })
)

// 실제로 기록되는 카운터 이름만 집계한다. 예전 목록의 http.request.total,
// destiny.report.total, tarot.reading.total, astrology.chart.total,
// credits.usage.total 은 어떤 코드도 기록하지 않아 항상 0 이었다.
//   - api.request.total / api.error.total : recordApiRequest (현재 타로 라우트만 호출)
//   - api.error                           : errorHandler — 모든 API 라우트의 오류 응답
//     (labels: route, code, status). 예전엔 이걸 빼먹어 Prometheus 출력엔 500 이
//     보이는데 JSON 요약은 topErrors [] 였다.
const REQUEST_METRICS = ['api.request.total']

const ERROR_METRICS = ['api.error.total']

const ROUTE_ERROR_METRIC = 'api.error'

const CREDIT_METRICS = ['credits.usage.total']

const COVERAGE: NonNullable<DashboardSummary['coverage']> = {
  requests: '요청 수는 recordApiRequest 를 호출하는 라우트(현재 타로)만 셉니다.',
  errors:
    'totalErrors·topErrors 는 모든 API 라우트의 오류 응답(api.error)입니다. errorRate 는 타로 요청 대비 타로 오류입니다.',
  timeRange:
    'timeRange 는 적용되지 않습니다 — 이 서버 인스턴스가 시작된 뒤 메모리에 쌓인 값입니다(인스턴스마다 다름).',
  credits: '크레딧 사용량 카운터는 기록되지 않습니다. 매출·크레딧 화면이나 상세 지표를 보세요.',
}

function matchesMetricName(name: string, allowed: string[]): boolean {
  return allowed.includes(name)
}

function generateDashboardSummary(
  snapshot: ReturnType<typeof getMetricsSnapshot>,
  timeRange: DashboardTimeRange
): DashboardSummary {
  const { counters, timings, gauges } = snapshot

  let totalRequests = 0
  let totalErrors = 0
  let routeErrors = 0
  let totalLatencySum = 0
  let totalLatencyCount = 0

  const serviceMetrics: Record<
    string,
    {
      requests: number
      errors: number
      latencySum: number
      latencyCount: number
      p95Samples: number[]
    }
  > = {}
  const allLatencySamples: number[] = []
  const errorCounts: Record<string, number> = {}
  const creditsByService: Record<string, number> = {}

  for (const counter of counters) {
    const name = counter.name
    const labels = counter.labels || {}
    const service = String(labels.service || labels.theme || 'unknown')

    if (matchesMetricName(name, REQUEST_METRICS)) {
      totalRequests += counter.value

      if (!serviceMetrics[service]) {
        serviceMetrics[service] = {
          requests: 0,
          errors: 0,
          latencySum: 0,
          latencyCount: 0,
          p95Samples: [],
        }
      }
      serviceMetrics[service].requests += counter.value
    }

    if (matchesMetricName(name, ERROR_METRICS)) {
      totalErrors += counter.value

      if (serviceMetrics[service]) {
        serviceMetrics[service].errors += counter.value
      } else {
        serviceMetrics[service] = {
          requests: 0,
          errors: counter.value,
          latencySum: 0,
          latencyCount: 0,
          p95Samples: [],
        }
      }

      const errorKey = `${service}:${labels.error_category || 'unknown'}`
      errorCounts[errorKey] = (errorCounts[errorKey] || 0) + counter.value
    }

    if (name === ROUTE_ERROR_METRIC) {
      routeErrors += counter.value
      const route = String(labels.route || 'unknown')
      const errorKey = `${route}:${labels.code || labels.status || 'unknown'}`
      errorCounts[errorKey] = (errorCounts[errorKey] || 0) + counter.value
    }

    if (matchesMetricName(name, CREDIT_METRICS)) {
      creditsByService[service] = (creditsByService[service] || 0) + counter.value
    }
  }

  for (const timing of timings) {
    const labels = timing.labels || {}
    const service = String(labels.service || labels.theme || 'unknown')

    totalLatencySum += timing.sum
    totalLatencyCount += timing.count

    if (timing.p95 !== undefined) {
      allLatencySamples.push(timing.p95)
    }

    if (serviceMetrics[service]) {
      serviceMetrics[service].latencySum += timing.sum
      serviceMetrics[service].latencyCount += timing.count
      if (timing.p95 !== undefined) {
        serviceMetrics[service].p95Samples.push(timing.p95)
      }
    }
  }

  const overallP95 = allLatencySamples.length > 0 ? Math.max(...allLatencySamples) : 0

  let activeUsers = 0
  for (const gauge of gauges) {
    if (gauge.name.includes('session') || gauge.name.includes('active')) {
      activeUsers += gauge.value
    }
  }

  const services: DashboardSummary['services'] = {}
  for (const [service, metrics] of Object.entries(serviceMetrics)) {
    if (service === 'unknown') {
      continue
    }
    services[service] = {
      requests: metrics.requests,
      errors: metrics.errors,
      avgLatencyMs:
        metrics.latencyCount > 0 ? Math.round(metrics.latencySum / metrics.latencyCount) : 0,
      p95LatencyMs: metrics.p95Samples.length > 0 ? Math.max(...metrics.p95Samples) : undefined,
    }
  }

  const topErrors: DashboardSummary['topErrors'] = Object.entries(errorCounts)
    .map(([key, count]) => {
      // 라우트 경로에 ':' 가 없으므로 마지막 ':' 로 나눈다.
      const at = key.lastIndexOf(':')
      return { service: key.slice(0, at), category: key.slice(at + 1), count }
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)

  return {
    timeRange,
    timestamp: new Date().toISOString(),
    overview: {
      totalRequests,
      errorRate: totalRequests > 0 ? Number(((totalErrors / totalRequests) * 100).toFixed(2)) : 0,
      avgLatencyMs: totalLatencyCount > 0 ? Math.round(totalLatencySum / totalLatencyCount) : 0,
      p95LatencyMs: overallP95,
      activeUsers,
      totalErrors: routeErrors,
    },
    coverage: COVERAGE,
    services,
    topErrors,
    credits: {
      totalUsed: Object.values(creditsByService).reduce((sum, v) => sum + v, 0),
      byService: creditsByService,
    },
  }
}
