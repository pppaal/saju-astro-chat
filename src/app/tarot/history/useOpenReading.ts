'use client'

import { useCallback, useEffect, useState } from 'react'

const ADDRESS = '#reading-'

/** For a new tab. A plain tap opens the reading here and leaves the address alone. */
export const addressOf = (id: string) => ADDRESS + id

function openInHistory(): string | null {
  const state = window.history.state as { reading?: unknown } | null
  return typeof state?.reading === 'string' ? state.reading : null
}

/**
 * Which reading is open, kept in the browser's history: the back button closes it, and who comes back
 * from another page finds it open again. The address stays the same, so it is not a new page view.
 */
export function useOpenReading() {
  const [openId, setOpenId] = useState<string | null>(null)

  const open = useCallback((id: string) => {
    window.history.pushState({ ...window.history.state, reading: id }, '')
    setOpenId(id)
  }, [])

  const close = useCallback(() => {
    setOpenId(null)
    window.history.back()
  }, [])

  useEffect(() => {
    const { hash, pathname, search } = window.location
    if (hash.startsWith(ADDRESS)) {
      window.history.replaceState(window.history.state, '', pathname + search)
      open(hash.slice(ADDRESS.length))
    }
    const follow = () => setOpenId(openInHistory())
    follow()
    window.addEventListener('popstate', follow)
    return () => window.removeEventListener('popstate', follow)
  }, [open])

  return { openId, open, close }
}
