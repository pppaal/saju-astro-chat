'use client'

import React from 'react'
import { nameFrom } from '@/components/counselor/chat/chatName'
import { logger } from '@/lib/logger'
import type { Message } from '../chat-constants'

/** 저장된 대화 한 줄 — 지금 대화의 제목을 여기서 읽는다. */
interface SessionItem {
  id: string
  messageCount: number
  updatedAt: string
  summary?: string
  title?: string
}

interface UseChatSessionOptions {
  initialContext?: string
}

interface UseChatSessionReturn {
  sessionIdRef: React.MutableRefObject<string>
  messages: Message[]
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>
  sessionLoaded: boolean
  sessionHistory: SessionItem[]
  loadSessionHistory: () => Promise<void>
  /** 불러온 메시지를 돌려준다(실패·빈 응답이면 null) — 호출부가 그 대화의 소스 범위를 복원한다. */
  loadSession: (sessionId: string) => Promise<Message[] | null>
}

/**
 * Generate a unique session ID
 */
function generateSessionId(): string {
  return `chat_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

/**
 * Hook for managing chat session state and persistence
 */
export function useChatSession({ initialContext }: UseChatSessionOptions): UseChatSessionReturn {
  const sessionIdRef = React.useRef<string>(generateSessionId())
  const [messages, setMessages] = React.useState<Message[]>(
    initialContext ? [{ role: 'system', content: initialContext }] : []
  )
  const [sessionLoaded, setSessionLoaded] = React.useState(false)
  const [sessionHistory, setSessionHistory] = React.useState<SessionItem[]>([])

  // Mark session as loaded on mount
  React.useEffect(() => {
    setSessionLoaded(true)
    logger.debug('[Chat] Session ready (fresh start)')
  }, [])

  // 서버 자동 저장(debounce + 언마운트/이탈 flush)은 Chat.tsx 가 마운트하는
  // 공용 useChatAutoSave 단일 출처로 이관했다. 예전엔 이 deprecated hook 도
  // 자체 debounce save + 언마운트 keepalive 를 들고 있어, 같은 /session/save
  // 엔드포인트로 메시지마다 POST 가 두 번씩 나가던 이중 저장 문제가 있었다.
  // 여기서는 아래 낙관적 목록 갱신(클라 상태)만 담당한다.

  // 지금 대화의 제목 — 서버 저장을 기다리지 않고, 현재 세션에 첫 사용자 메시지가
  // 생기는 순간 목록 상단에 낙관적으로 upsert 한다(서버 저장은 위 auto-save 가 별도로
  // 처리). 이미 목록에 있는 세션이면 제자리에서 정보만 갱신해 순서를 흔들지 않는다.
  React.useEffect(() => {
    if (!sessionLoaded) return
    // 브라우저만의 도움 답(help 'local')은 서버에 없는 대화다 — 목록·제목에 올리지 않는다.
    const convo = messages.filter((m) => m.role !== 'system' && m.help !== 'local')
    if (convo.length === 0) return
    const firstUser = convo.find((m) => m.role === 'user')
    const title = nameFrom(firstUser?.content ?? convo[0]?.content ?? '')
    if (!title) return
    const id = sessionIdRef.current
    setSessionHistory((prev) => {
      const idx = prev.findIndex((s) => s.id === id)
      const base = idx >= 0 ? prev[idx] : undefined
      const entry: SessionItem = {
        id,
        messageCount: convo.length,
        updatedAt: new Date().toISOString(),
        // 사용자가 직접 rename 한 제목이 있으면 보존, 없으면 첫 질문에서 추출.
        title: base?.title?.trim() || title,
        summary: base?.summary,
      }
      if (idx >= 0) {
        const copy = [...prev]
        copy[idx] = entry
        return copy
      }
      return [entry, ...prev]
    })
  }, [messages, sessionLoaded])

  // Load session history
  const loadSessionHistory = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/counselor/session/list?limit=20`)
      if (res.ok) {
        const data = await res.json()
        setSessionHistory(data.sessions || [])
      }
    } catch (e) {
      logger.warn('[Chat] Failed to load history:', e)
    }
  }, [])

  // Load a specific session
  const loadSession = React.useCallback(async (sessionId: string): Promise<Message[] | null> => {
    try {
      const res = await fetch(`/api/counselor/session/load?sessionId=${sessionId}`)
      if (res.ok) {
        const data = await res.json()
        if (data.messages && Array.isArray(data.messages)) {
          setMessages(data.messages)
          sessionIdRef.current = data.sessionId || sessionId
          return data.messages as Message[]
        }
      }
    } catch (e) {
      logger.warn('[Chat] Failed to load session:', e)
    }
    return null
  }, [])

  return {
    sessionIdRef,
    messages,
    setMessages,
    sessionLoaded,
    sessionHistory,
    loadSessionHistory,
    loadSession,
  }
}
