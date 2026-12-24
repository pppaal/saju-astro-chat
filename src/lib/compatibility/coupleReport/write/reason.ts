/** A reason line from a table row, with what stands one tap away under "How we know". */
import { fill, type Holes, type Row } from '../text/fill'
import type { Odds, Why } from '../types'

interface More {
  odds?: Odds
  /** What stands one tap away. Filled with the holes of the reason. */
  how?: Row
  /** The reading is ours and in no old book. "Where this comes from" says so, once. */
  ours?: boolean
}

export function reason(row: Row, holes: Holes, from: Why['from'], more: More = {}): Why {
  const { odds, how, ours = false } = more
  return {
    text: fill(row, holes),
    from,
    ours,
    ...(how && { how: fill(how, holes) }),
    ...(odds && { odds }),
  }
}

export const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length
