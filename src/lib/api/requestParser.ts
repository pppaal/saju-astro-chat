/**
 * API Request Parsing Utilities
 * Provides safe JSON parsing with proper error logging
 */

import { logger } from '@/lib/logger'

/**
 * Safely parse JSON from request body with error logging
 *
 * @param request - Next.js request object
 * @param options - Parsing options
 * @returns Parsed body or fallback value
 *
 * @example
 * ```ts
 * const body = await parseRequestBody<MyType>(request);
 * if (!body) {
 *   return json({ error: 'Invalid JSON' }, 400);
 * }
 * ```
 */
export async function parseRequestBody<T = unknown>(
  request: Request,
  options: {
    /** Fallback value if parsing fails */
    fallback?: T | null
    /** Custom error message context */
    context?: string
    /** Whether to log parse failures (default: true) */
    logErrors?: boolean
  } = {}
): Promise<T | null> {
  const { fallback = null, context = 'API request', logErrors = true } = options

  try {
    const body = await request.json()
    return body as T
  } catch (error) {
    if (logErrors) {
      logger.warn('Failed to parse request JSON', {
        context,
        error: error instanceof Error ? error.message : String(error),
        url: request.url,
        method: request.method,
      })
    }
    return fallback as T | null
  }
}
