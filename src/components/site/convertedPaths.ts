// The one list of pages that already use the paper and ink look.
//
// On these paths the old header, footer, stars and back button step aside, the root <main> hands its
// place to the page's own <main> (SitePage), and the paper ground is there from the first paint.
// Every other path stays exactly as it was. Add a path in the same commit that converts its page.

/** '/contact' is that page only. '/policy/*' is /policy and everything below it. */
export const CONVERTED_PATHS: readonly `/${string}`[] = [
  // One per line, in alphabetical order.
  '/',
  '/2027',
  '/about',
  '/api-docs',
  '/auth/*',
  '/blog/*',
  '/calendar/*',
  '/compatibility/counselor',
  '/compatibility/free',
  '/compatibility/zodiac/*',
  '/contact',
  '/destiny',
  '/destiny-counselor',
  '/faq',
  '/fortune/*',
  '/free',
  '/integrated-report',
  '/policy/*',
  '/pricing',
  '/profile',
  '/r/*',
  '/shared/*',
  '/success',
  '/tarot/cards/*',
  '/tarot/daily',
  '/tarot/history',
  '/year-report/*',
]

export function isConvertedPath(
  pathname: string | null | undefined,
  paths: readonly string[] = CONVERTED_PATHS
): boolean {
  if (!pathname) return false
  // /ko/contact is the same page as /contact.
  const path = pathname.replace(/^\/ko(?=\/|$)/, '').replace(/\/+$/, '') || '/'
  return paths.some((entry) => {
    if (!entry.endsWith('/*')) return path === entry
    const base = entry.slice(0, -2)
    return path === base || path.startsWith(`${base}/`)
  })
}
