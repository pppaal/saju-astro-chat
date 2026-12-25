/** Puts the parts together in the order in which they depend on each other. */
import { COUPLE_REPORT_VERSION, type Bi, type CoupleReport } from '../types'
import { writeArgument } from './argue'
import { writeBasis } from './basis'
import type { Couple } from './couple'
import { writeCrush } from './crush'
import { toldPlanets, writeInShort } from './easy'
import { explainOnce } from './explain'
import { writeOpening } from './lead'
import { writeNotes } from './notes'
import { viewOf, writePairName } from './pairName'
import { writePulls } from './pull'
import { writeAsk, writeMessages, writePicture } from './share'
import { writeVerdict } from './verdict'
import { writeWeek } from './week'

export const writeReport = (couple: Couple): CoupleReport =>
  explainOnce(couple.form === 'crush' ? writeCrush(couple) : writeForTwo(couple))

function writeForTwo(couple: Couple): CoupleReport {
  const opening = writeOpening(couple)
  const { rows: week, front } = writeWeek(couple, opening)
  const pairName = writePairName(couple)
  const quotesOf = (lines: { text: Bi }[]) => lines.map(({ text }) => text.en).join(' ')
  const before = { opening, front, quotes: quotesOf([opening.line, ...week]) }
  const answer = writeInShort(couple, before)
  const { inShort, looks, hopes, found } = answer
  const cards = writePulls(couple, { hopes, venusTold: toldPlanets(couple, opening).has('Venus') })
  const short = [inShort.pull, inShort.easy, inShort.work].filter((said) => said !== null)
  const said = [opening.line, ...week, ...short]
  const { line: lead, alsoRare } = opening
  const argument = writeArgument(couple, {
    actors: [...opening.actors, ...answer.actors],
    front: answer.front,
    looks,
    quiet: cards?.quiet ?? [],
    quotes: quotesOf(said),
    marsTold: toldPlanets(couple, opening).has('Mars'),
  })
  const picture = writePicture(couple, {
    pairName,
    line: lead.text,
    short: opening.short,
    argument: argument && argument.turns[0],
  })
  return {
    v: COUPLE_REPORT_VERSION,
    kind: couple.kind,
    form: couple.form,
    under18: couple.under18,
    people: [viewOf(couple, 0), viewOf(couple, 1)],
    you: couple.you,
    lead,
    underLead: writeVerdict(found),
    pairName,
    alsoRare,
    inShort,
    pulls: cards?.pulls ?? null,
    week,
    argument,
    misread: null,
    notes: cards ? null : writeNotes(couple),
    closing: null,
    dates: null,
    picture,
    messages: writeMessages(couple, picture, argument),
    ask: writeAsk(couple, found.work && found.work.key),
    basis: writeBasis(couple, { lead, alsoRare }),
  }
}
