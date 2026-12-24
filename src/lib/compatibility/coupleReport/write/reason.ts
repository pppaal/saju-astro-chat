/** A reason line from a table row, with what stands one tap away under "How we know". */
import { bi, fill, joined, type Holes, type Row } from '../text/fill'
import { OWN_RULE } from '../text/why'
import type { Odds, Why } from '../types'

interface More {
  odds?: Odds
  /** The names behind the everyday words. Filled with the holes of the reason. */
  how?: Row
  /** The reading is ours and in no old book. Then "How we know" ends with saying so. */
  ours?: boolean
}

export function reason(row: Row, holes: Holes, from: Why['from'], more: More = {}): Why {
  const { odds, how, ours = false } = more
  const lines = [...(how ? [fill(how, holes)] : []), ...(ours ? [bi(OWN_RULE)] : [])]
  return {
    text: fill(row, holes),
    from,
    ours,
    ...(lines.length && { how: joined(...lines) }),
    ...(odds && { odds }),
  }
}

export const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length
