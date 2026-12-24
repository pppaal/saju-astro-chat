/**
 * Server-Side SSE Stream Proxy Utilities
 * Reusable functions for proxying backend SSE streams to frontend
 */

import { logger } from '@/lib/logger'

/**
 * Create a simple SSE event string
 * @example createSSEEvent({ content: "hello" }) // "data: {\"content\":\"hello\"}\n\n"
 */
export function createSSEEvent(data: unknown): string {
  return `data: ${JSON.stringify(data)}\n\n`
}

/**
 * Create a done event for SSE streams
 */
export function createSSEDoneEvent(): string {
  return 'data: [DONE]\n\n'
}

/**
 * Create an error event for SSE streams
 */
export function createSSEErrorEvent(error: string): string {
  return `data: [ERROR] ${error}\n\n`
}

/**
 * Create a fallback SSE stream with a single message
 * Useful when backend is unavailable
 *
 * @example
 * return createFallbackSSEStream({
 *   content: "Sorry, service is temporarily unavailable",
 *   done: true
 * });
 */
export function createFallbackSSEStream(
  data: Record<string, unknown>,
  additionalHeaders?: HeadersInit
): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    start(controller) {
      try {
        const event = createSSEEvent(data)
        controller.enqueue(encoder.encode(event))
        controller.enqueue(encoder.encode(createSSEDoneEvent()))
      } catch (error) {
        logger.error('[FallbackSSE] Error creating stream:', error)
        const errorEvent = createSSEErrorEvent(
          error instanceof Error ? error.message : 'Unknown error'
        )
        controller.enqueue(encoder.encode(errorEvent))
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      ...additionalHeaders,
    },
  })
}
