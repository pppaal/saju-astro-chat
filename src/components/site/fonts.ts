import { preload } from 'react-dom'

// The two families of this look are declared in tokens.css, so a browser fetches a file only when it
// draws text with it. next/font would fetch them early on every page of the site instead, because any
// page can turn into an error screen or open a window in this look.

/** Class name that makes both fonts available below an element. SitePage and Overlay already carry it. */
export const siteFonts = 'site-fonts'

/** Fetches both files ahead of the text. SitePage and lazyWindow already do. */
export function preloadSiteFonts() {
  for (const file of ['newsreader-headline-latin', 'instrument-sans-latin']) {
    preload(`/fonts/v1/${file}.woff2`, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })
  }
}
