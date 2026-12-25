'use client'

import { memo, useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { Prose } from '@/components/site/Prose'
import type { SiteLocale } from '@/components/site/links'
import { repairMojibakeText } from '@/lib/text/mojibake'
import { naturalizeAstroSymbols } from '@/lib/text/naturalizeAstroSymbols'
import { parseAnswer, plainWords, type Block, type ListItem, type Words } from './answerBlocks'
import { PartList } from './PartList'
import { CHAT_WORDS } from './words'
import styles from './Answer.module.css'

export interface AnswerTextProps {
  text: string
  locale: SiteLocale
  /** More is coming: half a line waits until it can be shown for good. */
  writing?: boolean
  /** A long answer gets a folded list of its parts to jump to. */
  withParts?: boolean
}

/** A first paragraph up to this length is a word of comfort before the answer. */
const LONGEST_COMFORT = 240
/** The answer in one line, with its reason, may be longer than a title. */
const LONGEST_OPENING = 200
/** From so many titles on, an answer is long enough for a list of them. */
const PARTS_FOR_A_LIST = 4

/**
 * The answer of a counselor, set for reading. The answer in one line stands larger than the rest. A
 * question may be in another language than the page, so the browser is told which one this is.
 */
export const AnswerText = memo(function AnswerText({
  text,
  locale,
  writing,
  withParts,
}: AnswerTextProps) {
  const id = useId()
  const [grewHere] = useState(writing)
  const blocks = useMemo(
    () => parseAnswer(naturalizeAstroSymbols(repairMojibakeText(text)), writing),
    [text, writing]
  )
  const opening = openingOf(blocks)
  const parts = withParts ? partsOf(blocks, opening?.at, id) : []
  // While an answer is being written, the list comes in together with the first title under it. Later
  // it would push away what somebody is reading, and so would taking it out of a shorter answer.
  const listed = parts.length >= PARTS_FOR_A_LIST || (grewHere && parts[0]?.marked)
  const lang = langOf(text)
  let title: string | undefined
  return (
    <div className={styles.answer} lang={lang}>
      <Prose>
        {blocks.flatMap((block, i) => {
          if (i === opening?.at || block.kind === 'heading') title = `${id}${i}`
          const drawn =
            i === opening?.at ? (
              <h3 key={i} id={title} className={styles.opening}>
                {drawWords(opening.words, locale)}
              </h3>
            ) : (
              <Drawn key={i} block={block} locale={locale} title={title} reached={withParts} />
            )
          return listed && i === parts[0].at
            ? [<PartList key="parts" parts={parts} locale={locale} lang={lang} />, drawn]
            : [drawn]
        })}
      </Prose>
    </div>
  )
})

/** The titles that begin a part, without the answer in one line. */
function partsOf(blocks: readonly Block[], opening: number | undefined, id: string) {
  return blocks.flatMap((block, at) =>
    block.kind === 'heading' && block.level === 3 && at !== opening
      ? [{ at, id: `${id}${at}`, title: plainWords(block.words), marked: block.part }]
      : []
  )
}

/**
 * The answer in one line: at the start, or right behind the sentence with which the counselor first
 * meets a feeling. There it is a whole sentence, and a title is not.
 */
function openingOf([first, second]: readonly Block[]): { at: number; words: Words } | null {
  const atStart = boldLine(first)
  if (atStart) return { at: 0, words: atStart }
  const words = boldLine(second)
  if (!words || first.kind !== 'paragraph') return null
  const comfort = plainWords(first.words).length <= LONGEST_COMFORT
  return comfort && /[.!]['"’”)]*$/.test(plainWords(words)) ? { at: 1, words } : null
}

/** The words of a line that is bold from end to end, however the writer marked it. */
function boldLine(block?: Block): Words | null {
  if (block?.kind === 'heading') return block.words
  const only = block?.kind === 'paragraph' && block.words.length === 1 ? block.words[0] : ''
  if (typeof only === 'string' || only.mark !== 'strong') return null
  return plainWords(only.words).length <= LONGEST_OPENING ? only.words : null
}

/** More Hangul than Latin letters, or the other way round. */
export function langOf(text: string): SiteLocale {
  const hangul = text.match(/[가-힣]/g)?.length ?? 0
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0
  return hangul * 2 > latin ? 'ko' : 'en'
}

/** One piece of the answer. What already stands is not drawn again for every word that comes in. */
const Drawn = memo(
  function Drawn({ block, ...place }: Place & { block: Block }) {
    return blockDrawer(place)(block, 0)
  },
  (before, now) =>
    before.locale === now.locale &&
    before.title === now.title &&
    before.reached === now.reached &&
    JSON.stringify(before.block) === JSON.stringify(now.block)
)

interface Place {
  locale: SiteLocale
  /** The id of the last title: this one, or the one that stands above. A table is called by it. */
  title?: string
  /** The list of the parts jumps to the titles. */
  reached?: boolean
}

function blockDrawer({ locale, title, reached }: Place): (block: Block, key: number) => ReactNode {
  const words = (line: Words) => drawWords(line, locale)
  const draw = (block: Block, key: number): ReactNode => {
    switch (block.kind) {
      case 'heading': {
        const Heading = block.level === 3 ? 'h3' : 'h4'
        return (
          <Heading key={key} id={title} tabIndex={reached ? -1 : undefined}>
            {words(block.words)}
          </Heading>
        )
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
        return <Table key={key} block={block} locale={locale} title={title} />
    }
  }
  return draw
}

/** A phone has room for this many columns. */
const COLUMNS_THAT_FIT = 3

/**
 * Up to three columns always fit the width. More of them move sideways inside their own frame, which
 * then takes the keyboard. It is called by the title above it. Every part says its role: with very large letters the cells stand below
 * each other, and without the roles a browser would no longer call that a table.
 */
function Table({
  block,
  locale,
  title,
}: {
  block: Extract<Block, { kind: 'table' }>
  locale: SiteLocale
  title?: string
}) {
  const columns = block.head.length
  const names = block.head.map(plainWords)
  const called = title
    ? { 'aria-labelledby': title }
    : { 'aria-label': CHAT_WORDS[langOf(names.join(' '))].table }
  const frame = columns > COLUMNS_THAT_FIT ? { tabIndex: 0, role: 'group', ...called } : {}
  return (
    <div
      className={styles.table}
      data-columns={columns}
      style={{ '--columns': columns } as CSSProperties}
      {...frame}
    >
      <table role="table" {...called}>
        <thead role="rowgroup">
          <tr role="row">
            {block.head.map((cell, i) => (
              <th key={i} scope="col" role="columnheader">
                {drawWords(cell, locale)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {block.rows.map((row, r) => (
            <tr key={r} role="row">
              {row.map((cell, i) =>
                i === 0 ? (
                  <th key={i} scope="row" role="rowheader">
                    {drawWords(cell, locale)}
                  </th>
                ) : (
                  <td key={i} role="cell" data-name={names[i]}>
                    {drawWords(cell, locale)}
                  </td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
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
        <span className={styles.unseen} lang={locale}>
          {' '}
          {CHAT_WORDS[locale].newTab}
        </span>
      </a>
    )
  })
}
