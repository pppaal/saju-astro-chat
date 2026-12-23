'use client'

import type { ReactNode } from 'react'
import { MAIN_ID, useRootHasMain } from './RootParts'

/** The <main> of a SitePage. */
export function SiteMain({ className, children }: { className: string; children: ReactNode }) {
  if (useRootHasMain()) return <div className={className}>{children}</div>
  return (
    <main id={MAIN_ID} className={className}>
      {children}
    </main>
  )
}
