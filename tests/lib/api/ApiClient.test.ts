/**
 * ApiClient Tests
 * Tests for apiFetch, with which pages call our own routes
 */

import { vi } from 'vitest'
import { apiFetch } from '@/lib/api/ApiClient'

// Mock logger
vi.mock('@/lib/logger', () => ({
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}))

describe('apiFetch', () => {
  const mockFetch = vi.fn()
  const originalFetch = global.fetch

  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = mockFetch
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('uses credentials include for internal API calls', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true })

    await apiFetch('/api/test', {})

    // apiFetch uses cookies for auth, not tokens
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/test',
      expect.objectContaining({
        credentials: 'include',
      })
    )
  })

  it('does not add token for external URLs', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true })

    await apiFetch('https://external.com/api', {})

    expect(mockFetch).toHaveBeenCalledWith(
      'https://external.com/api',
      expect.objectContaining({
        headers: expect.not.objectContaining({
          'X-API-Token': expect.any(String),
        }),
      })
    )
  })

  it('preserves custom headers', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true })

    await apiFetch('/api/test', {
      headers: { 'Custom-Header': 'custom-value' },
    })

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/test',
      expect.objectContaining({
        headers: expect.objectContaining({
          'Custom-Header': 'custom-value',
        }),
      })
    )
  })

  it('works without options', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true })

    await apiFetch('/api/test')

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/test',
      expect.objectContaining({ credentials: 'include' })
    )
  })
})
