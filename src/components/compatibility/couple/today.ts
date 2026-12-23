/** The only place where the couple pages read the clock, and only in the visitor's browser. */
import { useSyncExternalStore } from 'react'
import type { IsoDate } from '@/lib/compatibility/coupleReport/types'
import type { Day } from './birthday'

/** A short year in a birthday needs to know the century. */
export function today(): Day {
  const now = new Date()
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() }
}

/** "2027-01-04", in the visitor's own time zone. */
export function todayIso(): IsoDate {
  const { y, m, d } = today()
  return [y, String(m).padStart(2, '0'), String(d).padStart(2, '0')].join('-')
}

const never = () => () => {}

/** Empty on the server, which does not know what day it is where the visitor sits. */
export const useToday = (): IsoDate => useSyncExternalStore(never, todayIso, () => '')
