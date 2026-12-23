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

/** One choice of three. It counts from the next question on. */
export function SourceSheet({
  locale,
  sources,
  onSources,
  onClose,
}: {
  locale: SiteLocale
  sources: ChatSources
  onSources: (sources: ChatSources) => void
  onClose: () => void
}) {
  const w = CHAT_WORDS[locale]
  const chosen = sourceOf(sources)
  return (
    <Dialog
      title={w.source}
      text={w.sourceText}
      onClose={onClose}
      actions={<Button onClick={onClose}>{w.done}</Button>}
    >
      <fieldset className={styles.choices}>
        <legend className={styles.unseen}>{w.source}</legend>
        {(Object.keys(SOURCES) as Source[]).map((source) => (
          <label key={source}>
            <input
              type="radio"
              name="chat-source"
              checked={source === chosen}
              onChange={() => onSources(SOURCES[source])}
            />
            <span>
              {w.sources[source][0]}
              <small>{w.sources[source][1]}</small>
            </span>
          </label>
        ))}
      </fieldset>
    </Dialog>
  )
}
