/**
 * When the saju day changes on somebody's birthday. Our engine changes it at 11 pm of the Sun's own
 * time at the birth place, so on the clock that is a little before or after midnight.
 */
import { parseHourMinute } from '@/lib/saju/timeParse'
import {
  getOffsetMinutes,
  meanSolarMinuteOfDay,
  SAJU_DAY_BOUNDARY_LMT_MIN,
} from '@/lib/saju/timezone'
import type { PersonFacts } from './person'

export interface DayTurn {
  /** Born after this minute: the next day's picture. Born before it: the day before's. */
  side: 'after' | 'before'
  /** Minutes since midnight on the clock of the birth place. */
  minute: number
}

const DAY = 1440
const MINUTE_MS = 60_000

/** Minutes the Sun's own time is ahead of the clock at that minute of the birthday. */
function sunAhead({ birthDate, zone, longitude }: PersonFacts, minute: number): number {
  const wall = Date.parse(`${birthDate}T00:00:00Z`) + minute * MINUTE_MS
  const guess = new Date(wall - getOffsetMinutes(new Date(wall), zone) * MINUTE_MS)
  const instant = new Date(wall - getOffsetMinutes(guess, zone) * MINUTE_MS)
  const ahead = meanSolarMinuteOfDay(instant, longitude, zone) - minute
  return ((ahead + 1.5 * DAY) % DAY) - DAY / 2
}

export function dayTurnOf(person: PersonFacts): DayTurn {
  const evening = Math.round(SAJU_DAY_BOUNDARY_LMT_MIN - sunAhead(person, DAY - 30))
  if (evening < DAY) return { side: 'after', minute: evening }
  return {
    side: 'before',
    minute: Math.round(SAJU_DAY_BOUNDARY_LMT_MIN - sunAhead(person, 30)) - DAY,
  }
}

/** Without a city the turn can lie anywhere from about 10 pm to 1:30 am. */
export function isCloseToTurn(birthTime: string): boolean {
  const { h, m } = parseHourMinute(birthTime)
  const at = h * 60 + m
  return at >= 22 * 60 || at < 90
}
