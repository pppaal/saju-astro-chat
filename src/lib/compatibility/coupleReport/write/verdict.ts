/** The one line under the headline that answers "And? Are we good together?" without a score. */
import type { Attraction, Everyday, Pairing } from '../facts/easy'
import type { LetterTie } from '../facts/letterTies'
import type { WorkByStart } from '../text/easy'
import { fill, fillPart, joined, pickRow, type Holes, type Row } from '../text/fill'
import {
  VERDICT_BY_DAYS,
  VERDICT_DIFFERENT,
  VERDICT_EASY,
  VERDICT_HARD,
  VERDICT_NO_PULL,
  VERDICT_PULL,
  VERDICT_START,
  VERDICT_WORK,
} from '../text/verdict'
import type { Bi } from '../types'

/** A finding by its name, with the kinds of the two signs when a planet says it. */
export interface Finding<Key> {
  key: Key
  pairing?: Pairing
  /** Which wording, from the two signs. */
  turn: number
  holes: Holes
}

export type Hard = Everyday | WorkByStart

/** What "in short" found. */
export interface Findings {
  /** With who flirts the way the other one likes it. */
  pull: { kind: Attraction; holes: Holes } | null
  easy: Finding<Everyday | LetterTie['kind']>
  work: Finding<Hard> | null
  /** The headline has shown the hard part as a scene. Then the line only gives it a name. */
  opened: boolean
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

/** By the two signs where a planet says it, else by the birth days. */
function easyRow({ key, pairing }: Findings['easy']): Row {
  const row = pairing
    ? VERDICT_EASY[key as Everyday][pairing]
    : VERDICT_BY_DAYS[key as LetterTie['kind']]
  if (!row) throw new Error(`no easy line for ${key} ${pairing ?? ''}`)
  return row
}

/** By the two signs where a planet says it, else by who goes first. */
function hardRow({ key, pairing, turn }: Finding<Hard>): Row {
  if (!pairing) return VERDICT_START[key as WorkByStart]
  const rows = VERDICT_DIFFERENT[key as Everyday][pairing]
  if (!rows) throw new Error(`no hard line for ${key} ${pairing}`)
  return pickRow(rows, turn)[0]
}

export function writeVerdict({ pull, easy, work, opened }: Findings): Bi {
  const e = fillPart(easyRow(easy), easy.holes)
  const { en, ko } = fill(pull ? VERDICT_PULL[pull.kind] : VERDICT_NO_PULL, { ...pull?.holes, e })
  const first = { en: capital(en), ko }
  if (!work) return first
  if (opened) return joined(first, fill(VERDICT_WORK[work.key]))
  return joined(first, fill(VERDICT_HARD, { d: fillPart(hardRow(work), work.holes) }))
}
