import React from 'react'
import { render, act } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'
import { useSession } from 'next-auth/react'
import SessionSync from '@/components/auth/SessionSync'

// Put back the real storage after a test swapped in a throwing getter. When the
// environment keeps the getter on the prototype there is no own descriptor —
// deleting the override then restores it.
function restoreStorage(key: 'localStorage' | 'sessionStorage', original?: PropertyDescriptor) {
  if (original) Object.defineProperty(window, key, original)
  else delete (window as unknown as Record<string, unknown>)[key]
}

const mockUseSession = useSession as ReturnType<typeof vi.fn>

const STORAGE_KEY = 'auth:refresh'

function setSession(status: 'loading' | 'authenticated' | 'unauthenticated', update = vi.fn()) {
  mockUseSession.mockReturnValue({ status, data: null, update } as any)
  return update
}

describe('SessionSync', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    localStorage.clear()
    sessionStorage.clear()
    // Reset URL to a clean default for each test.
    window.history.replaceState({}, '', 'http://localhost:3000/')
  })

  afterEach(() => {
    vi.runOnlyPendingTimers()
    vi.useRealTimers()
  })

  it('renders nothing (side-effect only component)', () => {
    setSession('unauthenticated')
    const { container } = render(<SessionSync />)
    expect(container.firstChild).toBeNull()
  })

  it('creates and persists a stable tab id in sessionStorage', () => {
    setSession('unauthenticated')
    render(<SessionSync />)
    const tabId = sessionStorage.getItem('__dp_tab_id__')
    expect(tabId).toBeTruthy()
  })

  it('does not call update() on first render without authRefresh param', () => {
    const update = setSession('unauthenticated')
    render(<SessionSync />)
    expect(update).not.toHaveBeenCalled()
  })

  it('calls update() and strips authRefresh=1 from the URL on mount', () => {
    const update = setSession('authenticated')
    update.mockResolvedValue(undefined)
    window.history.replaceState({}, '', 'http://localhost:3000/?authRefresh=1&keep=2')

    render(<SessionSync />)

    expect(update).toHaveBeenCalledTimes(1)
    // authRefresh removed, other params kept
    expect(window.location.href).not.toContain('authRefresh')
    expect(window.location.href).toContain('keep=2')
  })

  it('writes a terminal status broadcast to localStorage on auth state change', () => {
    // Mount as unauthenticated, then rerender authenticated → broadcast.
    const update = setSession('unauthenticated')
    update.mockResolvedValue(undefined)
    const { rerender } = render(<SessionSync />)

    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()

    setSession('authenticated', update)
    rerender(<SessionSync />)

    const raw = localStorage.getItem(STORAGE_KEY)
    expect(raw).toBeTruthy()
    const parsed = JSON.parse(raw as string)
    expect(parsed.status).toBe('authenticated')
    expect(parsed.tabId).toBeTruthy()
    expect(typeof parsed.ts).toBe('number')
  })

  it('does not broadcast on a loading→terminal transition', () => {
    const update = setSession('loading')
    update.mockResolvedValue(undefined)
    const { rerender } = render(<SessionSync />)

    setSession('authenticated', update)
    rerender(<SessionSync />)

    // prevStatus was 'loading' which is non-terminal → no broadcast
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('schedules a refresh when a cross-tab storage event from another tab arrives', () => {
    const update = setSession('authenticated')
    update.mockResolvedValue(undefined)
    render(<SessionSync />)
    update.mockClear()

    const event = new StorageEvent('storage', {
      key: STORAGE_KEY,
      newValue: JSON.stringify({
        tabId: 'a-different-tab',
        ts: Date.now(),
        status: 'authenticated',
      }),
    })
    act(() => {
      window.dispatchEvent(event)
    })

    // Debounced — runs after the timer.
    act(() => {
      vi.advanceTimersByTime(900)
    })
    expect(update).toHaveBeenCalled()
  })

  it('ignores storage events from its own tab', () => {
    const update = setSession('authenticated')
    update.mockResolvedValue(undefined)
    render(<SessionSync />)
    const ownTabId = sessionStorage.getItem('__dp_tab_id__')
    update.mockClear()

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: STORAGE_KEY,
          newValue: JSON.stringify({ tabId: ownTabId, ts: Date.now(), status: 'authenticated' }),
        })
      )
      vi.advanceTimersByTime(900)
    })
    expect(update).not.toHaveBeenCalled()
  })

  it('ignores storage events for unrelated keys', () => {
    const update = setSession('authenticated')
    update.mockResolvedValue(undefined)
    render(<SessionSync />)
    update.mockClear()

    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'some-other-key', newValue: 'x' }))
      vi.advanceTimersByTime(900)
    })
    expect(update).not.toHaveBeenCalled()
  })

  it('ignores stale storage events (older than max age)', () => {
    const update = setSession('authenticated')
    update.mockResolvedValue(undefined)
    render(<SessionSync />)
    update.mockClear()

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: STORAGE_KEY,
          newValue: JSON.stringify({
            tabId: 'other',
            ts: Date.now() - 60_000,
            status: 'authenticated',
          }),
        })
      )
      vi.advanceTimersByTime(900)
    })
    expect(update).not.toHaveBeenCalled()
  })

  it('ignores malformed storage payloads without throwing', () => {
    setSession('authenticated')
    render(<SessionSync />)
    expect(() =>
      act(() => {
        window.dispatchEvent(
          new StorageEvent('storage', { key: STORAGE_KEY, newValue: '{not json' })
        )
        vi.advanceTimersByTime(900)
      })
    ).not.toThrow()
  })

  describe('when sessionStorage is blocked', () => {
    let original: PropertyDescriptor | undefined

    beforeEach(() => {
      original = Object.getOwnPropertyDescriptor(window, 'sessionStorage')
      Object.defineProperty(window, 'sessionStorage', {
        configurable: true,
        get() {
          throw new DOMException('The operation is insecure.', 'SecurityError')
        },
      })
    })

    afterEach(() => {
      restoreStorage('sessionStorage', original)
    })

    it('mounts without throwing and still broadcasts with an in-memory tab id', () => {
      const update = setSession('unauthenticated')
      update.mockResolvedValue(undefined)
      let view: ReturnType<typeof render> | undefined
      expect(() => {
        view = render(<SessionSync />)
      }).not.toThrow()

      setSession('authenticated', update)
      view!.rerender(<SessionSync />)

      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) as string)
      expect(parsed.status).toBe('authenticated')
      expect(parsed.tabId).toBeTruthy()

      // Its own broadcast (same in-memory id) must not trigger a refresh.
      update.mockClear()
      act(() => {
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: STORAGE_KEY,
            newValue: JSON.stringify({
              tabId: parsed.tabId,
              ts: Date.now(),
              status: 'authenticated',
            }),
          })
        )
        vi.advanceTimersByTime(900)
      })
      expect(update).not.toHaveBeenCalled()
    })
  })

  it('mounts without throwing when sessionStorage.setItem throws (quota)', () => {
    // Old private-mode Safari: reads work, every write throws.
    const original = Object.getOwnPropertyDescriptor(window, 'sessionStorage')
    const quotaStorage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError')
      },
    }
    Object.defineProperty(window, 'sessionStorage', { configurable: true, get: () => quotaStorage })
    try {
      setSession('unauthenticated')
      expect(() => render(<SessionSync />)).not.toThrow()
    } finally {
      restoreStorage('sessionStorage', original)
    }
  })

  it('removes the storage listener on unmount', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    setSession('authenticated')
    const { unmount } = render(<SessionSync />)
    unmount()
    expect(removeSpy).toHaveBeenCalledWith('storage', expect.any(Function))
  })
})
