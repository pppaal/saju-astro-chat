/**
 * HTTP Constants
 * Centralized HTTP status codes, timeouts, and cache headers
 */

/**
 * HTTP Status Codes
 * Standard HTTP response status codes used across API routes
 */
export const HTTP_STATUS = {
  /** Request succeeded */
  OK: 200,
  /** No content - successful with empty body */
  NO_CONTENT: 204,
  /** Bad request - client error */
  BAD_REQUEST: 400,
  /** Unauthorized - authentication required */
  UNAUTHORIZED: 401,
  /** Payment required - insufficient credits */
  PAYMENT_REQUIRED: 402,
  /** Forbidden - authenticated but no permission */
  FORBIDDEN: 403,
  /** Resource not found */
  NOT_FOUND: 404,
  /** Unprocessable entity - validation failed */
  UNPROCESSABLE_ENTITY: 422,
  /** Conflict - resource already exists */
  CONFLICT: 409,
  /** Payload too large */
  PAYLOAD_TOO_LARGE: 413,
  /** Too many requests - rate limited */
  RATE_LIMITED: 429,
  /** Internal server error */
  SERVER_ERROR: 500,
  /** Service unavailable */
  SERVICE_UNAVAILABLE: 503,
} as const
