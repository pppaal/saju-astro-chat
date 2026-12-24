/**
 * Tests for userProfile.ts
 * User profile storage utility with localStorage and API sync
 */

import { vi, beforeEach, afterEach } from 'vitest'

// Mock logger
vi.mock('@/lib/logger', () => ({
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}))

// Mock fetch
const mockFetch = vi.fn()
global.fetch = mockFetch

// Mock localStorage
const localStorageMock = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: vi.fn((key: string) => store[key] || null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key]
    }),
    clear: vi.fn(() => {
      store = {}
    }),
    get length() {
      return Object.keys(store).length
    },
    key: vi.fn((i: number) => Object.keys(store)[i] || null),
  }
})()

describe('userProfile', () => {
  const STORAGE_KEY = 'destinypal_user_profile'

  beforeEach(() => {
    vi.resetModules()
    mockFetch.mockReset()
    localStorageMock.clear()
    vi.clearAllMocks()

    // Set up window and localStorage
    Object.defineProperty(global, 'window', {
      value: { localStorage: localStorageMock },
      writable: true,
      configurable: true,
    })
    Object.defineProperty(global, 'localStorage', {
      value: localStorageMock,
      writable: true,
    })
  })

  afterEach(() => {
    // Clean up
    vi.unstubAllGlobals()
  })

  describe('getUserProfile', () => {
    it('returns empty object when not in browser', async () => {
      // @ts-expect-error - simulating server-side
      delete global.window

      const { getUserProfile } = await import('@/lib/userProfile')
      const result = getUserProfile()

      expect(result).toEqual({})
    })

    it('returns empty object when localStorage is empty', async () => {
      const { getUserProfile } = await import('@/lib/userProfile')
      const result = getUserProfile()

      expect(result).toEqual({})
    })

    it('returns parsed profile from localStorage', async () => {
      const profile = {
        birthDate: '1990-01-15',
        birthTime: '14:30',
        birthCity: 'Seoul, KR',
        gender: 'Male',
      }
      localStorageMock.setItem(STORAGE_KEY, JSON.stringify(profile))

      const { getUserProfile } = await import('@/lib/userProfile')
      const result = getUserProfile()

      expect(result).toEqual(profile)
    })

    it('returns empty object on JSON parse error', async () => {
      localStorageMock.setItem(STORAGE_KEY, 'invalid json {')

      const { getUserProfile } = await import('@/lib/userProfile')
      const result = getUserProfile()

      expect(result).toEqual({})
    })
  })

  describe('saveUserProfile', () => {
    it('saves new profile to localStorage', async () => {
      const { saveUserProfile } = await import('@/lib/userProfile')
      const profile = { birthDate: '1990-01-15', birthTime: '14:30' }

      saveUserProfile(profile)

      expect(localStorageMock.setItem).toHaveBeenCalledWith(STORAGE_KEY, expect.any(String))

      const saved = JSON.parse(localStorageMock.setItem.mock.calls[0][1])
      expect(saved.birthDate).toBe('1990-01-15')
      expect(saved.birthTime).toBe('14:30')
      expect(saved.updatedAt).toBeDefined()
    })

    it('merges with existing profile', async () => {
      vi.resetModules()
      // First set up existing data in mock storage
      const existingData = { birthDate: '1990-01-15', name: 'John' }

      // Override getItem to return existing data
      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify(existingData))

      const { saveUserProfile } = await import('@/lib/userProfile')
      saveUserProfile({ birthTime: '14:30' })

      // Get the last saved value
      const lastCall =
        localStorageMock.setItem.mock.calls[localStorageMock.setItem.mock.calls.length - 1]
      const saved = JSON.parse(lastCall[1])

      expect(saved.birthDate).toBe('1990-01-15')
      expect(saved.name).toBe('John')
      expect(saved.birthTime).toBe('14:30')
    })

    it('overwrites existing fields with new values', async () => {
      vi.resetModules()
      const existingData = { birthDate: '1990-01-15', birthTime: '10:00' }

      localStorageMock.getItem.mockReturnValueOnce(JSON.stringify(existingData))

      const { saveUserProfile } = await import('@/lib/userProfile')
      saveUserProfile({ birthTime: '14:30' })

      const lastCall =
        localStorageMock.setItem.mock.calls[localStorageMock.setItem.mock.calls.length - 1]
      const saved = JSON.parse(lastCall[1])

      expect(saved.birthTime).toBe('14:30')
    })

    it('adds updatedAt timestamp', async () => {
      const { saveUserProfile } = await import('@/lib/userProfile')
      const before = new Date().toISOString()

      saveUserProfile({ birthDate: '1990-01-15' })

      const savedJson = localStorageMock.setItem.mock.calls[0][1]
      const saved = JSON.parse(savedJson)
      const after = new Date().toISOString()

      expect(saved.updatedAt).toBeDefined()
      expect(saved.updatedAt >= before).toBe(true)
      expect(saved.updatedAt <= after).toBe(true)
    })

    it('logs warning on localStorage error', async () => {
      localStorageMock.setItem.mockImplementationOnce(() => {
        throw new Error('Storage quota exceeded')
      })

      const { saveUserProfile } = await import('@/lib/userProfile')
      const { logger } = await import('@/lib/logger')

      saveUserProfile({ birthDate: '1990-01-15' })

      expect(logger.warn).toHaveBeenCalledWith('Failed to save user profile:', expect.any(Error))
    })
  })

  describe('clearUserProfile', () => {
    it('removes profile from localStorage', async () => {
      const profile = { birthDate: '1990-01-15' }
      localStorageMock.setItem(STORAGE_KEY, JSON.stringify(profile))

      const { clearUserProfile } = await import('@/lib/userProfile')
      clearUserProfile()

      expect(localStorageMock.removeItem).toHaveBeenCalledWith(STORAGE_KEY)
    })

    it('does not throw on localStorage error', async () => {
      localStorageMock.removeItem.mockImplementationOnce(() => {
        throw new Error('Storage error')
      })

      const { clearUserProfile } = await import('@/lib/userProfile')

      expect(() => clearUserProfile()).not.toThrow()
    })
  })
})
