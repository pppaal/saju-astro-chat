'use client'

import { useEffect } from 'react'

/** The reading came with the page. The browser still asks for it once, because that counts the visit. */
export function CountVisit({ id }: { id: string }) {
  useEffect(() => {
    fetch(`/api/share/${id}`).catch(() => undefined)
  }, [id])
  return null
}
