import type { ReactNode } from 'react'
import { Prose } from './Prose'
import { SmartLink } from './SmartLink'
import styles from './Answer.module.css'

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

/** The same words in one line, without the links: what search engines read is what the page shows. */
export function answerText(blocks: readonly AnswerBlock[]): string {
  return blocks
    .flatMap((block) =>
      typeof block === 'string'
        ? line(block, '.')
        : block.map((point, i) => line(point, i < block.length - 1 ? ';' : '.'))
    )
    .join(' ')
}

/** On the page a line may end without a mark, a link does. In running text it needs one. */
function line(text: string, mark: string): string {
  const words = pieces(text)
    .map((piece) => piece.words)
    .join('')
  return /[.!?:]$/.test(words) ? words : words + mark
}

function withLinks(text: string): ReactNode[] {
  return pieces(text).map(({ words, href }, _, all) =>
    href ? (
      <SmartLink key={href} href={href} className={all.length === 1 ? styles.whole : undefined}>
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
