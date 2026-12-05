/**
 * Tests for ConsentContext
 * src/contexts/ConsentContext.tsx
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act, render, screen, waitFor } from '@testing-library/react'
import { ConsentProvider, useConsent } from '@/contexts/ConsentContext'
import { ConsentBanner } from '@/components/consent/ConsentBanner'
import React from 'react'

// ConsentBanner 를 실제 provider 와 함께 그릴 때만 쓰는 의존성 — 손님 · 홈 경로 · 영어 문구.
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null }),
}))
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
}))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ t: (_key: string, fallback?: string) => fallback ?? _key, locale: 'en' }),
}))
vi.mock('@/components/consent/consentBanner.module.css', () => ({
  default: new Proxy({}, { get: (_, prop) => String(prop) }),
}))

// Mock localStorage
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
}

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
  writable: true,
})

// Wrapper component for testing hooks
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <ConsentProvider>{children}</ConsentProvider>
)

describe('ConsentContext', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorageMock.getItem.mockReturnValue(null)
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('ConsentProvider', () => {
    it('should provide initial pending status', () => {
      const { result } = renderHook(() => useConsent(), { wrapper })

      expect(result.current.status).toBe('pending')
    })

    it('should load granted status from localStorage', () => {
      localStorageMock.getItem.mockReturnValue('granted')

      const { result } = renderHook(() => useConsent(), { wrapper })

      // Wait for useEffect to run
      expect(localStorageMock.getItem).toHaveBeenCalledWith('destinypal-consent')
    })

    it('should load denied status from localStorage', () => {
      localStorageMock.getItem.mockReturnValue('denied')

      const { result } = renderHook(() => useConsent(), { wrapper })

      expect(localStorageMock.getItem).toHaveBeenCalledWith('destinypal-consent')
    })

    it('should ignore invalid stored values', () => {
      localStorageMock.getItem.mockReturnValue('invalid-status')

      const { result } = renderHook(() => useConsent(), { wrapper })

      expect(result.current.status).toBe('pending')
    })
  })

  describe('useConsent', () => {
    it('should throw error when used outside provider', () => {
      // Suppress console.error for this test
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      expect(() => {
        renderHook(() => useConsent())
      }).toThrow('useConsent must be used within a ConsentProvider')

      consoleSpy.mockRestore()
    })
  })

  describe('grant', () => {
    it('should set status to granted', () => {
      const { result } = renderHook(() => useConsent(), { wrapper })

      act(() => {
        result.current.grant()
      })

      expect(result.current.status).toBe('granted')
    })

    it('should save granted status to localStorage', async () => {
      const { result } = renderHook(() => useConsent(), { wrapper })

      act(() => {
        result.current.grant()
      })

      // Wait for the effect to run
      await vi.waitFor(() => {
        expect(localStorageMock.setItem).toHaveBeenCalledWith('destinypal-consent', 'granted')
      })
    })
  })

  describe('deny', () => {
    it('should set status to denied', () => {
      const { result } = renderHook(() => useConsent(), { wrapper })

      act(() => {
        result.current.deny()
      })

      expect(result.current.status).toBe('denied')
    })

    it('should save denied status to localStorage', async () => {
      const { result } = renderHook(() => useConsent(), { wrapper })

      act(() => {
        result.current.deny()
      })

      // Wait for the effect to run
      await vi.waitFor(() => {
        expect(localStorageMock.setItem).toHaveBeenCalledWith('destinypal-consent', 'denied')
      })
    })
  })

  describe('status transitions', () => {
    it('should allow changing from pending to granted', () => {
      const { result } = renderHook(() => useConsent(), { wrapper })

      expect(result.current.status).toBe('pending')

      act(() => {
        result.current.grant()
      })

      expect(result.current.status).toBe('granted')
    })

    it('should allow changing from pending to denied', () => {
      const { result } = renderHook(() => useConsent(), { wrapper })

      expect(result.current.status).toBe('pending')

      act(() => {
        result.current.deny()
      })

      expect(result.current.status).toBe('denied')
    })

    it('should allow changing from granted to denied', () => {
      const { result } = renderHook(() => useConsent(), { wrapper })

      act(() => {
        result.current.grant()
      })

      expect(result.current.status).toBe('granted')

      act(() => {
        result.current.deny()
      })

      expect(result.current.status).toBe('denied')
    })

    it('should allow changing from denied to granted', () => {
      const { result } = renderHook(() => useConsent(), { wrapper })

      act(() => {
        result.current.deny()
      })

      expect(result.current.status).toBe('denied')

      act(() => {
        result.current.grant()
      })

      expect(result.current.status).toBe('granted')
    })
  })

  describe('value memoization', () => {
    it('should provide stable functions', () => {
      const { result, rerender } = renderHook(() => useConsent(), { wrapper })

      const grantFn = result.current.grant
      const denyFn = result.current.deny

      rerender()

      // Functions should be stable (memoized)
      expect(result.current.grant).toBe(grantFn)
      expect(result.current.deny).toBe(denyFn)
    })
  })
})

/**
 * D37 — 이미 고른 방문자에게 동의 배너가 잠깐이라도 뜨면 안 된다.
 *
 * 저장된 선택은 마운트 뒤에 읽는다. 그 전 상태를 'pending'(새 방문자)으로 두면, 값이
 * useStreamSettledValue 를 거쳐 한 렌더(공개 대기 중이면 공개까지 내내) 늦게 내려가는 동안 배너가
 * '아직 안 골랐다'고 보고 열렸다가 사라졌다. 그 사이 Tab 으로 배너 버튼에 온 키보드 사용자는
 * 배너가 사라질 때 포커스를 BODY 로 잃었다(실서버: 첫 프레임 1.5초 지연 시 배너 ~1.4초 노출).
 */
