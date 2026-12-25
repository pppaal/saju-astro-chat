/**
 * Everything the report page shows, worked out once from what the engine found. The page only gives it
 * a look: change what is said here, and how it is laid out in src/components/report/paper.
 */

import { typeset, type Lang } from './labels'
import { sajuFacts } from './sajuFacts'
import { skyFacts } from './skyFacts'
import { tallyFacts, themeFacts } from './themeFacts'
import { typeFacts, verdictOf, type Cross, type FullReportData } from './typeFacts'
import { wordFacts } from './wordFacts'

export { buildCrossRows, natalToReportData } from '@/components/report/integrated/adapter'
export type { Cross, FullReportData }

export function reportFacts(data: FullReportData, cross: Cross, lang: Lang) {
  return {
    // Not typeset: the shared link keeps these very words.
    type: typeFacts(data, cross, lang),
    ...typeset(
      {
        verdict: verdictOf(cross.synthesis),
        tally: tallyFacts(cross.rows),
        themes: themeFacts(cross.rows, data.saju, lang),
        saju: sajuFacts(data, lang),
        sky: skyFacts(data, lang),
        words: wordFacts(lang),
      },
      lang
    ),
  }
}
