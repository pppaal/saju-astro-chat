// The purse of a paid run. Before every call the worst it could cost is taken out; when the call is over, its real cost
// goes in instead. So the limit cannot be passed, not even by the last call. The book is a file: after a stop the next
// run goes on with the same purse, and a call that was cut off by the stop counts at its worst.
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

type Line = { id: number; what: string; worst: number } | { id: number; usd: number }

const usd = (n: number) => `$${n.toFixed(2)}`

export function openPurse(file: string, maxUsd: number): Purse {
  if (!(maxUsd > 0) || !Number.isFinite(maxUsd)) throw new SpendStop('the limit must be above $0')
  const lines: Line[] = existsSync(file)
    ? readFileSync(file, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l) as Line)
    : []
  const costs = new Map<number, number>()
  for (const l of lines) costs.set(l.id, 'usd' in l ? l.usd : l.worst)
  let next = Math.max(0, ...costs.keys()) + 1
  let stop: string | undefined

  const write = (line: Line) => appendFileSync(file, `${JSON.stringify(line)}\n`)
  const spentUsd = () => [...costs.values()].reduce((a, b) => a + b, 0)

  return {
    spentUsd,
    stopped: () => stop,
    take(worstUsd, what) {
      if (!(spentUsd() + worstUsd <= maxUsd)) {
        stop = `spent ${usd(spentUsd())}, the next call can cost up to ${usd(worstUsd)}, the limit is ${usd(maxUsd)}`
        throw new SpendStop(stop)
      }
      const id = next++
      write({ id, what, worst: worstUsd })
      costs.set(id, worstUsd)
      return (realUsd) => {
        if (realUsd === undefined || !Number.isFinite(realUsd)) return
        write({ id, usd: realUsd })
        costs.set(id, realUsd)
      }
    },
  }
}
