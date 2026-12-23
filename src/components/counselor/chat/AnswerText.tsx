'use client'

import { memo, useMemo, type ReactNode } from 'react'
import { Prose } from '@/components/site/Prose'
import type { SiteLocale } from '@/components/site/links'
import { repairMojibakeText } from '@/lib/text/mojibake'
import { naturalizeAstroSymbols } from '@/lib/text/naturalizeAstroSymbols'
import { parseAnswer, type Block, type ListItem, type Words } from './answerBlocks'
import { CHAT_WORDS } from './words'
import styles from './Answer.module.css'

export interface AnswerTextProps {
  text: string
  locale: SiteLocale
  /** More is coming: half a line waits until it can be shown for good. */
  writing?: boolean
}

/**
 * The answer of a counselor, set for reading. Its first heading is the answer in one line and stands
 * larger than the rest. A question may be in another language than the page, so the browser is told
 * which one this is.
 */
export const AnswerText = memo(function AnswerText({ text, locale, writing }: AnswerTextProps) {
  const blocks = useMemo(
    () => parseAnswer(naturalizeAstroSymbols(repairMojibakeText(text)), writing),
    [text, writing]
  )
  const draw = blockDrawer(locale)
  return (
    <div className={styles.answer} lang={langOf(text)}>
      <Prose>
        {blocks.map((block, i) =>
          i === 0 && block.kind === 'heading' ? (
            <h3 key={i} className={styles.opening}>
              {drawWords(block.words, locale)}
            </h3>
          ) : (
            draw(block, i)
          )
        )}
      </Prose>
    </div>
  )
})

/** More Hangul than Latin letters, or the other way round. */
export function langOf(text: string): SiteLocale {
  const hangul = text.match(/[가-힣]/g)?.length ?? 0
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0
  return hangul * 2 > latin ? 'ko' : 'en'
}

function blockDrawer(locale: SiteLocale): (block: Block, key: number) => ReactNode {
  const words = (line: Words) => drawWords(line, locale)
  const draw = (block: Block, key: number): ReactNode => {
    switch (block.kind) {
      case 'heading': {
        const Heading = block.level === 3 ? 'h3' : 'h4'
        return <Heading key={key}>{words(block.words)}</Heading>
      }
      case 'paragraph':
        return <p key={key}>{words(block.words)}</p>
      case 'quote':
        return <blockquote key={key}>{block.blocks.map(draw)}</blockquote>
      case 'list': {
        const points = block.items.map((item: ListItem, i) => (
          <li key={i}>
            {words(item.words)}
            {item.below.map(draw)}
          </li>
        ))
        return block.ordered ? (
          <ol key={key} start={block.start}>
            {points}
          </ol>
        ) : (
          <ul key={key}>{points}</ul>
        )
      }
      case 'table':
        return (
          // A wide table moves inside its own frame. The frame takes the keyboard, or it could not.
          <div
            key={key}
            className={styles.table}
            tabIndex={0}
            role="group"
            aria-label={CHAT_WORDS[locale].table}
          >
            <table>
              <thead>
                <tr>
                  {block.head.map((cell, i) => (
                    <th key={i} scope="col">
                      {words(cell)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, i) =>
                      i === 0 ? (
                        <th key={i} scope="row">
                          {words(cell)}
                        </th>
                      ) : (
                        <td key={i}>{words(cell)}</td>
                      )
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
    }
  }
  return draw
}

function drawWords(line: Words, locale: SiteLocale): ReactNode[] {
  return line.map((part, i) => {
    if (typeof part === 'string') return part
    const inner = drawWords(part.words, locale)
    if (part.mark === 'strong') return <strong key={i}>{inner}</strong>
    if (part.mark === 'em') return <em key={i}>{inner}</em>
    // A new tab, so the conversation stays where it is.
    return (
      <a key={i} href={part.href} target="_blank" rel="noopener noreferrer">
        {inner}
        <span className={styles.unseen}> {CHAT_WORDS[locale].newTab}</span>
      </a>
    )
  })
}
