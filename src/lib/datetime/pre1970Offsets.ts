// src/lib/datetime/pre1970Offsets.ts
//
// UTC offsets before 1970 for zones whose history Intl does not have.
//
// The tz database keeps one history for zones that have had the same clock since 1970, and Node and
// browsers ship that merged form: Europe/Oslo answers with Berlin's clock, Atlantic/Reykjavik with
// Abidjan's. A birth in Bergen on 1962-07-10 at 12:10 was summer time (UTC+2); Intl says UTC+1.
// The table holds the separate histories (tz `backzone`), only for those zones and only before 1970.
// Every other zone and every later instant returns undefined, and the caller reads Intl as before.
// How far to trust these histories: docs/SOLAR_TIME_CONVENTION.md.

import { PRE_1970_OFFSETS } from './pre1970Offsets.generated'

interface OffsetHistory {
  /** Offset in seconds before the first step. */
  first: number
  /** [Unix seconds, offset in seconds], in time order. */
  steps: Array<[number, number]>
}

const parse36 = (s: string) => parseInt(s, 36)

let packedByZone: Map<string, string> | null = null
const parsed = new Map<string, OffsetHistory>()

function historyOf(timeZone: string): OffsetHistory | undefined {
  packedByZone ??= new Map(
    Object.entries(PRE_1970_OFFSETS).flatMap(([names, packed]) =>
      names.split(' ').map((name): [string, string] => [name, packed])
    )
  )
  const known = parsed.get(timeZone)
  if (known) return known
  const packed = packedByZone.get(timeZone)
  if (packed === undefined) return undefined
  const [first, ...steps] = packed.split(' ')
  const history: OffsetHistory = {
    first: parse36(first),
    steps: steps.map((s): [number, number] => {
      const [time, offset] = s.split(':')
      return [parse36(time), parse36(offset)]
    }),
  }
  parsed.set(timeZone, history)
  return history
}

/** UTC offset in ms at `instantMs`, or undefined when Intl is right for this zone and time. */
export function pre1970OffsetMs(instantMs: number, timeZone: string): number | undefined {
  if (!(instantMs < 0)) return undefined
  const history = historyOf(timeZone)
  if (!history) return undefined
  const seconds = Math.floor(instantMs / 1000)
  let offset = history.first
  for (const [time, next] of history.steps) {
    if (time > seconds) break
    offset = next
  }
  return offset * 1000
}
