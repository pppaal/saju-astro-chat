/**
 * Unified Metrics Module
 *
 * Re-exports core metrics functionality with unified schema support.
 */

// Core metrics functions from original implementation
export {
  recordCounter,
  recordTiming,
  recordGauge,
  getMetricsSnapshot,
  resetMetrics,
  toPrometheus,
  toOtlp,
} from '../metrics'

// Unified schema and types
export * from './schema'

// Helper functions for standardized metric recording
import { recordCounter, recordTiming } from '../metrics'
import { MetricLabels } from './schema'

/**
 * Record API request with standardized labels
 */
export function recordApiRequest(
  service: (typeof MetricLabels.service)[number],
  operation: (typeof MetricLabels.operation)[number],
  status: (typeof MetricLabels.status)[number],
  durationMs?: number
) {
  recordCounter('api.request.total', 1, { service, operation, status })

  if (durationMs !== undefined) {
    recordTiming('api.request.duration', durationMs, { service, operation })
  }

  if (status === 'error' || status === 'validation_error' || status === 'timeout') {
    recordCounter('api.error.total', 1, { service, error_category: status, status_code: '500' })
  }
}

/**
 * Record external API call (OpenAI, etc.)
 */
export function recordExternalCall(
  provider: 'openai' | 'anthropic' | 'stripe' | 'sentry',
  model: string,
  status: 'success' | 'error',
  durationMs: number,
  tokens?: { input?: number; output?: number }
) {
  recordCounter(`external.${provider}.request`, 1, { model, status })
  recordTiming(`external.${provider}.duration`, durationMs, { model })

  if (tokens) {
    if (tokens.input) {
      recordCounter(`external.${provider}.tokens`, tokens.input, { model, type: 'input' })
    }
    if (tokens.output) {
      recordCounter(`external.${provider}.tokens`, tokens.output, { model, type: 'output' })
    }
  }
}
