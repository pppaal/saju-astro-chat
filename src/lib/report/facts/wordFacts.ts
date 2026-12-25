/** What the words of the report mean, in the order in which a reader meets them. */

import { GLOSSARY, type GlossarySection } from '@/components/report/integrated/reportGlossary'
import type { Lang } from './labels'

export interface WordFact {
  term: string
  meaning: string
}

const ORDER: readonly GlossarySection[] = ['intro', 's05', 's01', 's02', 's03', 's04']

/** The list was written for the old page: it points at things there and draws arrows and ticks. */
const tidy = (text: string) =>
  text
    .replace(/ → /g, ', ')
    .replace(/→/g, '·')
    .replace(' 같으면 ✓, 다르면 표시해 둬요.', ' 같은지 다른지 적어 둬요.')
    .replace(', shown first below.', '.')
    .replace(' 아래에서 가장 먼저 보여드려요.', '')

export const wordFacts = (lang: Lang): WordFact[] =>
  ORDER.flatMap((section) =>
    GLOSSARY[section].map(({ term, body }) => ({ term: term[lang], meaning: tidy(body[lang]) }))
  )
