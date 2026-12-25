'use client'

import { useLinkStatus } from 'next/link'

/** Inside a link: marks it from the tap until the next page is there, so a slow line never feels dead. */
export function Going() {
  const { pending } = useLinkStatus()
  return pending ? <span data-going="" hidden /> : null
}
