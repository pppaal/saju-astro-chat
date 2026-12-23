'use client'

// What the root layout needs while old and converted pages live side by side. Every part asks the
// same question, "is this path converted?" (convertedPaths.ts). When the last page is converted,
// the old header, footer and stars go, and with them this file.

import { createContext, useContext, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { PAPER } from '@/lib/social/cardDesign/ink/tokens'
import { isConvertedPath } from './convertedPaths'

/** The skip link in the root layout points here. */
export const MAIN_ID = 'main-content'

/** The ground of a page that is not converted, as in <html style> in the root layout. */
const OLD_GROUND = '#07091a'

/**
 * The browser bar colour, in the <head> of every page. On a converted path it also carries
 * [data-paper], which tokens.css reads to lay the paper ground before anything is painted.
 */
export function PaperMark() {
  const paper = isConvertedPath(usePathname())
  return (
    <meta
      name="theme-color"
      content={paper ? PAPER : OLD_GROUND}
      data-paper={paper ? '' : undefined}
    />
  )
}

/** Holds the old header, footer, stars and back button: gone on a converted path, untouched elsewhere. */
export function OldShell({ children }: { children: ReactNode }) {
  if (isConvertedPath(usePathname())) return null
  return (
    <div data-old-shell="" style={{ display: 'contents' }}>
      {children}
    </div>
  )
}

const RootHasMain = createContext(false)

/** True on an error or "not found" screen of an old path, where the root layout already has a <main>. */
export const useRootHasMain = () => useContext(RootHasMain)

/** The <main> of an old page. A converted page brings its own (SitePage), and a page may only have one. */
export function RootMain({ children }: { children: ReactNode }) {
  if (isConvertedPath(usePathname())) return <>{children}</>
  return (
    <RootHasMain.Provider value={true}>
      <main id={MAIN_ID}>{children}</main>
    </RootHasMain.Provider>
  )
}
