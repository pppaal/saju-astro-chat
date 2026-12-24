/** Puts the parts together in the order in which they depend on each other. */
import { COUPLE_REPORT_VERSION, type Bi, type CoupleReport } from '../types'
import { writeArgument } from './argue'
import { writeBasis } from './basis'
import type { Couple } from './couple'
import { writeCrush } from './crush'
import { writeInShort } from './easy'
import { explainOnce } from './explain'
import { writeGives } from './gives'
import { writeOpening } from './lead'
import { writeNotes } from './notes'
import { viewOf, writePairName } from './pairName'
import { writePulls } from './pull'
import { writeAsk, writeMessages, writePicture } from './share'
import { writeWeek } from './week'

export const writeReport = (couple: Couple): CoupleReport =>
  explainOnce(couple.form === 'crush' ? writeCrush(couple) : writeForTwo(couple))

function writeForTwo(couple: Couple): CoupleReport {
  const opening = writeOpening(couple)
  const gives = writeGives(couple, opening)
  const { rows: week, front } = writeWeek(couple, opening, gives)
  const pairName = writePairName(couple)
  const quotesOf = (lines: { text: Bi }[]) => lines.map(({ text }) => text.en).join(' ')
  const before = { opening, gives, front, quotes: quotesOf([opening.line, ...week]) }
  const answer = writeInShort(couple, before)
  const { inShort, looks, hopes } = answer
  const cards = writePulls(couple, hopes)
  const short = [inShort.pull, inShort.easy, inShort.work].filter((said) => said !== null)
  const quotes = quotesOf([opening.line, ...week, ...short])
  const { line: lead, alsoRare } = opening
  const argument = writeArgument(couple, {
    actors: [...gives.actors, ...answer.actors],
    front: answer.front,
    looks,
    quiet: cards?.quiet ?? [],
    quotes,
    topics: answer.topics,
  })
  const picture = writePicture(couple, {
    pairName,
    line: lead.text,
    short: opening.short,
    argument,
  })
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
    inShort,
    pulls: cards?.pulls ?? null,
    week,
    argument,
    misread: null,
    gives: gives.lines,
    notes: cards ? null : writeNotes(couple),
    closing: null,
    dates: null,
    picture,
    messages: writeMessages(couple, picture),
    ask: writeAsk(couple),
    basis: writeBasis(couple, { lead, alsoRare, week, pairName }),
  }
}
