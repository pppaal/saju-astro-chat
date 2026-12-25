import type { Metadata } from 'next'

/**
 * For a page that must not show up in search: one person's own page, or a step inside another page.
 *
 * The page stays readable for robots on purpose (it is not in robots.ts): a robot that may not open a
 * page can't see this tag, and then the bare address can still turn up in search.
 */
export const HIDDEN_FROM_SEARCH: Metadata = {
  robots: { index: false, follow: true },
  // Empty, not missing. Otherwise the page keeps the address of the page above it.
  alternates: {},
}
