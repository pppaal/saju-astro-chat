import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  clearClientCache,
  clearClientCacheAndSignOut,
  forgetOnThisDevice,
  PERSONAL_KEYS,
} from '@/lib/auth/clearClientCache'
import { markBirthRouteFailed } from '@/components/birth/birthRouteFailure'
import { RESUME_KEY } from '@/lib/tarot/table/resume'

// Regression: shared-device sign-out used to leave the service-worker
// Cache Storage populated with user A's API responses and profile
// photos. When user B signed in on the same browser, the SW could
// serve user A's data. clearClientCache wipes every Cache Storage
// bucket on sign-out to close that gap; these tests lock in the
// contract.

type FakeCacheStorage = {
  keys: ReturnType<typeof vi.fn>
  delete: ReturnType<typeof vi.fn>
}

function installFakeCaches(impl: Partial<FakeCacheStorage>): FakeCacheStorage {
  const fake: FakeCacheStorage = {
    keys: vi.fn().mockResolvedValue([]),
    delete: vi.fn().mockResolvedValue(true),
    ...impl,
  }
  // Cast through unknown since CacheStorage has more members we don't need.
  Object.defineProperty(window, 'caches', {
    configurable: true,
    value: fake as unknown as CacheStorage,
  })
  return fake
}

function removeCaches(): void {
  // Drop the property entirely so the "missing caches" branch can be tested.
  Object.defineProperty(window, 'caches', {
    configurable: true,
    value: undefined,
  })
  // @ts-expect-error -- deleting an indexed property for the unsupported case
  delete (window as { caches?: unknown }).caches
}

describe('clearClientCache', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('calls caches.keys then caches.delete for every cache', async () => {
    const fake = installFakeCaches({
      keys: vi.fn().mockResolvedValue(['api-cache', 'static-images', 'google-fonts']),
      delete: vi.fn().mockResolvedValue(true),
    })

    const result = await clearClientCache()

    expect(fake.keys).toHaveBeenCalledTimes(1)
    expect(fake.delete).toHaveBeenCalledTimes(3)
    expect(fake.delete).toHaveBeenCalledWith('api-cache')
    expect(fake.delete).toHaveBeenCalledWith('static-images')
    expect(fake.delete).toHaveBeenCalledWith('google-fonts')
    expect(result).toEqual({
      supported: true,
      cleared: 3,
      attempted: ['api-cache', 'static-images', 'google-fonts'],
    })
  })

  it('returns supported=false when window.caches is missing (older browsers)', async () => {
    removeCaches()

    const result = await clearClientCache()

    expect(result).toEqual({ supported: false, cleared: 0, attempted: [] })
  })

  it('does not throw if an individual cache.delete rejects', async () => {
    const fake = installFakeCaches({
      keys: vi.fn().mockResolvedValue(['a', 'b']),
      delete: vi.fn().mockResolvedValueOnce(true).mockRejectedValueOnce(new Error('boom')),
    })

    const result = await clearClientCache()

    expect(fake.delete).toHaveBeenCalledTimes(2)
    expect(result.supported).toBe(true)
    // Only the successful delete should be counted.
    expect(result.cleared).toBe(1)
    expect(result.attempted).toEqual(['a', 'b'])
  })

  it('swallows errors from caches.keys and still resolves', async () => {
    installFakeCaches({
      keys: vi.fn().mockRejectedValue(new Error('storage offline')),
    })

    const result = await clearClientCache()

    // We reported the API as available but cleared nothing — sign-out must
    // never be blocked by Cache Storage flakiness.
    expect(result).toEqual({ supported: true, cleared: 0, attempted: [] })
  })

  it('returns cleared=0 when there are no caches', async () => {
    const fake = installFakeCaches({
      keys: vi.fn().mockResolvedValue([]),
    })

    const result = await clearClientCache()

    expect(fake.delete).not.toHaveBeenCalled()
    expect(result).toEqual({ supported: true, cleared: 0, attempted: [] })
  })
})

