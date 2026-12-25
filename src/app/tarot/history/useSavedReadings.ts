'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '@/lib/api'
import {
  deleteReading,
  getSavedReadings,
  mapServerReadingToSavedReading,
  migrateLocalReadingsToServer,
  type SavedTarotReading,
} from './historyClientUtils'

const PAGE_SIZE = 50

interface Page {
  readings: SavedTarotReading[]
  hasMore: boolean
}

type RawPage = {
  readings?: Parameters<typeof mapServerReadingToSavedReading>[0][]
  hasMore?: boolean
}

const fetchPage = (offset: number) =>
  apiFetch(`/api/tarot/save?limit=${PAGE_SIZE}&offset=${offset}`)

/** The API wraps its answer in { data }; an older one did not. */
async function readPage(response: Response): Promise<Page> {
  const raw = (await response.json()) as RawPage & { data?: RawPage }
  const { readings, hasMore = false } = raw.data ?? raw
  return { readings: (readings ?? []).map(mapServerReadingToSavedReading), hasMore }
}

/** signedOut and failed: `readings` are the ones kept in this browser only. */
export type SavedState = 'loading' | 'ready' | 'signedOut' | 'failed'

export interface SavedReadings {
  state: SavedState
  readings: SavedTarotReading[]
  /** Older ones are still in the account. */
  hasMore: boolean
  loadingMore: boolean
  /** The last try to get older ones went wrong. */
  moreFailed: boolean
  reload: () => void
  loadMore: () => Promise<void>
  /** False when it could not be deleted. */
  remove: (reading: SavedTarotReading) => Promise<boolean>
}

/** The readings of this account. Ones that were done before signing in move there on the way. */
export function useSavedReadings(onMoved: (readings: number) => void): SavedReadings {
  const [state, setState] = useState<SavedState>('loading')
  const [readings, setReadings] = useState<SavedTarotReading[]>([])
  // Where the next page starts. Null: there is none.
  const [next, setNext] = useState<number | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreFailed, setMoreFailed] = useState(false)
  const [round, setRound] = useState(0)

  useEffect(() => {
    let live = true
    const load = async (): Promise<SavedState> => {
      try {
        const first = await fetchPage(0)
        if (first.status === 401) return 'signedOut'
        if (!first.ok) return 'failed'
        const { migrated } = await migrateLocalReadingsToServer()
        const response = migrated > 0 ? await fetchPage(0) : first
        if (!response.ok) return 'failed'
        const page = await readPage(response)
        if (!live) return 'ready'
        setReadings(page.readings)
        setNext(page.hasMore ? page.readings.length : null)
        if (migrated > 0) onMoved(migrated)
        return 'ready'
      } catch {
        // No network. The readings kept in this browser can still be read.
      }
      return 'failed'
    }
    void load().then((done) => {
      if (!live) return
      if (done !== 'ready') {
        setReadings(getSavedReadings())
        setNext(null)
      }
      setState(done)
    })
    return () => {
      live = false
    }
  }, [round, onMoved])

  const reload = useCallback(() => {
    setState('loading')
    setRound((n) => n + 1)
  }, [])

  const loadMore = useCallback(async () => {
    if (next === null || loadingMore) return
    setLoadingMore(true)
    setMoreFailed(false)
    try {
      const response = await fetchPage(next)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const page = await readPage(response)
      setReadings((all) => {
        const known = new Set(all.map(({ id }) => id))
        return [...all, ...page.readings.filter(({ id }) => !known.has(id))]
      })
      setNext(page.hasMore && page.readings.length > 0 ? next + page.readings.length : null)
    } catch {
      setMoreFailed(true)
    } finally {
      setLoadingMore(false)
    }
  }, [next, loadingMore])

  const remove = useCallback(async (reading: SavedTarotReading) => {
    if (reading.storageOrigin !== 'server') {
      if (!deleteReading(reading.id)) return false
      setReadings(getSavedReadings())
      return true
    }
    try {
      const response = await apiFetch(`/api/tarot/save/${reading.id}`, { method: 'DELETE' })
      if (!response.ok) return false
    } catch {
      return false
    }
    setReadings((all) => all.filter(({ id }) => id !== reading.id))
    // One row less in the account: the next page starts one earlier.
    setNext((start) => (start === null ? null : Math.max(0, start - 1)))
    return true
  }, [])

  return {
    state,
    readings,
    hasMore: next !== null,
    loadingMore,
    moreFailed,
    reload,
    loadMore,
    remove,
  }
}
