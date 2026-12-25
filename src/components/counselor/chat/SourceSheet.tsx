'use client'

import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import { CHAT_WORDS } from './words'
import styles from './chat.module.css'

/** What an answer is read from. At least one of the two is always on. */
export interface ChatSources {
  saju: boolean
  astro: boolean
}

type Source = 'both' | 'saju' | 'astro'

const SOURCES: Record<Source, ChatSources> = {
  both: { saju: true, astro: true },
  saju: { saju: true, astro: false },
  astro: { saju: false, astro: true },
}

export const sourceOf = ({ saju, astro }: ChatSources): Source =>
  saju === astro ? 'both' : saju ? 'saju' : 'astro'

/** The name of a choice and one sentence about it. */
export const sourceWords = (source: Source, locale: SiteLocale, timeKnown: boolean) =>
  source === 'both' && timeKnown ? CHAT_WORDS[locale].withZiwei : CHAT_WORDS[locale].sources[source]

/** One choice of three. It counts from the next question on. */
export function SourceSheet({
  locale,
  timeKnown,
  sources,
  onSources,
  onClose,
}: {
  locale: SiteLocale
  /** Somebody's birth time is known, so both together are read with the Zi Wei chart. */
  timeKnown: boolean
  sources: ChatSources
  onSources: (sources: ChatSources) => void
  onClose: () => void
}) {
  const w = CHAT_WORDS[locale]
  const chosen = sourceOf(sources)
  return (
    <Dialog
      title={w.source}
      text={timeKnown ? w.sourceTextZiwei : w.sourceText}
      onClose={onClose}
      actions={<Button onClick={onClose}>{w.done}</Button>}
    >
      <fieldset className={styles.choices}>
        <legend className={styles.unseen}>{w.source}</legend>
        {(Object.keys(SOURCES) as Source[]).map((source) => {
          const [name, about] = sourceWords(source, locale, timeKnown)
          return (
            <label key={source}>
              <input
                type="radio"
                name="chat-source"
                checked={source === chosen}
                onChange={() => onSources(SOURCES[source])}
              />
              <span>
                {name}
                <small>{about}</small>
              </span>
            </label>
          )
        })}
      </fieldset>
    </Dialog>
  )
}
