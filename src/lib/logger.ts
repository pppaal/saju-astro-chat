/**
 * Unified logger entry point
 * Re-exports the structured logger from ./logger/index
 * All imports of '@/lib/logger' use the production-grade logger
 * with environment-aware formatting and Sentry integration.
 */

// Re-export the structured logger and domain loggers
export { logger, tarotLogger } from './logger/index'

export type { LogLevel, LogContext } from './logger/index'
