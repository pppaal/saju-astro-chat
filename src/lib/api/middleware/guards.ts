/**
 * API Guard Presets
 * Pre-configured middleware options for common API patterns
 */

import type { CreditType } from '@/lib/credits'
import { RATE_LIMIT_PRESETS } from '@/lib/constants/api-limits'
import type { MiddlewareOptions } from './types'

// ============ Generic Guards ============

/**
 * Preset for public streaming APIs (e.g., tarot, iching, dream)
 * - Requires public token
 * - Rate limited (default: 30/60s)
 * - Optional credit consumption
 */
export function createPublicStreamGuard(options: {
  route: string
  limit?: number
  windowSeconds?: number
  requireCredits?: boolean
  creditType?: CreditType
  creditAmount?: number
  /** Deny on Redis outage instead of fail-open — set on LLM/Claude routes. */
  failClosed?: boolean
}): MiddlewareOptions {
  return {
    route: options.route,
    requireToken: true,
    rateLimit: {
      limit: options.limit || RATE_LIMIT_PRESETS.DATA_READ.limit,
      windowSeconds: options.windowSeconds || RATE_LIMIT_PRESETS.DATA_READ.windowSeconds,
      failClosed: options.failClosed,
    },
    credits: options.requireCredits
      ? {
          type: options.creditType || 'reading',
          amount: options.creditAmount || 1,
        }
      : undefined,
  }
}

/**
 * Preset for authenticated APIs (e.g., saju chat, compatibility)
 * - Requires session authentication
 * - Rate limited (default: 60/60s)
 * - Optional credit consumption
 */
export function createAuthenticatedGuard(options: {
  route: string
  limit?: number
  windowSeconds?: number
  requireCredits?: boolean
  creditType?: CreditType
  creditAmount?: number
  /** Deny on Redis outage instead of fail-open — set on LLM/Claude routes. */
  failClosed?: boolean
}): MiddlewareOptions {
  return {
    route: options.route,
    requireAuth: true,
    rateLimit: {
      limit: options.limit || 60,
      windowSeconds: options.windowSeconds || 60,
      failClosed: options.failClosed,
    },
    credits: options.requireCredits
      ? {
          type: options.creditType || 'reading',
          amount: options.creditAmount || 1,
        }
      : undefined,
  }
}

/**
 * Preset for admin-only APIs (e.g., /api/admin/*)
 * - Requires an authenticated session AND admin privileges (isAdminUser)
 * - The middleware returns 401/403 before the handler runs, so routes don't
 *   repeat the auth+admin check inline
 * - Rate limited (default: 30/60s — admin dashboards are low-volume)
 */
export function createAdminGuard(options: {
  route: string
  limit?: number
  windowSeconds?: number
}): MiddlewareOptions {
  return {
    route: options.route,
    requireAuth: true,
    requireAdmin: true,
    rateLimit: {
      limit: options.limit ?? 30,
      windowSeconds: options.windowSeconds ?? 60,
    },
  }
}

/**
 * Preset for simple rate-limited APIs
 * - No auth required
 * - Rate limited only
 * - Optional body cap (maxBodyBytes) — public beacons set it so an anonymous
 *   caller can't make the route buffer an arbitrarily large body (413 first).
 */
export function createSimpleGuard(options: {
  route: string
  limit?: number
  windowSeconds?: number
  maxBodyBytes?: number
}): MiddlewareOptions {
  return {
    route: options.route,
    ...(options.maxBodyBytes != null ? { maxBodyBytes: options.maxBodyBytes } : {}),
    rateLimit: {
      limit: options.limit || RATE_LIMIT_PRESETS.UTILITY.limit,
      windowSeconds: options.windowSeconds || RATE_LIMIT_PRESETS.UTILITY.windowSeconds,
    },
  }
}

// ============ Domain-Specific Guards ============

/**
 * Preset for Saju (사주) calculation APIs
 * - Requires public token
 * - Rate limited based on SAJU_CALCULATION preset
 * - No credit consumption (initial analysis is free)
 */
export function createSajuGuard(options?: {
  route?: string
  limit?: number
  windowSeconds?: number
}): MiddlewareOptions {
  return {
    route: options?.route || 'saju',
    requireToken: true,
    // 본문 1MB 캡 — 생년/차트 JSON 은 수십 KB 라 여유가 크고, 거대 본문이
    // req.json() 으로 버퍼링되기 전에 413 으로 막는다(메모리 DoS 방지).
    maxBodyBytes: 1024 * 1024,
    rateLimit: {
      limit: options?.limit || RATE_LIMIT_PRESETS.SAJU_CALCULATION.limit,
      windowSeconds: options?.windowSeconds || RATE_LIMIT_PRESETS.SAJU_CALCULATION.windowSeconds,
    },
  }
}

/**
 * Preset for Astrology calculation APIs
 * - Requires public token
 * - Rate limited based on ASTROLOGY_CALCULATION preset
 * - No credit consumption
 */
export function createAstrologyGuard(options?: {
  route?: string
  limit?: number
  windowSeconds?: number
}): MiddlewareOptions {
  return {
    route: options?.route || 'astrology',
    requireToken: true,
    // 본문 1MB 캡 — 차트 JSON 은 작아 여유가 크고, 거대 본문 버퍼링 전 413.
    maxBodyBytes: 1024 * 1024,
    rateLimit: {
      limit: options?.limit || RATE_LIMIT_PRESETS.ASTROLOGY_CALCULATION.limit,
      windowSeconds:
        options?.windowSeconds || RATE_LIMIT_PRESETS.ASTROLOGY_CALCULATION.windowSeconds,
    },
  }
}

/**
 * Preset for Tarot reading APIs
 * - Requires public token
 * - Rate limited based on TAROT_READING preset
 * - Optional credit consumption
 */
export function createTarotGuard(options?: {
  route?: string
  limit?: number
  windowSeconds?: number
  requireCredits?: boolean
  creditAmount?: number
}): MiddlewareOptions {
  return {
    route: options?.route || 'tarot',
    requireToken: true,
    rateLimit: {
      limit: options?.limit || RATE_LIMIT_PRESETS.TAROT_READING.limit,
      windowSeconds: options?.windowSeconds || RATE_LIMIT_PRESETS.TAROT_READING.windowSeconds,
    },
    credits: options?.requireCredits
      ? {
          type: 'reading',
          amount: options?.creditAmount || 1,
        }
      : undefined,
  }
}
