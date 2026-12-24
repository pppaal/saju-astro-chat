import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { parseRequestBody } from '@/lib/api/requestParser'
import { logger } from '@/lib/logger'

// Mock logger
vi.mock('@/lib/logger', () => ({
  logger: {
    warn: vi.fn(),
    debug: vi.fn(),
  },
}))

describe('requestParser Module', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('parseRequestBody', () => {
    describe('Happy Path - Valid JSON', () => {
      it('should parse valid JSON body', async () => {
        const mockBody = { userId: '123', name: 'John' }
        const request = new Request('http://test.com', {
          method: 'POST',
          body: JSON.stringify(mockBody),
        })

        const result = await parseRequestBody(request)

        expect(result).toEqual(mockBody)
        expect(logger.warn).not.toHaveBeenCalled()
      })

      it('should parse empty object', async () => {
        const mockBody = {}
        const request = new Request('http://test.com', {
          method: 'POST',
          body: JSON.stringify(mockBody),
        })

        const result = await parseRequestBody(request)

        expect(result).toEqual({})
        expect(logger.warn).not.toHaveBeenCalled()
      })

      it('should parse array body', async () => {
        const mockBody = [1, 2, 3]
        const request = new Request('http://test.com', {
          method: 'POST',
          body: JSON.stringify(mockBody),
        })

        const result = await parseRequestBody(request)

        expect(result).toEqual([1, 2, 3])
      })

      it('should parse primitive values', async () => {
        const request = new Request('http://test.com', {
          method: 'POST',
          body: JSON.stringify(42),
        })

        const result = await parseRequestBody(request)

        expect(result).toBe(42)
      })

      it('should parse null value', async () => {
        const request = new Request('http://test.com', {
          method: 'POST',
          body: JSON.stringify(null),
        })

        const result = await parseRequestBody(request)

        expect(result).toBeNull()
      })

      it('should parse boolean values', async () => {
        const request = new Request('http://test.com', {
          method: 'POST',
          body: JSON.stringify(true),
        })

        const result = await parseRequestBody(request)

        expect(result).toBe(true)
      })

      it('should parse string values', async () => {
        const request = new Request('http://test.com', {
          method: 'POST',
          body: JSON.stringify('hello'),
        })

        const result = await parseRequestBody(request)

        expect(result).toBe('hello')
      })
    })

    describe('Error Handling - Invalid JSON', () => {
      it('should return null for invalid JSON', async () => {
        const request = new Request('http://test.com', {
          method: 'POST',
          body: 'invalid json{',
        })

        const result = await parseRequestBody(request)

        expect(result).toBeNull()
        expect(logger.warn).toHaveBeenCalledWith(
          'Failed to parse request JSON',
          expect.objectContaining({
            context: 'API request',
            error: expect.any(String),
            url: 'http://test.com/',
            method: 'POST',
          })
        )
      })

      it('should return null for empty body', async () => {
        const request = new Request('http://test.com', {
          method: 'POST',
        })

        const result = await parseRequestBody(request)

        expect(result).toBeNull()
        expect(logger.warn).toHaveBeenCalled()
      })

      it('should return custom fallback value on parse error', async () => {
        const request = new Request('http://test.com', {
          method: 'POST',
          body: 'invalid',
        })

        const fallback = { default: true }
        const result = await parseRequestBody(request, { fallback })

        expect(result).toEqual(fallback)
        expect(logger.warn).toHaveBeenCalled()
      })

      it('should use custom context in error log', async () => {
        const request = new Request('http://test.com', {
          method: 'POST',
          body: 'invalid',
        })

        await parseRequestBody(request, { context: 'Custom context' })

        expect(logger.warn).toHaveBeenCalledWith(
          'Failed to parse request JSON',
          expect.objectContaining({
            context: 'Custom context',
          })
        )
      })

      it('should not log errors when logErrors=false', async () => {
        const request = new Request('http://test.com', {
          method: 'POST',
          body: 'invalid',
        })

        const result = await parseRequestBody(request, { logErrors: false })

        expect(result).toBeNull()
        expect(logger.warn).not.toHaveBeenCalled()
      })
    })

    describe('Type Inference', () => {
      it('should infer correct type with generic parameter', async () => {
        interface TestType {
          id: number
          name: string
        }

        const mockBody: TestType = { id: 1, name: 'Test' }
        const request = new Request('http://test.com', {
          method: 'POST',
          body: JSON.stringify(mockBody),
        })

        const result = await parseRequestBody<TestType>(request)

        // TypeScript should infer TestType | null
        expect(result).toEqual(mockBody)
      })
    })

    describe('Edge Cases', () => {
      it('should handle very large JSON objects', async () => {
        const largeObject = {
          data: Array.from({ length: 1000 }, (_, i) => ({
            id: i,
            value: `item-${i}`,
          })),
        }

        const request = new Request('http://test.com', {
          method: 'POST',
          body: JSON.stringify(largeObject),
        })

        const result = await parseRequestBody(request)

        expect(result).toEqual(largeObject)
      })

      it('should handle nested objects', async () => {
        const nested = {
          level1: {
            level2: {
              level3: {
                value: 'deep',
              },
            },
          },
        }

        const request = new Request('http://test.com', {
          method: 'POST',
          body: JSON.stringify(nested),
        })

        const result = await parseRequestBody(request)

        expect(result).toEqual(nested)
      })

      it('should handle special characters in strings', async () => {
        const special = {
          text: '🚀 Unicode, "quotes", \\backslash, \nnewline',
        }

        const request = new Request('http://test.com', {
          method: 'POST',
          body: JSON.stringify(special),
        })

        const result = await parseRequestBody(request)

        expect(result).toEqual(special)
      })

      it('should handle different HTTP methods', async () => {
        const body = { data: 'test' }

        const methods = ['POST', 'PUT', 'PATCH', 'DELETE']
        for (const method of methods) {
          const request = new Request('http://test.com', {
            method,
            body: JSON.stringify(body),
          })

          const result = await parseRequestBody(request)
          expect(result).toEqual(body)
        }
      })

      it('should handle request with query parameters', async () => {
        const body = { data: 'test' }
        const request = new Request('http://test.com?param=value&foo=bar', {
          method: 'POST',
          body: JSON.stringify(body),
        })

        const result = await parseRequestBody(request)

        expect(result).toEqual(body)
      })
    })

    describe('Options Combinations', () => {
      it('should use fallback with custom context', async () => {
        const request = new Request('http://test.com', {
          method: 'POST',
          body: 'invalid',
        })

        const result = await parseRequestBody(request, {
          fallback: { error: true },
          context: 'Test context',
        })

        expect(result).toEqual({ error: true })
        expect(logger.warn).toHaveBeenCalledWith(
          'Failed to parse request JSON',
          expect.objectContaining({
            context: 'Test context',
          })
        )
      })

      it('should use fallback without logging', async () => {
        const request = new Request('http://test.com', {
          method: 'POST',
          body: 'invalid',
        })

        const result = await parseRequestBody(request, {
          fallback: { default: true },
          logErrors: false,
        })

        expect(result).toEqual({ default: true })
        expect(logger.warn).not.toHaveBeenCalled()
      })
    })
  })
})
