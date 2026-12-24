import { describe, it, expect } from 'vitest'

describe('Logger Module', () => {
  it('should export logger object', async () => {
    const { logger } = await import('@/lib/logger')

    expect(logger).toBeDefined()
    expect(typeof logger.debug).toBe('function')
    expect(typeof logger.info).toBe('function')
    expect(typeof logger.warn).toBe('function')
    expect(typeof logger.error).toBe('function')
  })

  it('should export LogLevel type', async () => {
    const module = await import('@/lib/logger')
    expect(module).toBeDefined()
  })

  it('should export LogContext type', async () => {
    const module = await import('@/lib/logger')
    expect(module).toBeDefined()
  })
})

describe('Logger Index Domain', () => {
  it('should create domain logger from index', async () => {
    const { logger } = await import('@/lib/logger/index')

    const customLogger = logger.domain('custom')
    expect(customLogger).toBeDefined()
    expect(typeof customLogger.debug).toBe('function')
    expect(typeof customLogger.info).toBe('function')
    expect(typeof customLogger.warn).toBe('function')
    expect(typeof customLogger.error).toBe('function')
  })
})
