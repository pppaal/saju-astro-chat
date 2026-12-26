'use client'

import type { MouseEvent } from 'react'
import { PlusMark } from '@/components/site/icons'
import type { SiteLocale } from '@/components/site/links'
import { CHAT_WORDS } from './words'
import styles from './Answer.module.css'

export interface AnswerPart {
  /** The id of its title in the page. */
  id: string
  title: string
}

/**
 * The titles of a long answer, folded into one line. A tap goes to that part. The line is in the
 * language of the page, the titles are in the one of the answer (`lang`).
 */
export function PartList({
  parts,
  locale,
  lang,
}: {
  parts: readonly AnswerPart[]
  locale: SiteLocale
  lang: SiteLocale
}) {
  const w = CHAT_WORDS[locale]
  return (
    <nav className={styles.parts} aria-label={w.parts} lang={locale}>
      <details>
        <summary>
          <span>{w.parts}</span>
          <PlusMark />
        </summary>
        <ol lang={lang}>
          {parts.map(({ id, title }) => (
            <li key={id}>
              <a href={`#${id}`} onClick={(event) => goTo(event, id)}>
                {title}
              </a>
            </li>
          ))}
        </ol>
      </details>
    </nav>
  )
}

/** The conversation moves, the address stays: a way back would otherwise stop at every part. */
function goTo(event: MouseEvent, id: string) {
  event.preventDefault()
  const title = document.getElementById(id)
  title?.scrollIntoView?.({ block: 'start' })
  title?.focus({ preventScroll: true })
}
