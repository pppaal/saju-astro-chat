// The purse of a paid run. Before every call the worst it could cost is taken out; when the call is over, its real cost
// goes in instead. So the limit cannot be passed, not even by the last call. The book is a file, read again before every
// call: after a stop the next run goes on with the same purse, two runs at the same time share it, and a call that was
// cut off by the stop counts at its worst.
import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'

export class SpendStop extends Error {
  readonly name = 'SpendStop'
}

export interface Purse {
  spentUsd(): number
  /** Takes out the worst case or throws SpendStop. The returned function puts in the real cost (undefined: unknown). */
  take(worstUsd: number, what: string): (realUsd: number | undefined) => void
  /** Why no further call was allowed, if so. */
  stopped(): string | undefined
}

type Line = { id: string; what: string; worst: number } | { id: string; usd: number }

const usd = (n: number) => `$${n.toFixed(2)}`

export function openPurse(file: string, maxUsd: number): Purse {
  if (!(maxUsd > 0) || !Number.isFinite(maxUsd)) throw new SpendStop('the limit must be above $0')
  let stop: string | undefined

  const write = (line: Line) => appendFileSync(file, `${JSON.stringify(line)}\n`)
  const spentUsd = () => {
    const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : []
    const costs = new Map<string, number>()
    for (const l of lines.map((x) => JSON.parse(x) as Line))
      costs.set(l.id, 'usd' in l ? l.usd : l.worst)
    return [...costs.values()].reduce((a, b) => a + b, 0)
  }

  return {
    spentUsd,
    stopped: () => stop,
    take(worstUsd, what) {
      if (!(spentUsd() + worstUsd <= maxUsd)) {
        stop = `spent ${usd(spentUsd())}, the next call can cost up to ${usd(worstUsd)}, the limit is ${usd(maxUsd)}`
        throw new SpendStop(stop)
      }
      const id = randomUUID()
      write({ id, what, worst: worstUsd })
      return (realUsd) => {
        if (realUsd !== undefined && Number.isFinite(realUsd)) write({ id, usd: realUsd })
      }
    },
  }
}
