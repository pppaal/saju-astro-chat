/**
 * The day on which a page last changed: its words, its page data or its links.
 *
 * Two readers: search engines see the day in the page list (sitemap.ts), and the quick notice to Bing
 * (IndexNow) goes out once for every new day.
 *
 * Keep it true:
 * - You change a page: write the day here, in the same commit.
 * - Never move a day without a change. Search engines compare. After one wrong day they stop believing the rest.
 * - Not sure? Leave the page out. No day is better than a wrong one.
 *
 * Left out on purpose: /fortune with its 12 animals and /calendar/preview change by themselves, and for /about,
 * /contact, /blog and /policy/refund the last change is older than the history we have.
 */

/**
 * The change of December 2026 that gave every page its own address, title and description. Search engines see it
 * on the day it goes live, so if that is a later day, write that day here. Never a day that is still to come.
 */
const OWN_ADDRESSES = '2026-12-24'

const PAGES: Readonly<Record<string, string>> = {
  '/': OWN_ADDRESSES,
  '/2027': OWN_ADDRESSES,
  '/calendar': OWN_ADDRESSES,
  '/calendar/how': OWN_ADDRESSES,
  '/compatibility/counselor': OWN_ADDRESSES,
  '/compatibility/free': OWN_ADDRESSES,
  '/compatibility/zodiac': OWN_ADDRESSES,
  '/destiny': OWN_ADDRESSES,
  '/destiny-counselor': OWN_ADDRESSES,
  '/faq': '2026-12-10',
  '/free': '2026-12-18',
  '/integrated-report': OWN_ADDRESSES,
  '/policy/privacy': '2026-12-10',
  '/policy/terms': '2026-12-10',
  '/pricing': '2026-12-10',
  '/tarot': OWN_ADDRESSES,
  '/tarot/cards': OWN_ADDRESSES,
  '/tarot/daily': OWN_ADDRESSES,
}

/** Pages that come from one template: a change of the template changes all of them. */
const KINDS: Readonly<Record<string, string>> = {
  '/blog/': OWN_ADDRESSES, // author, trail of links
  '/compatibility/zodiac/': OWN_ADDRESSES, // two blocks about another page are gone
  '/tarot/cards/': OWN_ADDRESSES, // description, author
}

/**
 * The day for one address, as YYYY-MM-DD, or undefined when we can't say.
 * An article also has a day of its own. The later of the two counts.
 */
export function changedOn(path: string, ownDay?: string): string | undefined {
  const kind = path.slice(0, path.lastIndexOf('/') + 1)
  const days = [PAGES[path], KINDS[kind], ownDay?.slice(0, 10)].filter((day): day is string =>
    Boolean(day)
  )
  return days.sort().at(-1)
}
