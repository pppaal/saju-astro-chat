'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { apiFetch } from '@/lib/api'
import { emitSessionDeleted, onSessionDeleted } from '@/lib/counselor/sessionEvents'
import type { ChatActionsError } from '@/lib/counselor/useChatActions'
import { logger } from '@/lib/logger'
import { chatName } from './chatName'
import type { ChatKind } from './words'

/** What the server keeps of a chat. */
interface Stored {
  id: string
  title?: string | null
  preview?: string | null
  updatedAt?: string | null
  meta?: {
    profile?: { name?: string | null } | null
    persons?: { name?: string | null }[] | null
  } | null
}

export interface SavedChat {
  id: string
  /** Its name, or its first words. Empty when it has neither. */
  name: string
  /** The names of the people it is about: none, one or two. */
  people: string[]
  when: 'today' | 'week' | 'older'
  /** The chat on the screen. */
  active: boolean
}

export interface SavedChatsOptions {
  kind: ChatKind
  /** The list is asked for once in advance, and again each time the menu opens. */
  open: boolean
  /** The chat on the screen. It stands here before the server has it. */
  active?: { id: string; title?: string | null } | null
  onError?: (error: ChatActionsError) => void
}

const LIST = '/api/counselor/session/list'
const DAY = 24 * 60 * 60 * 1000

/** The chats somebody signed in has had with this counselor, newest first. */
export function useSavedChats({ kind, open, active, onError }: SavedChatsOptions) {
  const signedIn = useSession().status === 'authenticated'
  const [stored, setStored] = useState<Stored[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  /** Deleted here or elsewhere. An answer that was on its way must not bring one back. */
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set())
  const asked = useRef(0)

  const load = useCallback(async () => {
    if (!signedIn) return
    const mine = ++asked.current
    setState('loading')
    try {
      const response = await apiFetch(`${LIST}?limit=30&type=${kind}`)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = (await response.json()) as { sessions?: Stored[] } | Stored[]
      if (mine !== asked.current) return
      const list = Array.isArray(data) ? data : data?.sessions
      setStored(Array.isArray(list) ? list : [])
      setState('ready')
    } catch (error) {
      if (mine !== asked.current) return
      logger.warn('[chat] saved chats not loaded', { error })
      setState('failed')
    }
  }, [signedIn, kind])

  useEffect(() => {
    void load()
  }, [load])

  const wasOpen = useRef(false)
  useEffect(() => {
    if (open && !wasOpen.current) void load()
    wasOpen.current = open
  }, [open, load])

  useEffect(() => onSessionDeleted((id) => setGone((before) => new Set(before).add(id))), [])

  const activeId = active?.id
  const activeTitle = active?.title
  const chats = useMemo(() => {
    const list = stored.filter((chat) => !gone.has(chat.id))
    if (activeId && !gone.has(activeId)) {
      const at = list.findIndex((chat) => chat.id === activeId)
      if (at < 0) {
        list.unshift({ id: activeId, title: activeTitle, updatedAt: new Date().toISOString() })
      } else if (activeTitle) {
        list[at] = { ...list[at], title: activeTitle }
      }
    }
    const today = new Date().setHours(0, 0, 0, 0)
    return list.map((chat) => toSaved(chat, today, chat.id === activeId))
  }, [stored, gone, activeId, activeTitle])

  /** false: it stays as it was, and onError has been told. */
  const change = async (
    what: ChatActionsError['kind'],
    request: () => Promise<Response>,
    alsoFine?: number
  ): Promise<boolean> => {
    let status: number | undefined
    try {
      const response = await request()
      status = response.status
      if (!response.ok && status !== alsoFine) throw new Error(`HTTP ${status}`)
      return true
    } catch (error) {
      logger.warn(`[chat] ${what} failed`, { status, error })
      onError?.({ kind: what, status })
      return false
    }
  }

  const rename = async (id: string, title: string) => {
    const done = await change('rename', () =>
      apiFetch(LIST, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: id, title }),
      })
    )
    if (done) setStored((all) => all.map((chat) => (chat.id === id ? { ...chat, title } : chat)))
  }

  const remove = async (id: string) => {
    const url = `${LIST}?sessionId=${encodeURIComponent(id)}`
    // 404: it is gone already, from a second tap or another tab. That is what was asked for.
    const done = await change('delete', () => apiFetch(url, { method: 'DELETE' }), 404)
    if (done) emitSessionDeleted(id)
  }

  return { signedIn, state, chats, reload: load, rename, remove }
}

function toSaved(chat: Stored, today: number, active: boolean): SavedChat {
  const { title, preview, updatedAt, meta } = chat
  const time = updatedAt ? new Date(updatedAt).getTime() : 0
  return {
    id: chat.id,
    name: chatName(title?.trim() || preview || ''),
    people: [meta?.profile, ...(meta?.persons ?? [])].flatMap((one) => one?.name?.trim() || []),
    when: time >= today ? 'today' : time >= today - 7 * DAY ? 'week' : 'older',
    active,
  }
}
