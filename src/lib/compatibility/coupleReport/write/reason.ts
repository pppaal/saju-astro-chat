/** A reason line from a table row. "Our rule:" at its start is what makes it ours. */
import { fill, type Holes, type Row } from '../text/fill'
import type { Odds, Why } from '../types'

export const reason = (row: Row, holes: Holes, from: Why['from'], odds?: Odds): Why => ({
  text: fill(row, holes),
  from,
  ours: row[0].startsWith('Our rule:'),
  ...(odds && { odds }),
})

export const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length
