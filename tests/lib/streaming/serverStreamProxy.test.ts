/**
 * Server Stream Proxy Tests
 * Comprehensive tests for SSE (Server-Sent Events) stream proxy utilities
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  createSSEEvent,
  createSSEDoneEvent,
  createSSEErrorEvent,
  createFallbackSSEStream,
} from '@/lib/streaming/serverStreamProxy'

// Mock logger
vi.mock('@/lib/logger', () => ({
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}))

describe('Server Stream Proxy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('createSSEEvent', () => {
    it('should create a valid SSE event string', () => {
      const data = { content: 'hello' }
      const event = createSSEEvent(data)

      expect(event).toBe('data: {"content":"hello"}\n\n')
    })

    it('should handle complex objects', () => {
      const data = {
        message: 'test',
        count: 42,
        nested: { value: true },
      }
      const event = createSSEEvent(data)

      expect(event).toContain('data: ')
      expect(event).toContain('"message":"test"')
      expect(event).toContain('"count":42')
      expect(event).toContain('"nested":{"value":true}')
      expect(event.endsWith('\n\n')).toBe(true)
    })

    it('should handle arrays', () => {
      const data = [1, 2, 3]
      const event = createSSEEvent(data)

      expect(event).toBe('data: [1,2,3]\n\n')
    })

    it('should handle strings', () => {
      const data = 'simple string'
      const event = createSSEEvent(data)

      expect(event).toBe('data: "simple string"\n\n')
    })

    it('should handle null', () => {
      const event = createSSEEvent(null)

      expect(event).toBe('data: null\n\n')
    })
  })

  describe('createSSEDoneEvent', () => {
    it('should create a DONE event', () => {
      const event = createSSEDoneEvent()

      expect(event).toBe('data: [DONE]\n\n')
    })
  })

  describe('createSSEErrorEvent', () => {
    it('should create an error event', () => {
      const error = 'Something went wrong'
      const event = createSSEErrorEvent(error)

      expect(event).toBe('data: [ERROR] Something went wrong\n\n')
    })

    it('should handle empty error message', () => {
      const event = createSSEErrorEvent('')

      expect(event).toBe('data: [ERROR] \n\n')
    })
  })

  describe('createFallbackSSEStream', () => {
    it('should create a fallback SSE stream with data and DONE event', async () => {
      const data = { content: 'fallback message' }
      const response = createFallbackSSEStream(data)

      expect(response.headers.get('content-type')).toBe('text/event-stream')

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()
      let result = ''

      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          result += decoder.decode(value, { stream: true })
        }
      }

      expect(result).toContain('data: {"content":"fallback message"}')
      expect(result).toContain('data: [DONE]')
    })

    it('should include additional headers', () => {
      const data = { message: 'test' }
      const response = createFallbackSSEStream(data, {
        'X-Custom': 'value',
      })

      expect(response.headers.get('x-custom')).toBe('value')
    })

    it('should handle stream creation errors', async () => {
      const { logger } = await import('@/lib/logger')

      // Create data that will cause JSON.stringify to throw
      const circularData: any = {}
      circularData.self = circularData

      const response = createFallbackSSEStream(circularData)

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()
      let result = ''

      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          result += decoder.decode(value, { stream: true })
        }
      }

      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining('[FallbackSSE] Error creating stream:'),
        expect.any(Error)
      )
      expect(result).toContain('[ERROR]')
    })

    it('should handle complex data objects', async () => {
      const data = {
        message: 'complex',
        numbers: [1, 2, 3],
        nested: { value: true },
      }
      const response = createFallbackSSEStream(data)

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()
      let result = ''

      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          result += decoder.decode(value, { stream: true })
        }
      }

      expect(result).toContain('"message":"complex"')
      expect(result).toContain('"numbers":[1,2,3]')
      expect(result).toContain('"nested":{"value":true}')
    })
  })
})
