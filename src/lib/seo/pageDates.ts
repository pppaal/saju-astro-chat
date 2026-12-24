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
 * Left out on purpose: /fortune with its 12 animals and /calendar/preview change by themselves, and for
 * /policy/refund the last change of the words is older than the history we have. A new look alone is no change
 * of a policy.
 */

/**
 * The change of December 2026 that gave every page its own address, title and description. Search engines see it
 * on the day it goes live, so if that is a later day, write that day here. Never a day that is still to come.
 */
const OWN_ADDRESSES = '2026-12-24'

/** The day on which the pages in the new look went live, with new words, headlines and links. The same rule. */
const NEW_LOOK = '2026-12-24'

const PAGES: Readonly<Record<string, string>> = {
  '/': OWN_ADDRESSES,
  '/2027': OWN_ADDRESSES,
  '/about': NEW_LOOK,
  '/blog': NEW_LOOK,
  '/calendar': OWN_ADDRESSES,
  '/calendar/how': OWN_ADDRESSES,
  '/compatibility/counselor': OWN_ADDRESSES,
  '/compatibility/free': OWN_ADDRESSES,
  '/compatibility/zodiac': NEW_LOOK,
  '/contact': NEW_LOOK,
  '/destiny': OWN_ADDRESSES,
  '/destiny-counselor': OWN_ADDRESSES,
  '/faq': NEW_LOOK,
  '/free': NEW_LOOK,
  '/integrated-report': OWN_ADDRESSES,
  '/policy/privacy': '2026-12-10',
  '/policy/terms': '2026-12-10',
  '/pricing': NEW_LOOK,
  '/tarot': OWN_ADDRESSES,
  '/tarot/cards': OWN_ADDRESSES,
  '/tarot/daily': OWN_ADDRESSES,
}

/** Pages that come from one template: a change of the template changes all of them. */
const KINDS: Readonly<Record<string, string>> = {
  '/blog/': NEW_LOOK,
  '/compatibility/zodiac/': NEW_LOOK,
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
