'use client'

import { useState } from 'react'
import { birthDay, clock } from '@/components/personal/birthWords'
import { Button } from '@/components/site/Button'
import { lazyWindow, LoadPageAgain } from '@/components/site/lazyWindow'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { useToast } from '@/components/site/Toast'
import { useDialog } from '@/components/site/useDialog'
import { logger } from '@/lib/logger'
import { isBirthTimeUnknown } from '@/lib/saju/birthTimeAnchor'
import styles from '../profile.module.css'
import type { Part } from '../useProfileData'
import { PROFILE_WORDS } from '../words'
import { Failed } from './Failed'
import { type SavedPerson } from './profileShared'

const PersonWindow = lazyWindow(() => import('./PersonWindow'), LoadPageAgain)

interface PeopleSectionProps {
  locale: SiteLocale
  people: Part<SavedPerson[]>
  /** Somebody was added: ask the server for the list. */
  onAdded: () => void
  /** Somebody is gone: take the row out. */
  onRemoved: (id: string) => void
  onTryAgain: () => void
}

/** The people whose birth details are saved: the list, adding somebody, removing somebody. */
export function PeopleSection({
  locale,
  people,
  onAdded,
  onRemoved,
  onTryAgain,
}: PeopleSectionProps) {
  const words = PROFILE_WORDS[locale]
  const w = words.people
  const toast = useToast()
  const { ask, tell, dialog } = useDialog(locale)
  const [adding, setAdding] = useState(false)

  const remove = async ({ id, name }: SavedPerson) => {
    if (!(await ask(w.removeAsk(name)))) return
    try {
      const res = await fetch(`/api/me/circle?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      onRemoved(id)
    } catch (err) {
      logger.warn('[profile/circle] delete failed', err)
      await tell(w.removeFailed(name))
    }
  }

  const birthOf = ({ birthDate, birthTime, birthTimeUnknown, birthCity }: SavedPerson) =>
    [
      birthDate && birthDay(birthDate, locale),
      birthTime && !isBirthTimeUnknown(birthTime, birthTimeUnknown) && clock(birthTime, locale),
      birthCity,
    ]
      .filter(Boolean)
      .join(', ')

  // The oldest entries say "partner" where we now say "lover".
  const relationOf = ({ relation }: SavedPerson) =>
    w.relations[relation === 'partner' ? 'lover' : relation] ?? relation

  return (
    <Section title={w.title} lead={w.lead}>
      {people === null ? (
        <Failed locale={locale} text={w.failed} onTryAgain={onTryAgain} />
      ) : (
        <>
          {people?.length ? (
            <ul className={styles.rows}>
              {people.map((person) => (
                <li key={person.id}>
                  <div className={styles.what}>
                    <p className={styles.first}>
                      <strong>{person.name}</strong>
                      <span>{relationOf(person)}</span>
                    </p>
                    <p className={styles.note}>{birthOf(person) || w.noBirthday}</p>
                  </div>
                  <Button
                    kind="quiet"
                    aria-label={w.removeName(person.name)}
                    onClick={() => void remove(person)}
                  >
                    {w.remove}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p>{people ? w.empty : '\u00a0'}</p>
          )}
          <div className={styles.under}>
            <Button kind="second" onClick={() => setAdding(true)}>
              {w.add}
            </Button>
          </div>
        </>
      )}
      {adding && (
        <PersonWindow
          locale={locale}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false)
            toast.success(words.saved)
            onAdded()
          }}
        />
      )}
      {dialog}
    </Section>
  )
}