describe('clearClientCacheAndSignOut', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  beforeEach(() => {
    installFakeCaches({
      keys: vi.fn().mockResolvedValue(['api-cache']),
      delete: vi.fn().mockResolvedValue(true),
    })
  })

  it('clears caches first, then invokes the sign-out callback', async () => {
    const order: string[] = []
    const fakeCaches = window.caches as unknown as FakeCacheStorage
    fakeCaches.delete.mockImplementation(async () => {
      order.push('delete')
      return true
    })
    const signOutFn = vi.fn(async () => {
      order.push('signOut')
    })

    await clearClientCacheAndSignOut(signOutFn)

    expect(signOutFn).toHaveBeenCalledTimes(1)
    expect(order).toEqual(['delete', 'signOut'])
  })

  it('clears the open tarot table of this tab before anything else', async () => {
    window.sessionStorage.setItem(RESUME_KEY, '{}')
    let left: string | null = 'not asked yet'
    const fakeCaches = window.caches as unknown as FakeCacheStorage
    fakeCaches.keys.mockImplementation(async () => {
      left = window.sessionStorage.getItem(RESUME_KEY)
      return []
    })
    await clearClientCacheAndSignOut(vi.fn())
    expect(left).toBeNull()
  })

  it('still calls signOut even if cache clearing throws', async () => {
    const fakeCaches = window.caches as unknown as FakeCacheStorage
    fakeCaches.keys.mockRejectedValueOnce(new Error('blocked'))
    const signOutFn = vi.fn()

    await clearClientCacheAndSignOut(signOutFn)

    expect(signOutFn).toHaveBeenCalledTimes(1)
  })
})

describe('forgetOnThisDevice', () => {
  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('removes every record of one person and leaves the choices of the device', () => {
    const ofTheDevice = ['destinypal-consent', 'locale', 'pwa-install-dismissed']
    for (const key of [...PERSONAL_KEYS, ...ofTheDevice]) localStorage.setItem(key, 'x')
    sessionStorage.setItem('destinyChartData_abc', 'x')
    sessionStorage.setItem('tarot:interp:1', 'x')
    sessionStorage.setItem('tarot:pendingPicks', 'x')
    sessionStorage.setItem('home', 'x')
    markBirthRouteFailed('/calendar', '?date=1990-05-15&time=14:30&gender=female')
    expect(JSON.stringify(sessionStorage)).toContain('1990-05-15')
    forgetOnThisDevice()
    expect(Object.keys(localStorage).sort()).toEqual([...ofTheDevice].sort())
    expect(Object.keys(sessionStorage)).toEqual(['home'])
  })

  it('can keep the readings that have no other copy', () => {
    for (const key of PERSONAL_KEYS) localStorage.setItem(key, 'x')
    forgetOnThisDevice({ keepReadings: true })
    expect(Object.keys(localStorage)).toEqual(['tarot_saved_readings'])
  })
})

describe('an answer that is still on its way', () => {
  it('comes too late once the person was forgotten', async () => {
    vi.resetModules()
    const fresh = await import('@/lib/auth/clearClientCache')
    const samePerson = fresh.samePersonAsNow()
    expect(samePerson()).toBe(true)
    fresh.forgetOnThisDevice()
    expect(samePerson()).toBe(false)
    expect(fresh.samePersonAsNow()()).toBe(true)
  })
})

describe('from the tap on "Sign out" on', () => {
  it('nothing is written any more, not even an answer to a later question', async () => {
    vi.resetModules()
    const fresh = await import('@/lib/auth/clearClientCache')
    const before = fresh.samePersonAsNow()
    await fresh.clearClientCacheAndSignOut(() => {
      expect(before()).toBe(false)
    })
    expect(fresh.samePersonAsNow()()).toBe(false)
  })

  it('a sign-out that fails does not stop the page from working', async () => {
    vi.resetModules()
    const fresh = await import('@/lib/auth/clearClientCache')
    const failed = fresh.clearClientCacheAndSignOut(() => Promise.reject(new Error('offline')))
    await expect(failed).rejects.toThrow('offline')
    expect(fresh.samePersonAsNow()()).toBe(true)
  })
})

describe('signing out with a tarot reading that is only on this device', () => {
  const reading = JSON.stringify([{ id: 'local-1' }])
  afterEach(() => {
    vi.doUnmock('@/app/tarot/history/historyClientUtils')
    localStorage.clear()
  })

  it.each([
    ['moved to the account: gone here', { migrated: 1, failed: 0 }, null],
    ['not moved: it stays, because there is no other copy', { migrated: 0, failed: 1 }, reading],
  ])('%s', async (_label, result, left) => {
    vi.doMock('@/app/tarot/history/historyClientUtils', () => ({
      migrateLocalReadingsToServer: async () => result,
    }))
    localStorage.setItem('tarot_saved_readings', reading)
    localStorage.setItem('destinypal:birthInfo:v1', '{}')
    const signOutFn = vi.fn()
    await clearClientCacheAndSignOut(signOutFn)
    expect(signOutFn).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('tarot_saved_readings')).toBe(left)
    expect(localStorage.getItem('destinypal:birthInfo:v1')).toBeNull()
  })
})
