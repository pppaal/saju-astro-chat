/**
 * Which of several equally good examples a reader gets. Fixed by the birth: the same birth always reads
 * the same text, and two people under the same letter do not read the same page. The birth hour is left
 * out, so adding it later does not turn the ordinary months around.
 */
import type { ReportFacts } from '../facts'
import { COUPLES, type CoupleWords } from '../text/couple'
import { COUPLES_MORE } from '../text/coupleMore'
import { SEATS, type SeatWords } from '../text/person'
import { SEATS_MORE } from '../text/personMore'

export function pickOf(f: ReportFacts, about: string, choices: number): number {
  const { year, month, day } = f.context.natal.pillars
  const key = [year, month, day].map((p) => p.stem + p.branch).join('') + about
  let hash = 0x811c9dc5
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  hash ^= hash >>> 15
  hash = Math.imul(hash, 0x85ebca6b)
  hash ^= hash >>> 13
  return (hash >>> 0) % choices
}

/**
 * The person of the scene. Manner and build are the old rule; what happens around them is one of two
 * examples. The scene and the part about the person are picked apart from each other.
 */
export function personWords(f: ReportFacts): SeatWords {
  const seat = f.context.natal.dayBranch
  const [one, two] = [SEATS[seat], SEATS_MORE[seat]]
  const { enter, cue, say, sign } = pickOf(f, 'seat', 2) ? two : one
  const { headline, trips, works } = pickOf(f, 'sceneText', 2) ? two : one
  return { ...one, enter, cue, say, sign, headline, trips, works }
}

export function coupleWords(f: ReportFacts): CoupleWords {
  const seat = f.context.natal.dayBranch
  const [one, two] = [COUPLES[seat], COUPLES_MORE[seat]]
  const { headline, text, say, sign } = pickOf(f, 'couple', 2) ? two : one
  const { part, trips, works } = pickOf(f, 'evening', 2) ? two : one
  return { headline, text, say, sign, part, trips, works }
}
