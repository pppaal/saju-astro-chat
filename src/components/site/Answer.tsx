import type { ReactNode } from 'react'
import { Prose } from './Prose'
import { SmartLink } from './SmartLink'

/** A paragraph, or a list of short points. A link stands in the words: 'See the [prices](/pricing).' */
export type AnswerBlock = string | readonly string[]

/** The answer to a question, written once in words.ts. Structured data takes answerText() of the same blocks. */
export function Answer({ blocks }: { blocks: readonly AnswerBlock[] }) {
  return (
    <Prose>
      {blocks.map((block) =>
        typeof block === 'string' ? (
          <p key={block}>{withLinks(block)}</p>
        ) : (
          <ul key={block.join()}>
            {block.map((point) => (
              <li key={point}>{withLinks(point)}</li>
            ))}
          </ul>
        )
      )}
    </Prose>
  )
}

/** The same words without the links: what search engines read is what the page shows. */
export function answerText(blocks: readonly AnswerBlock[]): string {
  return blocks
    .flat()
    .map((text) =>
      pieces(text)
        .map(({ words }) => words)
        .join('')
    )
    .join(' ')
}

function withLinks(text: string): ReactNode[] {
  return pieces(text).map(({ words, href }) =>
    href ? (
      <SmartLink key={href} href={href}>
        {words}
      </SmartLink>
    ) : (
      words
    )
  )
}

/** 'See the [prices](/pricing).' is three pieces: words, a link, words. */
function pieces(text: string): { words: string; href?: string }[] {
  const parts = text.split(/\[([^\]]+)\]\(([^()\s]+)\)/)
  return parts.flatMap((words, i) =>
    i % 3 === 2 || !words ? [] : [i % 3 === 1 ? { words, href: parts[i + 1] } : { words }]
  )
}
