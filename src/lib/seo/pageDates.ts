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
const PAGES: Readonly<Record<string, string>> = {
  '/': '2026-12-23',
  '/2027': '2026-12-23',
  '/calendar': '2026-12-23',
  '/calendar/how': '2026-12-21',
  '/compatibility/counselor': '2026-12-23',
  '/compatibility/free': '2026-12-23',
  '/compatibility/zodiac': '2026-12-23',
  '/destiny': '2026-12-23',
  '/destiny-counselor': '2026-12-23',
  '/faq': '2026-12-10',
  '/free': '2026-12-18',
  '/integrated-report': '2026-12-23',
  '/policy/privacy': '2026-12-10',
  '/policy/terms': '2026-12-10',
  '/pricing': '2026-12-10',
  '/tarot': '2026-12-23',
  '/tarot/cards': '2026-12-23',
  '/tarot/daily': '2026-12-23',
}

/** Pages that come from one template: a change of the template changes all of them. */
const KINDS: Readonly<Record<string, string>> = {
  '/blog/': '2026-12-23', // author, trail of links
  '/compatibility/zodiac/': '2026-12-23', // two blocks about another page are gone
  '/tarot/cards/': '2026-12-23', // description, author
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
