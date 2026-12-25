'use client'

import { useEffect } from 'react'

/** Asks the server for the reading once more, now that it is on a screen: that counts the visit. */
export function CountVisit({ id }: { id: string }) {
  useEffect(() => {
    fetch(`/api/share/${id}`).catch(() => undefined)
  }, [id])
  return null
}
