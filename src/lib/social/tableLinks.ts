// src/lib/social/tableLinks.ts
//
// Five ready lines about the table of twelve (/korean-zodiac/table). On these days the one link under
// our first Threads post leads to the table instead of that animal's page: four Sundays, when families
// sit together, and Lunar New Year. In place of the usual link, never on top of it, so there is still
// one a day. The link brings its own picture (the twelve animals in a ring), so nothing has to be drawn.
//
// Plain lines: no question and no "which one are you" from us (Meta reads that as asking for comments),
// no promise, no price. Each line is posted once. After Lunar New Year the list is simply over.

export interface TableLink {
  /** Social day (America/New_York), YYYY-MM-DD. */
  date: string
  /** The sentence before the address. */
  text: string
}

export const TABLE_LINKS: readonly TableLink[] = [
  {
    date: '2027-01-10',
    text: 'See which of the 12 animals sit at your table. A birth year is enough, free:',
  },
  {
    date: '2027-01-17',
    text: 'One table, 12 animals, and a seat for each birth year in the family, free:',
  },
  {
    date: '2027-01-24',
    text: 'Grandparents, kids, friends: see who is at your table by birth year, free:',
  },
  {
    date: '2027-01-31',
    text: 'Lunar New Year is on Saturday. See who is at your table, free:',
  },
  { date: '2027-02-06', text: 'Happy Lunar New Year. See who is at your table, free:' },
]

/** The table line of this social day, or null. */
export function tableLinkFor(date: string | undefined): TableLink | null {
  return TABLE_LINKS.find((t) => t.date === date) ?? null
}