describe('ConsentBanner with the real provider (D37)', () => {
  /** body 에 들어온 적이 있는 consent dialog 를 기록한다 — 곧 지워져도 MutationRecord 에 남는다. */
  function trackBannerMounts(): () => number {
    let mounts = 0
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return
          if (node.matches('[role="dialog"]') || node.querySelector('[role="dialog"]')) mounts++
        })
      }
    })
    observer.observe(document.body, { childList: true, subtree: true })
    return () => {
      // 아직 콜백으로 넘어오지 않은 기록까지 센다.
      for (const record of observer.takeRecords()) {
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return
          if (node.matches('[role="dialog"]') || node.querySelector('[role="dialog"]')) mounts++
        })
      }
      observer.disconnect()
      return mounts
    }
  }

  /** React Fizz 가 '내용 도착, 공개 대기' 경계 앞에 남기는 표지를 심는다 — reveal() 로 공개한다. */
  function queueStreamReveal(): { reveal: () => void } {
    const marker = document.createComment('$~')
    document.body.appendChild(marker)
    return {
      reveal: () => {
        marker.data = '$'
      },
    }
  }

  const tree = (
    <ConsentProvider>
      <ConsentBanner />
    </ConsentProvider>
  )

  beforeEach(() => {
    vi.clearAllMocks()
    localStorageMock.getItem.mockReturnValue(null)
  })

  afterEach(() => {
    for (const node of Array.from(document.body.childNodes)) {
      if (node.nodeType === Node.COMMENT_NODE) node.remove()
    }
  })

  it.each(['granted', 'denied'])(
    'stored %s: the banner never mounts, not even for one render',
    async (stored) => {
      localStorageMock.getItem.mockReturnValue(stored)
      const mounts = trackBannerMounts()

      render(tree)
      await act(async () => {})

      expect(screen.queryByRole('dialog')).toBeNull()
      expect(mounts()).toBe(0)
    }
  )

  it('stored choice while a streamed reveal is queued: no banner during the hold or after the reveal', async () => {
    localStorageMock.getItem.mockReturnValue('granted')
    const queued = queueStreamReveal()
    const mounts = trackBannerMounts()

    render(tree)
    await act(async () => {})
    expect(screen.queryByRole('dialog')).toBeNull()

    await act(async () => {
      queued.reveal()
      await Promise.resolve()
    })
    await act(async () => {})

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(mounts()).toBe(0)
  })

  it('new visitor: the banner opens once the stored choice has been read (after a queued reveal)', async () => {
    const queued = queueStreamReveal()

    render(tree)
    await act(async () => {})
    // 공개 대기 중엔 선택을 읽었다는 값이 아직 내려가지 않았다 — 뼈대 위에 배너를 띄우지 않는다.
    expect(screen.queryByRole('dialog')).toBeNull()

    await act(async () => {
      queued.reveal()
      await Promise.resolve()
    })

    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
  })

  it('new visitor without a queued reveal: the banner opens', async () => {
    render(tree)
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
  })

  it('storage that throws is treated as a new visitor (banner opens), and nothing but a choice is written', async () => {
    localStorageMock.getItem.mockImplementation(() => {
      throw new Error('SecurityError: storage blocked')
    })

    render(tree)

    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    // 'unknown' · 'pending' 같은 중간 상태는 저장하지 않는다.
    expect(localStorageMock.setItem).not.toHaveBeenCalled()
  })
})
