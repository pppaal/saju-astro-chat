'use client'

import { Button } from '@/components/site/Button'
import { InkArt } from '@/components/site/InkArt'
import type { SiteLocale } from '@/components/site/links'
import { Loading } from '@/components/site/Loading'
import site from '@/components/site/site.module.css'
import { guestIntroCopy } from '@/lib/counselor/guestIntro'
import { ChatButton } from './ChatButton'
import { CHAT_WORDS, type ChatKind } from './words'
import styles from './chat.module.css'

export interface ChatStartProps {
  kind: ChatKind
  locale: SiteLocale
  /** A few personal words for somebody we know. */
  greeting?: string
  /** For a guest: the way through, and questions that only fill the box. */
  onExample?: (question: string) => void
  /** Two people: opens the form for them. */
  onAddPeople?: () => void
  /** An earlier chat is on its way and takes this place. Says so when that takes long. */
  opening?: boolean
}

/** What stands in a chat before the first question. The server sends it, so nobody waits before a white page. */
export function ChatStart({
  kind,
  locale,
  greeting,
  onExample,
  onAddPeople,
  opening,
}: ChatStartProps) {
  const copy = guestIntroCopy(kind, locale)
  return (
    <div className={styles.start}>
      <InkArt name={kind === 'compat' ? 'cups' : 'lantern'} height={132} first />
      <h2 className={site.h2}>{copy.headline}</h2>
      <p>{copy.how}</p>
      {opening && <Loading locale={locale} label={CHAT_WORDS[locale].openingChat} />}
      {greeting && <p className={site.h3}>{greeting}</p>}
      {onAddPeople && (
        <Button kind="second" onClick={onAddPeople}>
          {copy.action}
        </Button>
      )}
      {onExample && (
        <div data-testid="counselor-guest-intro">
          <h3 className={site.h3}>{copy.examplesLabel}</h3>
          <ul className={styles.rows}>
            {copy.examples.map((question) => (
              <li key={question}>
                <ChatButton look="row" onClick={() => onExample(question)}>
                  {question}
                </ChatButton>
              </li>
            ))}
          </ul>
          <h3 className={site.h3}>{CHAT_WORDS[locale].steps}</h3>
          <ol>
            {copy.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p>{copy.note}</p>
        </div>
      )}
    </div>
  )
}
