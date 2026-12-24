/** Puts the parts together in the order in which they depend on each other. */
import { COUPLE_REPORT_VERSION, type CoupleReport } from '../types'
import { writeArgument } from './argue'
import { writeBasis } from './basis'
import type { Couple } from './couple'
import { writeCrush } from './crush'
import { explainSaju } from './explain'
import { writeGives } from './gives'
import { writeOpening } from './lead'
import { writeNotes } from './notes'
import { viewOf, writePairName } from './pairName'
import { writeAsk, writeMessages, writePicture } from './share'
import { writeWeek } from './week'

export const writeReport = (couple: Couple): CoupleReport =>
  explainSaju(couple.form === 'crush' ? writeCrush(couple) : writeForTwo(couple))

function writeForTwo(couple: Couple): CoupleReport {
  const opening = writeOpening(couple)
  const gives = writeGives(couple, opening)
  const { rows: week, front } = writeWeek(couple, opening, gives)
  const pairName = writePairName(couple)
  const quotes = [opening.line, ...week].map(({ text }) => text.en).join(' ')
  const { line: lead, short, alsoRare } = opening
  const picture = writePicture(couple, { pairName, line: lead.text, short })
  return {
    v: COUPLE_REPORT_VERSION,
    kind: couple.kind,
    form: couple.form,
    under18: couple.under18,
    people: [viewOf(couple, 0), viewOf(couple, 1)],
    you: couple.you,
    lead,
    underLead: null,
    pairName,
    alsoRare,
    week,
    argument: writeArgument(couple, { actors: gives.actors, front, quotes }),
    misread: null,
    gives: gives.lines,
    notes: writeNotes(couple),
    closing: null,
    dates: null,
    picture,
    messages: writeMessages(couple, picture),
    ask: writeAsk(couple),
    basis: writeBasis(couple, { lead, alsoRare, week, pairName }),
  }
}
