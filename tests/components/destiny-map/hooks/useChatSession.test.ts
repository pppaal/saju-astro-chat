/**
 * useChatSession Hook Tests
 * 채팅 세션 상태/지속성(목록 로드, 대화 로드) 훅 테스트 — 이름 변경 · 삭제는 useSavedChats.
 */

import { vi, describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useChatSession } from '@/components/destiny-map/hooks/useChatSession'

// Mock logger
vi.mock('@/lib/logger', () => ({
  logger: {
    error: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
  },
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

describe('useChatSession', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFetch.mockReset()
  })

  describe('initialization', () => {
    it('should start empty with no initial context', () => {
      const { result } = renderHook(() => useChatSession({}))

      expect(result.current.messages).toEqual([])
      expect(result.current.sessionHistory).toEqual([])
      expect(result.current.sessionIdRef.current).toMatch(/^chat_/)
    })

    it('should seed a system message when initialContext is provided', () => {
      const { result } = renderHook(() =>
        useChatSession({ initialContext: 'You are a counselor.' })
      )

      expect(result.current.messages).toEqual([{ role: 'system', content: 'You are a counselor.' }])
    })

    it('should mark the session as loaded on mount', async () => {
      const { result } = renderHook(() => useChatSession({}))

      await waitFor(() => {
        expect(result.current.sessionLoaded).toBe(true)
      })
    })

    it('should generate distinct session ids across mounts', () => {
      const a = renderHook(() => useChatSession({}))
      const b = renderHook(() => useChatSession({}))
      expect(a.result.current.sessionIdRef.current).not.toBe(b.result.current.sessionIdRef.current)
    })
  })

  describe('optimistic history upsert on first user message', () => {
    it('should add an entry when a user message appears', async () => {
      const { result } = renderHook(() => useChatSession({}))

      await waitFor(() => expect(result.current.sessionLoaded).toBe(true))

      act(() => {
        result.current.setMessages([{ role: 'user', content: 'Hello there counselor' }])
      })

      await waitFor(() => {
        expect(result.current.sessionHistory.length).toBe(1)
      })
      const entry = result.current.sessionHistory[0]
      expect(entry.id).toBe(result.current.sessionIdRef.current)
      expect(entry.title).toBe('Hello there counselor')
      expect(entry.messageCount).toBe(1)
    })

    it('should not add an entry when only system messages exist', async () => {
      const { result } = renderHook(() => useChatSession({ initialContext: 'system ctx' }))

      await waitFor(() => expect(result.current.sessionLoaded).toBe(true))

      expect(result.current.sessionHistory).toEqual([])
    })

    it('should truncate the derived title to 60 chars', async () => {
      const { result } = renderHook(() => useChatSession({}))
      await waitFor(() => expect(result.current.sessionLoaded).toBe(true))

      const long = 'q'.repeat(100)
      act(() => {
        result.current.setMessages([{ role: 'user', content: long }])
      })

      await waitFor(() => expect(result.current.sessionHistory.length).toBe(1))
      expect(result.current.sessionHistory[0].title.length).toBe(60)
    })

    it('should update an existing entry in place (not duplicate) and bump count', async () => {
      const { result } = renderHook(() => useChatSession({}))
      await waitFor(() => expect(result.current.sessionLoaded).toBe(true))

      act(() => {
        result.current.setMessages([{ role: 'user', content: 'First question here' }])
      })
      await waitFor(() => expect(result.current.sessionHistory.length).toBe(1))

      act(() => {
        result.current.setMessages([
          { role: 'user', content: 'First question here' },
          { role: 'assistant', content: 'Answer' },
        ])
      })

      await waitFor(() => expect(result.current.sessionHistory[0].messageCount).toBe(2))
      expect(result.current.sessionHistory.length).toBe(1)
      // first user message is preserved as the title
      expect(result.current.sessionHistory[0].title).toBe('First question here')
    })
  })

  describe('loadSessionHistory', () => {
    it('should populate history from the list endpoint', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          sessions: [{ id: 's1', messageCount: 3, updatedAt: 'now', title: 'Past chat' }],
        }),
      })

      const { result } = renderHook(() => useChatSession({}))

      await act(async () => {
        await result.current.loadSessionHistory()
      })

      expect(mockFetch).toHaveBeenCalledWith('/api/counselor/session/list?limit=20')
      expect(result.current.sessionHistory).toEqual([
        { id: 's1', messageCount: 3, updatedAt: 'now', title: 'Past chat' },
      ])
    })

    it('should default to an empty list when the response omits sessions', async () => {
      mockFetch.mockResolvedValue({ ok: true, json: async () => ({}) })

      const { result } = renderHook(() => useChatSession({}))
      await act(async () => {
        await result.current.loadSessionHistory()
      })

      expect(result.current.sessionHistory).toEqual([])
    })

    it('should leave history untouched on a non-ok response', async () => {
      mockFetch.mockResolvedValue({ ok: false, json: async () => ({}) })

      const { result } = renderHook(() => useChatSession({}))
      await act(async () => {
        await result.current.loadSessionHistory()
      })

      expect(result.current.sessionHistory).toEqual([])
    })

    it('should swallow fetch errors', async () => {
      mockFetch.mockRejectedValue(new Error('network'))

      const { result } = renderHook(() => useChatSession({}))
      await act(async () => {
        await result.current.loadSessionHistory()
      })

      expect(result.current.sessionHistory).toEqual([])
    })
  })

  describe('loadSession', () => {
    it('should load messages and adopt the server session id', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          sessionId: 'server-sid',
          messages: [{ role: 'user', content: 'restored' }],
        }),
      })

      const { result } = renderHook(() => useChatSession({}))

      await act(async () => {
        await result.current.loadSession('s1')
      })

      expect(mockFetch).toHaveBeenCalledWith('/api/counselor/session/load?sessionId=s1')
      expect(result.current.messages).toEqual([{ role: 'user', content: 'restored' }])
      expect(result.current.sessionIdRef.current).toBe('server-sid')
    })

    // 호출부(Chat)가 불러온 대화의 소스 범위를 복원할 수 있게 메시지를 돌려준다.
    it('returns the loaded messages (with their sources tags), or null on failure', async () => {
      const loadedMessages = [
        { role: 'user', content: 'Love?', sources: { saju: false, astro: true } },
        { role: 'assistant', content: 'Venus...', sources: { saju: false, astro: true } },
      ]
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ sessionId: 's1', messages: loadedMessages }),
      })
      const { result } = renderHook(() => useChatSession({}))
      let loaded: unknown
      await act(async () => {
        loaded = await result.current.loadSession('s1')
      })
      expect(loaded).toEqual(loadedMessages)

      mockFetch.mockRejectedValueOnce(new Error('boom'))
      await act(async () => {
        loaded = await result.current.loadSession('s2')
      })
      expect(loaded).toBeNull()
    })

    it('should fall back to the requested id when the server omits sessionId', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({ messages: [{ role: 'user', content: 'x' }] }),
      })

      const { result } = renderHook(() => useChatSession({}))
      await act(async () => {
        await result.current.loadSession('req-id')
      })

      expect(result.current.sessionIdRef.current).toBe('req-id')
    })

    it('should ignore a response without a messages array', async () => {
      mockFetch.mockResolvedValue({ ok: true, json: async () => ({ messages: 'nope' }) })

      const { result } = renderHook(() => useChatSession({}))
      const before = result.current.sessionIdRef.current

      await act(async () => {
        await result.current.loadSession('s1')
      })

      expect(result.current.messages).toEqual([])
      expect(result.current.sessionIdRef.current).toBe(before)
    })

    it('should swallow fetch errors', async () => {
      mockFetch.mockRejectedValue(new Error('boom'))
      const { result } = renderHook(() => useChatSession({}))

      await act(async () => {
        await result.current.loadSession('s1')
      })

      expect(result.current.messages).toEqual([])
    })
  })
})
