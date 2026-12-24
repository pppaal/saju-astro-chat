import { describe, expect, it } from 'vitest'
import { ticksFrom, withTicks } from '@/components/compatibility/couple/ticksInAddress'
import type { Line } from '@/lib/compatibility/coupleReport/types'

const lines = ['a', 'b', 'c', 'd'].map((id) => ({ id }) as Line)
const URL = 'https://destinypal.com/r/tok'

describe('ticks in the part of a link that no server sees', () => {
  it('go there and back', () => {
    for (const ticked of [['a'], ['b', 'd'], ['a', 'b', 'c', 'd']]) {
      const link = new globalThis.URL(withTicks(URL, lines, ticked))
      expect(ticksFrom(link.hash, lines)).toEqual(ticked)
      // What a browser asks for is the address without that part.
      expect(link.origin + link.pathname + link.search).toBe(URL)
    }
  })

  it('leave the link as it is when nothing is ticked, or only a line that is gone', () => {
    expect(withTicks(URL, lines, [])).toBe(URL)
    expect(withTicks(URL, lines, ['z'])).toBe(URL)
    expect(withTicks(URL, [], ['a'])).toBe(URL)
  })

  it('count only when they fit exactly', () => {
    for (const hash of ['', '#', '#t=', '#t=101', '#t=10111', '#t=1012', '#t=0000', '#x=1011']) {
      expect(ticksFrom(hash, lines), hash).toBeNull()
    }
    expect(ticksFrom('#t=1111111', [...lines, ...lines].slice(0, 7))).toBeNull()
  })
})
