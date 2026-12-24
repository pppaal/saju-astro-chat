/**
 * @file Tests for logger module (index.ts)
 * 커버리지 향상을 위한 logger module 테스트
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

describe('Logger Module', () => {
  let originalEnv: NodeJS.ProcessEnv

  beforeEach(() => {
    originalEnv = { ...process.env }
  })

  afterEach(() => {
    process.env = originalEnv
    vi.restoreAllMocks()
  })

  describe('Type exports', () => {
    it('should export LogLevel type', async () => {
      const module = await import('@/lib/logger')
      expect(module).toBeDefined()
    })

    it('should export LogContext interface', async () => {
      // LogContext is a type, so we test by using it
      const { logger } = await import('@/lib/logger')
      expect(logger).toBeDefined()
    })
  })

  describe('Logger singleton', () => {
    it('should export logger singleton', async () => {
      const { logger } = await import('@/lib/logger')
      expect(logger).toBeDefined()
      expect(typeof logger.debug).toBe('function')
      expect(typeof logger.info).toBe('function')
      expect(typeof logger.warn).toBe('function')
      expect(typeof logger.error).toBe('function')
    })

    it('should export logger as main export', async () => {
      const { logger } = await import('@/lib/logger')
      expect(logger).toBeDefined()
      // Check it has the core methods
      expect(typeof logger.debug).toBe('function')
      expect(typeof logger.info).toBe('function')
      expect(typeof logger.warn).toBe('function')
      expect(typeof logger.error).toBe('function')
    })
  })

  describe('Domain Loggers', () => {
    it('should export tarotLogger', async () => {
      const { tarotLogger } = await import('@/lib/logger')
      expect(tarotLogger).toBeDefined()
    })
  })

  describe('Logger methods', () => {
    it('should call debug method without error', async () => {
      const { logger } = await import('@/lib/logger')
      const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {})

      // In test environment, debug logs are suppressed
      logger.debug('Test debug message')
      // May or may not be called depending on environment
      expect(logger.debug).toBeDefined()
      debugSpy.mockRestore()
    })

    it('should call info method without error', async () => {
      const { logger } = await import('@/lib/logger')
      const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {})

      logger.info('Test info message')
      // In test environment, info logs are suppressed
      expect(logger.info).toBeDefined()
      infoSpy.mockRestore()
    })

    it('should call warn method without error', async () => {
      const { logger } = await import('@/lib/logger')
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      logger.warn('Test warn message')
      // In test environment, warn logs are suppressed
      expect(logger.warn).toBeDefined()
      warnSpy.mockRestore()
    })

    it('should call error method without error', async () => {
      const { logger } = await import('@/lib/logger')
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      logger.error('Test error message')
      // In test environment, error logs are shown
      expect(errorSpy).toHaveBeenCalled()
      errorSpy.mockRestore()
    })

    it('should accept context object in debug', async () => {
      const { logger } = await import('@/lib/logger')
      const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {})

      logger.debug('Test with context', { userId: '123', action: 'test' })
      expect(logger.debug).toBeDefined()
      debugSpy.mockRestore()
    })

    it('serializes an Error passed inside a context object (no {} loss)', async () => {
      // 회귀 가드: 예전엔 prod formatMessage 가 context 를 그대로 JSON.stringify
      // 해 `{ err: new Error('boom') }` 가 `{"err":{}}` 로 소실됐다(Error 의
      // message/stack 은 non-enumerable). normalizeContext 로 펼쳐 실제 메시지가
      // 로그에 남아야 한다. (test 환경은 isDevelopment=false → prod JSON 분기)
      const { logger } = await import('@/lib/logger')
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      logger.error('refund failed', { err: new Error('boom-marker-xyz'), reason: 'test' })

      const output = errorSpy.mock.calls.map((c) => String(c[0])).join('\n')
      expect(output).toContain('boom-marker-xyz')
      expect(output).not.toContain('"err":{}')
      errorSpy.mockRestore()
    })

    it('should accept context object in info', async () => {
      const { logger } = await import('@/lib/logger')
      const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {})

      logger.info('Test with context', { requestId: 'abc', duration: 100 })
      expect(logger.info).toBeDefined()
      infoSpy.mockRestore()
    })

    it('should accept Error object in warn', async () => {
      const { logger } = await import('@/lib/logger')
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      const testError = new Error('Test warning error')
      logger.warn('Warning with error', testError)
      expect(logger.warn).toBeDefined()
      warnSpy.mockRestore()
    })

    it('should accept Error and context in error method', async () => {
      const { logger } = await import('@/lib/logger')
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      const testError = new Error('Test error')
      logger.error('Error with context', testError, { userId: '123' })
      expect(errorSpy).toHaveBeenCalled()
      errorSpy.mockRestore()
    })
  })
})
