'use client'

import { useEffect, useState } from 'react'
import { searchCities } from '@/lib/cities'
import { logger } from '@/lib/logger'

export type City = Awaited<ReturnType<typeof searchCities>>[number] & { timezone?: string }

interface Found {
  cities: readonly City[]
  /** 'none': there is no such city. */
  problem: 'none' | 'failed' | null
}
const NOTHING: Found = { cities: [], problem: null }

/** The cities for what somebody typed. The last ones stay while the next ones are on their way. */
export function useCities(typed: string): Found {
  const [found, setFound] = useState(NOTHING)

  // The server needs half a second to open its list the first time. Before anybody types.
  useEffect(() => {
    searchCities('a', { limit: 1 }).catch(() => undefined)
  }, [])

  useEffect(() => {
    const text = typed.trim()
    if (text.length < 2) {
      setFound(NOTHING)
      return
    }
    let stale = false
    const timer = setTimeout(async () => {
      try {
        const cities = await searchCities(text, { limit: 20 })
        if (!stale) setFound({ cities, problem: cities.length ? null : 'none' })
      } catch (error) {
        logger.warn('[useCities] search failed', error)
        if (!stale) setFound({ cities: [], problem: 'failed' })
      }
    }, 80)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [typed])

  return found
}
